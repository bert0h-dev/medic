import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Eye, EyeOff } from 'lucide-react';
import { useState, type SubmitEvent } from 'react';
import { useTranslation } from 'react-i18next';

import { PantallaDividida } from '@/componentes/pantalla-auth';
import { Boton } from '@/componentes/ui/boton';
import { Campo } from '@/componentes/ui/campo';
import { entrar } from '@/lib/sesion';
import { useTitulo } from '@/lib/usar';

import { AvisoError } from './aviso-error';

export function PaginaEntrar() {
  const { t } = useTranslation();
  useTitulo(t('titulos.entrar'));
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [correo, setCorreo] = useState('');
  const [contrasena, setContrasena] = useState('');
  const [visible, setVisible] = useState(false);

  const login = useMutation({
    mutationFn: () => entrar(correo.trim(), contrasena),
    onSuccess: async (r) => {
      qc.removeQueries({ queryKey: ['yo'] });
      qc.removeQueries({ queryKey: ['2fa-configurar'] });
      if (r.pasoPendiente === 'cambiar_contrasena') await navigate({ to: '/entrar/contrasena' });
      else await navigate({ to: '/entrar/2fa', search: { paso: r.segundoFactor } });
    },
  });

  const enviar = (e: SubmitEvent) => {
    e.preventDefault();
    login.mutate();
  };

  return (
    <PantallaDividida>
      <h1 className="text-3xl font-semibold">{t('entrar.titulo')}</h1>
      <p className="mt-1.5 text-secundario">{t('entrar.subtitulo')}</p>
      <form onSubmit={enviar} className="mt-8 space-y-5">
        {login.isError && <AvisoError error={login.error} />}
        <Campo
          etiqueta={t('entrar.correo')}
          type="email"
          name="email"
          autoComplete="username"
          required
          autoFocus
          value={correo}
          onChange={(e) => {
            setCorreo(e.target.value);
          }}
        />
        <Campo
          etiqueta={t('entrar.contrasena')}
          type={visible ? 'text' : 'password'}
          name="password"
          autoComplete="current-password"
          required
          value={contrasena}
          onChange={(e) => {
            setContrasena(e.target.value);
          }}
          derecha={
            <Boton
              type="button"
              variante="fantasma"
              tamano="icono"
              className="size-8"
              aria-label={visible ? t('entrar.ocultar') : t('entrar.mostrar')}
              aria-pressed={visible}
              onClick={() => {
                setVisible((v) => !v);
              }}
            >
              {visible ? <EyeOff /> : <Eye />}
            </Boton>
          }
        />
        <Boton type="submit" tamano="lg" className="w-full" cargando={login.isPending}>
          {login.isPending ? t('entrar.entrando') : t('entrar.boton')}
        </Boton>
      </form>
    </PantallaDividida>
  );
}
