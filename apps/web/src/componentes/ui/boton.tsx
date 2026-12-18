import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import { type ComponentProps } from 'react';

import { cn } from '@/lib/utilidades';

const variantes = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 rounded-control text-sm font-medium whitespace-nowrap transition-colors disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variante: {
        primario: 'bg-acento text-sobre-acento hover:bg-acento/90',
        secundario: 'border border-borde bg-superficie text-texto hover:bg-acento-suave',
        fantasma: 'text-secundario hover:bg-acento-suave hover:text-texto',
        peligro: 'bg-peligro text-white hover:bg-peligro/90',
        enlace: 'h-auto rounded-none p-0 text-acento-texto underline-offset-4 hover:underline',
      },
      tamano: { md: 'h-9 px-4', lg: 'h-11 px-5 text-base', icono: 'size-9' },
    },
    defaultVariants: { variante: 'primario', tamano: 'md' },
  },
);

export interface BotonProps extends ComponentProps<'button'>, VariantProps<typeof variantes> {
  cargando?: boolean;
}

export function Boton({
  className,
  variante,
  tamano,
  cargando,
  children,
  disabled,
  ...props
}: BotonProps) {
  return (
    <button
      className={cn(
        variantes({ variante, tamano }),
        variante === 'enlace' && 'h-auto px-0',
        className,
      )}
      disabled={disabled === true || cargando === true}
      aria-busy={cargando}
      {...props}
    >
      {cargando && <Loader2 className="animate-spin" aria-hidden />}
      {children}
    </button>
  );
}
