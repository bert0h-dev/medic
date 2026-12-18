/**
 * Administración de roles y permisos (tarea 3.5): catálogo, roles de sistema inmutables, roles del tenant,
 * anti-escalada, invalidación de permisos y RLS. Datos sintéticos.
 */
import { PERMISOS, type PermisoCatalogo, type RolAdmin } from '@medic/shared';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { type Entorno, hayEntorno, montarEntorno } from './admin-ayuda.js';

describe.skipIf(!hayEntorno)('administración de roles (E2E)', () => {
  let e: Entorno;
  let admin: { id: string; email: string };
  let recepcion: { id: string; email: string };
  let lector: { id: string; email: string };
  let mini: { id: string; email: string };
  let cAdmin: string;
  let rolAjeno: string;
  const cuerpo = (codigo: string, permisos: string[] = ['identidad.usuario.leer']) => ({
    codigo,
    nombre: `Rol ${codigo}`,
    descuentoMaxPct: '5.50',
    inactividadMin: 20,
    permisos,
  });

  beforeAll(async () => {
    e = await montarEntorno();
    await e.crearRol('todo_prueba', [...PERMISOS]);
    admin = await e.crearUsuario('adm', [
      ['administrador', null],
      ['todo_prueba', null],
    ]);
    recepcion = await e.crearUsuario('rec', [['recepcion', e.sede1]]);
    await e.crearRol('lector_roles', ['identidad.rol.leer']);
    lector = await e.crearUsuario('lec', [['lector_roles', e.sede1]]);
    await e.crearRol('mini_admin', [
      'identidad.usuario.leer',
      'identidad.usuario.editar',
      'identidad.rol.leer',
      'identidad.rol.administrar',
    ]);
    mini = await e.crearUsuario('min', [['mini_admin', e.sede1]]);
    rolAjeno = await e.crearRol('rol_ajeno', ['identidad.usuario.leer'], e.tenantBId);
    cAdmin = await e.entrar(admin.email);
  });

  afterAll(async () => {
    await e.limpiar();
  });

  it('sin permiso: 403; solo lectura no administra', async () => {
    const cRec = await e.entrar(recepcion.email);
    for (const [m, url, c] of [
      ['GET', '/permisos', cRec],
      ['GET', '/roles', cRec],
      ['POST', '/roles', cRec],
      ['PATCH', `/roles/${rolAjeno}`, cRec],
    ] as const)
      expect((await e.peticion(m, url, c, cuerpo('x_x'))).statusCode, `${m} ${url}`).toBe(403);
    const cLector = await e.entrar(lector.email);
    expect((await e.peticion('GET', '/roles', cLector)).statusCode).toBe(200);
    expect((await e.peticion('POST', '/roles', cLector, cuerpo('lectura_no'))).statusCode).toBe(
      403,
    );
    expect((await e.peticion('GET', '/permisos', undefined)).statusCode).toBe(401);
  });

  it('GET /permisos y GET /roles: catálogo completo, sistema y propios, sin los de otro tenant', async () => {
    const p = (await e.peticion('GET', '/permisos', cAdmin)).json<PermisoCatalogo[]>();
    expect(p.map((x) => x.codigo).sort()).toEqual([...PERMISOS].sort());
    expect(typeof p[0]?.modulo).toBe('string');

    const roles = (await e.peticion('GET', '/roles', cAdmin)).json<RolAdmin[]>();
    const adminRol = roles.find((r) => r.codigo === 'administrador')!;
    expect(adminRol).toMatchObject({ esSistema: true, inactividadMin: 30 });
    expect(adminRol.permisos).toContain('identidad.rol.administrar');
    expect(roles.find((r) => r.codigo === 'mini_admin')).toMatchObject({ esSistema: false });
    expect(roles.some((r) => r.id === rolAjeno)).toBe(false);
  });

  it('crear rol del tenant; código duplicado (incluso de sistema) y validación', async () => {
    const r = await e.peticion(
      'POST',
      '/roles',
      cAdmin,
      cuerpo('laboratorio', ['identidad.usuario.leer', 'catalogos.servicio.leer']),
    );
    expect(r.statusCode).toBe(201);
    expect(r.json()).toMatchObject({
      codigo: 'laboratorio',
      esSistema: false,
      descuentoMaxPct: '5.50',
      inactividadMin: 20,
      permisos: ['catalogos.servicio.leer', 'identidad.usuario.leer'],
    });
    for (const codigo of ['laboratorio', 'administrador']) {
      const d = await e.peticion('POST', '/roles', cAdmin, cuerpo(codigo));
      expect([codigo, d.statusCode]).toEqual([codigo, 409]);
      expect(d.json()).toMatchObject({ codigo: 'ROL_CODIGO_DUPLICADO' });
    }
    for (const malo of [
      { ...cuerpo('Mal Codigo') },
      { ...cuerpo('ok_codigo'), permisos: ['no.existe.nada'] },
      { ...cuerpo('ok_codigo'), descuentoMaxPct: '150' },
      { ...cuerpo('ok_codigo'), descuentoMaxPct: 10 },
      { ...cuerpo('ok_codigo'), inactividadMin: 0 },
    ])
      expect((await e.peticion('POST', '/roles', cAdmin, malo)).statusCode).toBe(400);
    expect((await e.eventos('rol_creado')).length).toBeGreaterThanOrEqual(1);
  });

  it('roles de sistema inmutables', async () => {
    const id = await e.idDeRol('recepcion');
    const r = await e.peticion('PATCH', `/roles/${id}`, cAdmin, { nombre: 'Hackeado' });
    expect(r.statusCode).toBe(409);
    expect(r.json()).toMatchObject({ codigo: 'ROL_DE_SISTEMA' });
    const roles = (await e.peticion('GET', '/roles', cAdmin)).json<RolAdmin[]>();
    expect(roles.find((x) => x.id === id)!.nombre).not.toBe('Hackeado');
  });

  it('editar permisos invalida de inmediato los permisos de sus usuarios', async () => {
    const id = (
      await e.peticion('POST', '/roles', cAdmin, cuerpo('temporal_rol', ['identidad.usuario.leer']))
    ).json<RolAdmin>().id;
    const u = await e.crearUsuario('tmp', [['temporal_rol', e.sede1]]);
    const c = await e.entrar(u.email);
    const yo = async () => (await e.peticion('GET', '/auth/yo', c)).json<{ permisos: string[] }>();
    expect((await yo()).permisos).toEqual(['identidad.usuario.leer']);

    const r = await e.peticion('PATCH', `/roles/${id}`, cAdmin, {
      nombre: 'Renombrado',
      permisos: ['identidad.usuario.leer', 'catalogos.servicio.leer'],
    });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ nombre: 'Renombrado', codigo: 'temporal_rol' });
    expect((await yo()).permisos).toEqual(['catalogos.servicio.leer', 'identidad.usuario.leer']);

    await e.peticion('PATCH', `/roles/${id}`, cAdmin, { permisos: [] });
    expect((await yo()).permisos).toEqual([]);
    expect((await e.peticion('PATCH', `/roles/${id}`, cAdmin, {})).statusCode).toBe(400);
    expect((await e.peticion('PATCH', `/roles/${id}`, cAdmin, { codigo: 'otro' })).statusCode).toBe(
      400,
    );

    const evs = (await e.eventos('rol_editado')).filter((x) => x.entidad_id === id);
    expect(evs.some((x) => JSON.stringify(x.despues).includes('Renombrado'))).toBe(true);
  });

  it('anti-escalada: no se concede un permiso que no se tiene', async () => {
    const c = await e.entrar(mini.email);
    const crear = await e.peticion(
      'POST',
      '/roles',
      c,
      cuerpo('escala', ['catalogos.servicio.leer']),
    );
    expect(crear.statusCode).toBe(403);
    expect(crear.json()).toMatchObject({ codigo: 'ESCALADA_DE_PRIVILEGIOS' });

    const propio = await e.peticion(
      'POST',
      '/roles',
      c,
      cuerpo('permitido', ['identidad.usuario.leer']),
    );
    expect(propio.statusCode).toBe(201);
    const id = propio.json<RolAdmin>().id;
    const sube = await e.peticion('PATCH', `/roles/${id}`, c, {
      permisos: ['identidad.usuario.leer', 'caja.pago.registrar'],
    });
    expect(sube.statusCode).toBe(403);
    // editar sin agregar permisos nuevos sí se puede
    const baja = await e.peticion('PATCH', `/roles/${id}`, c, {
      nombre: 'Solo nombre',
      permisos: [],
    });
    expect(baja.statusCode).toBe(200);
  });

  it('RLS: un rol de otro tenant no existe para este', async () => {
    const r = await e.peticion('PATCH', `/roles/${rolAjeno}`, cAdmin, { nombre: 'X' });
    expect(r.statusCode).toBe(404);
    const todo = await e.todosLosEventos();
    expect(todo).not.toMatch(/argon2|password/i);
  });
});
