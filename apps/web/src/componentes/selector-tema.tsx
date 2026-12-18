import { Monitor, Moon, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { useTema, type Tema } from '@/lib/tema';

import { Boton } from './ui/boton';
import { Menu, MenuContenido, MenuDisparador, MenuGrupoRadio, MenuItemRadio } from './ui/menu';

const iconos = { claro: Sun, oscuro: Moon, sistema: Monitor } as const;

export function SelectorTema() {
  const { t } = useTranslation();
  const { tema, cambiar } = useTema();
  const Icono = iconos[tema];
  return (
    <Menu>
      <MenuDisparador asChild>
        <Boton variante="fantasma" tamano="icono" aria-label={t('barra.tema.etiqueta')}>
          <Icono />
        </Boton>
      </MenuDisparador>
      <MenuContenido>
        <MenuGrupoRadio
          value={tema}
          onValueChange={(v) => {
            cambiar(v as Tema);
          }}
        >
          {(['claro', 'oscuro', 'sistema'] as const).map((v) => {
            const I = iconos[v];
            return (
              <MenuItemRadio key={v} value={v}>
                <I className="size-4 text-secundario" aria-hidden />
                {t(`barra.tema.${v}`)}
              </MenuItemRadio>
            );
          })}
        </MenuGrupoRadio>
      </MenuContenido>
    </Menu>
  );
}
