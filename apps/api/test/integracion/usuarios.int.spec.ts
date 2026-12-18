/**
 * Administración de usuarios (tarea 3.5): alta con contraseña temporal, roles, bloqueo, restablecimientos,
 * anti-escalada, auditoría y RLS entre tenants. Datos sintéticos.
 */
import { eq } from 'drizzle-orm';
import { generateSync } from 'otplib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  type PaginaUsuarios,
  type UsuarioAdmin,
  type UsuarioConContrasenaTemporal,
} from '@medic/shared';

import { usuario } from '../../src/modulos/identidad/infra/tablas.js';
import { CONTRASENA, type Entorno, hayEntorno, montarEntorno } from './admin-ayuda.js';

describe.skipIf(!hayEntorno)('administración de usuarios (E2E)', () => {
  let e: Entorno;
  let admin: { id: string; email: string };
  let recepcion: { id: string; email: string };
  let lector: { id: string; email: string };
  let mini: { id: string; email: string };
  let otroTenant: { id: string; email: string };
  let cAdmin: string;
  let rolRecepcion: string;
  let rolAdmin: string;
  let nuevoCreado: UsuarioConContrasenaTemporal;

  const cuerpoAlta = (
    email: string,
    roles = [{ rolId: rolRecepcion, sedeId: null as string | null }],
  ) => ({
    nombre: 'Ana',
    apellidos: 'Pruebas',
    email,
    idioma: 'es',
    roles,
  });

  beforeAll(async () => {
    e = await montarEntorno();
    admin = await e.crearUsuario('adm', [['administrador', null]]);
    recepcion = await e.crearUsuario('rec', [['recepcion', e.sede1]]);
    const rolLector = await e.crearRol('lector_usuarios', [
      'identidad.usuario.leer',
      'identidad.rol.leer',
    ]);
    lector = await e.crearUsuario('lec', [['lector_usuarios', e.sede1]]);
    await e.crearRol('mini_admin', [
      'identidad.usuario.leer',
      'identidad.usuario.crear',
      'identidad.usuario.editar',
      'identidad.usuario.bloquear',
      'identidad.rol.leer',
      'identidad.rol.administrar',
    ]);
    mini = await e.crearUsuario('min', [['mini_admin', e.sede1]]);
    await e.crearRol('otro_rol', ['identidad.usuario.leer'], e.tenantBId);
    otroTenant = await e.crearUsuario('otr', [['otro_rol', null]], e.tenantBId);
    rolRecepcion = await e.idDeRol('recepcion');
    rolAdmin = await e.idDeRol('administrador');
    expect(rolLector).toBeTruthy();
    cAdmin = await e.entrar(admin.email);
  });

  afterAll(async () => {
    await e.limpiar();
  });

  it('sin permiso: 403 en todos los endpoints; sin sesión: 401', async () => {
    const c = await e.entrar(recepcion.email);
    const id = admin.id;
    const llamadas: [Parameters<Entorno['peticion']>[0], string, object?][] = [
      ['GET', '/usuarios'],
      ['GET', `/usuarios/${id}`],
      ['POST', '/usuarios', cuerpoAlta('x@prueba.local')],
      ['PATCH', `/usuarios/${id}`, { nombre: 'X' }],
      ['PUT', `/usuarios/${id}/roles`, { roles: [] }],
      ['POST', `/usuarios/${id}/bloquear`],
      ['POST', `/usuarios/${id}/desbloquear`],
      ['POST', `/usuarios/${id}/restablecer-contrasena`],
      ['POST', `/usuarios/${id}/restablecer-2fa`],
    ];
    for (const [m, url, cuerpo] of llamadas) {
      const r = await e.peticion(m, url, c, cuerpo ?? {});
      expect([m, url, r.statusCode]).toEqual([m, url, 403]);
      expect((await e.peticion(m, url, undefined, cuerpo ?? {})).statusCode).toBe(401);
    }
  });

  it('un lector puede leer pero no escribir', async () => {
    const c = await e.entrar(lector.email);
    expect((await e.peticion('GET', '/usuarios', c)).statusCode).toBe(200);
    expect((await e.peticion('GET', `/usuarios/${admin.id}`, c)).statusCode).toBe(200);
    expect((await e.peticion('POST', `/usuarios/${admin.id}/bloquear`, c, {})).statusCode).toBe(
      403,
    );
    expect(
      (await e.peticion('POST', '/usuarios', c, cuerpoAlta('y@prueba.local'))).statusCode,
    ).toBe(403);
  });

  it('alta: contraseña temporal una sola vez, correo único, validación', async () => {
    const email = `nuevo-${Date.now()}@prueba.local`;
    const r = await e.peticion('POST', '/usuarios', cAdmin, cuerpoAlta(email.toUpperCase()));
    expect(r.statusCode, r.body).toBe(201);
    nuevoCreado = r.json<UsuarioConContrasenaTemporal>();
    expect(nuevoCreado.contrasenaTemporal.length).toBeGreaterThanOrEqual(16);
    expect(nuevoCreado.usuario).toMatchObject({
      email, // normalizado a minúsculas
      estado: 'activo',
      totpActivo: false,
      debeCambiarContrasena: true,
      roles: [{ rolId: rolRecepcion, codigo: 'recepcion', sedeId: null, sedeCodigo: null }],
    });
    // la lectura posterior no la incluye
    const g = await e.peticion('GET', `/usuarios/${nuevoCreado.usuario.id}`, cAdmin);
    expect(JSON.stringify(g.json())).not.toContain(nuevoCreado.contrasenaTemporal);
    // el hash no está en claro y no es la temporal
    const [fila] = await e.bd((tx) =>
      tx.select().from(usuario).where(eq(usuario.id, nuevoCreado.usuario.id)),
    );
    expect(fila!.passwordHash).toMatch(/^\$argon2id\$/);

    const dup = await e.peticion('POST', '/usuarios', cAdmin, cuerpoAlta(email));
    expect(dup.statusCode).toBe(409);
    expect(dup.json()).toMatchObject({ codigo: 'USUARIO_EMAIL_DUPLICADO' });
    expect((await e.peticion('POST', '/usuarios', cAdmin, { nombre: 'x' })).statusCode).toBe(400);
    const sinRol = await e.peticion(
      'POST',
      '/usuarios',
      cAdmin,
      cuerpoAlta('r@prueba.local', [
        { rolId: '019b0000-0000-7000-8000-000000000000', sedeId: null },
      ]),
    );
    expect(sinRol.statusCode).toBe(422);
  });

  it('contraseña temporal: login -> cambiar_contrasena, 2FA bloqueado hasta cambiarla, luego sesión completa', async () => {
    const { email } = nuevoCreado.usuario;
    const l = await e.login(email, nuevoCreado.contrasenaTemporal);
    expect(l.statusCode).toBe(200);
    expect(l.json()).toMatchObject({
      pasoPendiente: 'cambiar_contrasena',
      segundoFactor: 'configurar',
    });
    const c = e.cookieDe(l);

    for (const [url, cuerpo] of [
      ['/auth/2fa/configurar', {}],
      ['/auth/2fa/verificar', { codigo: '123456' }],
    ] as const) {
      const r = await e.peticion('POST', url, c, cuerpo);
      expect(r.statusCode).toBe(403);
      expect(r.json()).toMatchObject({ codigo: 'CAMBIO_CONTRASENA_REQUERIDO' });
    }
    // el resto de la API sigue cerrado
    expect((await e.peticion('GET', '/auth/yo', c)).statusCode).toBe(403);

    const cambiar = (actual: string, nueva: string) =>
      e.peticion('POST', '/auth/contrasena', c, { actual, nueva });
    const temporal = nuevoCreado.contrasenaTemporal;
    expect((await cambiar('incorrecta-xxxx', 'Nueva-Contrasena-Larga-77')).json()).toMatchObject({
      codigo: 'CONTRASENA_INCORRECTA',
    });
    for (const debil of ['Corta-1', `ana-${email.split('@')[0]!}-xx`]) {
      const r = await cambiar(temporal, debil);
      expect([debil, r.statusCode, r.json<{ codigo: string }>().codigo]).toEqual([
        debil,
        422,
        'CONTRASENA_DEBIL',
      ]);
    }

    const ok = await cambiar(temporal, 'Nueva-Contrasena-Larga-77');
    expect(ok.statusCode).toBe(200);
    expect(ok.json()).toEqual({ pasoPendiente: 'configurar_2fa' });

    const conf = await e.peticion('POST', '/auth/2fa/configurar', c, {});
    expect(conf.statusCode).toBe(200);
    const secreto = new URL(conf.json<{ uri: string }>().uri).searchParams.get('secret')!;
    const v = await e.peticion('POST', '/auth/2fa/verificar', c, {
      codigo: generateSync({ secret: secreto }),
    });
    expect(v.statusCode).toBe(200);
    const completa = e.cookieDe(v);
    expect((await e.peticion('GET', '/auth/yo', completa)).statusCode).toBe(200);

    // la marca ya no está y la contraseña vieja no sirve
    expect((await e.login(email, temporal)).statusCode).toBe(401);
    const a = await e.peticion('GET', `/usuarios/${nuevoCreado.usuario.id}`, cAdmin);
    expect(a.json<UsuarioAdmin>()).toMatchObject({
      debeCambiarContrasena: false,
      totpActivo: true,
    });

    // usuario normal: cambia su contraseña con sesión completa; las demás sesiones se cierran
    const otra = await e.login(email, 'Nueva-Contrasena-Larga-77');
    expect(otra.json()).toMatchObject({ pasoPendiente: 'verificar_2fa' });
    const cambioCompleto = await e.peticion('POST', '/auth/contrasena', completa, {
      actual: 'Nueva-Contrasena-Larga-77',
      nueva: 'Otra-Contrasena-Larga-88',
    });
    expect(cambioCompleto.json()).toEqual({ pasoPendiente: null });
    expect((await e.peticion('GET', '/auth/yo', completa)).statusCode).toBe(200);
    expect((await e.peticion('GET', '/auth/yo', e.cookieDe(otra))).statusCode).toBe(401);
  });

  it('listar: filtros y paginación por cursor; detalle 404 inexistente', async () => {
    for (const l of ['a', 'b', 'c'])
      await e.peticion(
        'POST',
        '/usuarios',
        cAdmin,
        cuerpoAlta(`${l}-lista-${Date.now()}@prueba.local`),
      );
    const todos = (await e.peticion('GET', '/usuarios?limite=200', cAdmin)).json<PaginaUsuarios>();
    expect(todos.siguienteCursor).toBeNull();
    expect(todos.datos.length).toBeGreaterThanOrEqual(8);
    const fila = todos.datos.find((u) => u.id === recepcion.id)!;
    expect(fila).toMatchObject({
      estado: 'activo',
      totpActivo: true,
      roles: [{ codigo: 'recepcion', sedeCodigo: 'S1' }],
    });
    expect(fila.ultimoAccesoEn === null || typeof fila.ultimoAccesoEn === 'string').toBe(true);
    expect(JSON.stringify(todos)).not.toMatch(/password|argon2|totp_|secreto/i);

    const vistos: string[] = [];
    let cursor = '';
    for (;;) {
      const url = `/usuarios?limite=3${cursor && `&cursor=${cursor}`}`;
      const p: PaginaUsuarios = (await e.peticion('GET', url, cAdmin)).json();
      expect(p.datos.length).toBeLessThanOrEqual(3);
      vistos.push(...p.datos.map((u) => u.id));
      if (!p.siguienteCursor) break;
      cursor = p.siguienteCursor;
    }
    expect(vistos).toEqual(todos.datos.map((u) => u.id));

    const q = (await e.peticion('GET', '/usuarios?q=-lista-', cAdmin)).json<PaginaUsuarios>();
    expect(q.datos).toHaveLength(3);
    const bloqueados = (
      await e.peticion('GET', '/usuarios?estado=bloqueado', cAdmin)
    ).json<PaginaUsuarios>();
    expect(bloqueados.datos.every((u) => u.estado === 'bloqueado')).toBe(true);
    expect((await e.peticion('GET', '/usuarios?limite=999', cAdmin)).statusCode).toBe(400);
    expect((await e.peticion('GET', '/usuarios?cursor=basura', cAdmin)).statusCode).toBe(400);
    expect(
      (await e.peticion('GET', '/usuarios/019b0000-0000-7000-8000-000000000000', cAdmin))
        .statusCode,
    ).toBe(404);
  });

  it('PATCH edita nombre, apellidos e idioma', async () => {
    const r = await e.peticion('PATCH', `/usuarios/${recepcion.id}`, cAdmin, {
      nombre: 'Rosa',
      idioma: 'en',
    });
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ nombre: 'Rosa', apellidos: 'Administracion', idioma: 'en' });
    expect((await e.peticion('PATCH', `/usuarios/${recepcion.id}`, cAdmin, {})).statusCode).toBe(
      400,
    );
    expect((await e.eventos('usuario_editado'))[0]).toMatchObject({
      antes: { nombre: 'Prueba', idioma: 'es' },
      despues: { nombre: 'Rosa', idioma: 'en' },
    });
  });

  it('PUT roles: reemplaza, valida rol y sede, e invalida permisos de inmediato', async () => {
    const objetivo = await e.crearUsuario('rol', [['recepcion', e.sede1]]);
    const c = await e.entrar(objetivo.email);
    const antes = (await e.peticion('GET', '/auth/yo', c)).json<{ permisos: string[] }>();
    expect(antes.permisos).not.toContain('catalogos.servicio.leer');

    const gerente = await e.idDeRol('gerente_sede');
    const r = await e.peticion('PUT', `/usuarios/${objetivo.id}/roles`, cAdmin, {
      roles: [{ rolId: gerente, sedeId: e.sede1 }],
    });
    expect(r.statusCode).toBe(200);
    expect(r.json<UsuarioAdmin>().roles).toMatchObject([
      { codigo: 'gerente_sede', sedeCodigo: 'S1' },
    ]);
    const despues = (await e.peticion('GET', '/auth/yo', c)).json<{ roles: string[] }>();
    expect(despues.roles).toEqual(['gerente_sede']);

    // rol o sede inexistentes / de otro tenant: 422
    const otroRol = await e.idDeRol('otro_rol', e.tenantBId);
    for (const roles of [
      [{ rolId: otroRol, sedeId: null }],
      [{ rolId: gerente, sedeId: e.sedeB }],
      [
        { rolId: gerente, sedeId: null },
        { rolId: gerente, sedeId: null },
      ],
    ])
      expect(
        (await e.peticion('PUT', `/usuarios/${objetivo.id}/roles`, cAdmin, { roles })).statusCode,
      ).toBe(422);
    expect((await e.eventos('roles_asignados')).length).toBeGreaterThanOrEqual(1);
  });

  it('anti-escalada: roles de sistema sí; roles del tenant solo con sus permisos', async () => {
    // El administrador sembrado (sin permisos clínicos) da de alta médicos y recepción
    const medico = await e.idDeRol('medico');
    const alta = await e.peticion(
      'POST',
      '/usuarios',
      cAdmin,
      cuerpoAlta(`doc-${Date.now()}@prueba.local`, [
        { rolId: medico, sedeId: e.sede1 },
        { rolId: rolRecepcion, sedeId: e.sede2 },
      ]),
    );
    expect(alta.statusCode, alta.body).toBe(201);
    expect(alta.json<UsuarioConContrasenaTemporal>().usuario.roles.map((r) => r.codigo)).toEqual([
      'medico',
      'recepcion',
    ]);
    const aOtro = await e.peticion('PUT', `/usuarios/${lector.id}/roles`, cAdmin, {
      roles: [{ rolId: medico, sedeId: e.sede1 }],
    });
    expect(aOtro.statusCode).toBe(200);

    // Un rol del tenant con permisos que el actor no tiene: 403 (al crear y al asignar)
    const clinico = await e.crearRol('clinico_prueba', ['expediente.leer']);
    for (const r of [
      await e.peticion(
        'POST',
        '/usuarios',
        cAdmin,
        cuerpoAlta('esc@prueba.local', [{ rolId: clinico, sedeId: null }]),
      ),
      await e.peticion('PUT', `/usuarios/${recepcion.id}/roles`, cAdmin, {
        roles: [{ rolId: clinico, sedeId: e.sede1 }],
      }),
    ]) {
      expect(r.statusCode).toBe(403);
      expect(r.json()).toMatchObject({ codigo: 'ESCALADA_DE_PRIVILEGIOS' });
    }
    // lo que sí posee, un rol del tenant puede concederlo
    const c = await e.entrar(mini.email);
    const ok = await e.peticion('PUT', `/usuarios/${lector.id}/roles`, c, {
      roles: [{ rolId: await e.idDeRol('lector_usuarios'), sedeId: e.sede1 }],
    });
    expect(ok.statusCode).toBe(200);
  });

  it('nadie se asigna ni se quita roles a sí mismo; no se bloquea a sí mismo', async () => {
    for (const [c, id, roles] of [
      [cAdmin, admin.id, []],
      [cAdmin, admin.id, [{ rolId: rolAdmin, sedeId: null }]],
      [await e.entrar(mini.email), mini.id, [{ rolId: rolRecepcion, sedeId: e.sede1 }]],
    ] as const) {
      const r = await e.peticion('PUT', `/usuarios/${id}/roles`, c, { roles });
      expect(r.statusCode).toBe(409);
      expect(r.json()).toMatchObject({ codigo: 'AUTOGESTION_NO_PERMITIDA' });
    }
    const bloqueo = await e.peticion('POST', `/usuarios/${admin.id}/bloquear`, cAdmin, {});
    expect(bloqueo.statusCode).toBe(409);
    expect(bloqueo.json()).toMatchObject({ codigo: 'AUTOGESTION_NO_PERMITIDA' });
    expect((await e.peticion('GET', '/auth/yo', cAdmin)).statusCode).toBe(200);
  });

  it('bloquear revoca sesiones (BD y Redis); desbloquear permite volver a entrar', async () => {
    const objetivo = await e.crearUsuario('blq', [['recepcion', e.sede1]]);
    const c = await e.entrar(objetivo.email);
    expect((await e.peticion('GET', '/auth/yo', c)).statusCode).toBe(200);

    const r = await e.peticion('POST', `/usuarios/${objetivo.id}/bloquear`, cAdmin, {});
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ estado: 'bloqueado' });
    expect((await e.peticion('GET', '/auth/yo', c)).statusCode).toBe(401);
    expect((await e.login(objetivo.email)).statusCode).toBe(401);

    // con intentos fallidos acumulados: desbloquear los limpia
    await e.bd((tx) =>
      tx
        .update(usuario)
        .set({ intentosFallidos: 7, bloqueadoHasta: new Date(Date.now() + 3_600_000) })
        .where(eq(usuario.id, objetivo.id)),
    );
    const d = await e.peticion('POST', `/usuarios/${objetivo.id}/desbloquear`, cAdmin, {});
    expect(d.json()).toMatchObject({ estado: 'activo' });
    const [fila] = await e.bd((tx) => tx.select().from(usuario).where(eq(usuario.id, objetivo.id)));
    expect(fila).toMatchObject({ intentosFallidos: 0, bloqueadoHasta: null });
    expect((await e.login(objetivo.email)).statusCode).toBe(200);
    expect((await e.eventos('usuario_bloqueado')).length).toBeGreaterThanOrEqual(1);
    expect((await e.eventos('usuario_desbloqueado')).length).toBeGreaterThanOrEqual(1);
  });

  it('restablecer contraseña: nueva temporal una vez, sesiones cerradas, debe cambiarla', async () => {
    const objetivo = await e.crearUsuario('rst', [['recepcion', e.sede1]]);
    const c = await e.entrar(objetivo.email);
    const r = await e.peticion(
      'POST',
      `/usuarios/${objetivo.id}/restablecer-contrasena`,
      cAdmin,
      {},
    );
    expect(r.statusCode).toBe(200);
    const { contrasenaTemporal, usuario: u } = r.json<UsuarioConContrasenaTemporal>();
    expect(contrasenaTemporal.length).toBeGreaterThanOrEqual(16);
    expect(u.debeCambiarContrasena).toBe(true);
    expect((await e.peticion('GET', '/auth/yo', c)).statusCode).toBe(401);
    expect((await e.login(objetivo.email, CONTRASENA)).statusCode).toBe(401);
    const l = await e.login(objetivo.email, contrasenaTemporal);
    expect(l.json()).toMatchObject({
      pasoPendiente: 'cambiar_contrasena',
      segundoFactor: 'verificar',
    });
    expect((await e.eventos('contrasena_restablecida')).length).toBeGreaterThanOrEqual(1);
  });

  it('restablecer 2FA: borra el factor, cierra sesiones y el siguiente login pide configurarlo', async () => {
    const objetivo = await e.crearUsuario('f2a', [['recepcion', e.sede1]]);
    const c = await e.entrar(objetivo.email);
    const r = await e.peticion('POST', `/usuarios/${objetivo.id}/restablecer-2fa`, cAdmin, {});
    expect(r.statusCode).toBe(200);
    expect(r.json()).toMatchObject({ totpActivo: false });
    expect((await e.peticion('GET', '/auth/yo', c)).statusCode).toBe(401);
    const [fila] = await e.bd((tx) => tx.select().from(usuario).where(eq(usuario.id, objetivo.id)));
    expect(fila).toMatchObject({
      totpActivo: false,
      totpSecretoCifrado: null,
      codigosRecuperacionHash: null,
    });
    const l = await e.login(objetivo.email);
    expect(l.json()).toMatchObject({
      pasoPendiente: 'configurar_2fa',
      segundoFactor: 'configurar',
    });
    const ev = await e.eventos('2fa_restablecido');
    expect(ev.find((x) => x.entidad_id === objetivo.id)).toBeTruthy();
  });

  it('RLS: nada de otro tenant es visible ni modificable', async () => {
    const lista = (await e.peticion('GET', '/usuarios?limite=200', cAdmin)).json<PaginaUsuarios>();
    expect(lista.datos.some((u) => u.id === otroTenant.id)).toBe(false);
    for (const [m, sufijo, cuerpo] of [
      ['GET', '', undefined],
      ['PATCH', '', { nombre: 'X' }],
      ['PUT', '/roles', { roles: [] }],
      ['POST', '/bloquear', {}],
      ['POST', '/desbloquear', {}],
      ['POST', '/restablecer-contrasena', {}],
      ['POST', '/restablecer-2fa', {}],
    ] as const) {
      const r = await e.peticion(m, `/usuarios/${otroTenant.id}${sufijo}`, cAdmin, cuerpo);
      expect([m, sufijo, r.statusCode]).toEqual([m, sufijo, 404]);
    }
    const [intacto] = await e.bd(
      (tx) => tx.select().from(usuario).where(eq(usuario.id, otroTenant.id)),
      e.tenantBId,
    );
    expect(intacto).toMatchObject({ estado: 'activo', nombre: 'Prueba' });
  });

  it('auditoría: eventos presentes y sin secretos', async () => {
    for (const accion of ['usuario_creado', 'contrasena_cambiada', 'roles_asignados'])
      expect((await e.eventos(accion)).length, accion).toBeGreaterThanOrEqual(1);
    const creado = (await e.eventos('usuario_creado'))[0]!;
    expect(creado.despues).toMatchObject({ idioma: 'es' });
    const todo = await e.todosLosEventos();
    expect(todo).not.toContain(nuevoCreado.contrasenaTemporal);
    expect(todo).not.toContain('Nueva-Contrasena-Larga-77');
    expect(todo).not.toMatch(/argon2|password_hash|passwordHash/i);
  });

  it('el tenant no se queda sin administradores activos (se revierte)', async () => {
    await e.crearRol('bloqueador', ['identidad.usuario.bloquear']);
    const b = await e.crearUsuario('bq', [['bloqueador', e.sede1]]);
    const c = await e.entrar(b.email);
    // queda el administrador sembrado
    expect((await e.peticion('POST', `/usuarios/${mini.id}/bloquear`, c, {})).statusCode).toBe(200);
    const ultimo = await e.peticion('POST', `/usuarios/${admin.id}/bloquear`, c, {});
    expect(ultimo.statusCode).toBe(409);
    const [fila] = await e.bd((tx) => tx.select().from(usuario).where(eq(usuario.id, admin.id)));
    expect(fila?.estado).toBe('activo');
  });
});
