import { X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { cn } from '@/lib/utilidades';

import { Boton } from './boton';

/** Diálogo modal. `bloqueado` impide cerrarlo por fuera o con Escape (valores de una sola vez). */
export function Dialogo({
  abierto,
  alCambiar,
  titulo,
  descripcion,
  children,
  ancho = 'max-w-lg',
  bloqueado = false,
}: {
  abierto: boolean;
  alCambiar: (abierto: boolean) => void;
  titulo: string;
  descripcion?: string;
  children: ReactNode;
  ancho?: string;
  bloqueado?: boolean;
}) {
  const { t } = useTranslation();
  const impedir = (e: Event) => {
    if (bloqueado) e.preventDefault();
  };
  return (
    <Dialog.Root open={abierto} onOpenChange={alCambiar}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
        <Dialog.Content
          {...(descripcion ? {} : { 'aria-describedby': undefined })}
          onInteractOutside={impedir}
          onEscapeKeyDown={impedir}
          className={cn(
            'fixed top-1/2 left-1/2 z-50 flex max-h-[90dvh] w-[calc(100vw-1.5rem)] -translate-x-1/2 -translate-y-1/2 flex-col rounded-panel border border-borde bg-elevada shadow-flotante',
            'data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95',
            ancho,
          )}
        >
          <div className="flex items-start justify-between gap-4 border-b border-borde px-5 py-4">
            <div className="min-w-0">
              <Dialog.Title className="text-xl font-semibold">{titulo}</Dialog.Title>
              {descripcion && (
                <Dialog.Description className="mt-1 text-sm text-secundario">
                  {descripcion}
                </Dialog.Description>
              )}
            </div>
            {!bloqueado && (
              <Dialog.Close asChild>
                <Boton variante="fantasma" tamano="icono" aria-label={t('admin.comun.cerrar')}>
                  <X />
                </Boton>
              </Dialog.Close>
            )}
          </div>
          <div className="overflow-y-auto px-5 py-5">{children}</div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

/** Pie de acciones de un diálogo o formulario. */
export function AccionesDialogo({ children }: { children: ReactNode }) {
  return <div className="mt-6 flex flex-wrap justify-end gap-2">{children}</div>;
}
