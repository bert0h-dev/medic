import { cva, type VariantProps } from 'class-variance-authority';
import { type ComponentProps } from 'react';

import { cn } from '@/lib/utilidades';

const variantes = cva(
  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap',
  {
    variants: {
      variante: {
        neutra: 'border-borde bg-superficie text-secundario',
        acento: 'border-acento/30 bg-acento-suave text-acento-texto',
        exito: 'border-exito/40 bg-exito-suave text-exito-texto',
        advertencia: 'border-advertencia/40 bg-advertencia-suave text-advertencia-texto',
        peligro: 'border-peligro/40 bg-peligro-suave text-peligro-texto',
      },
    },
    defaultVariants: { variante: 'neutra' },
  },
);

export function Insignia({
  variante,
  className,
  ...props
}: ComponentProps<'span'> & VariantProps<typeof variantes>) {
  return <span className={cn(variantes({ variante }), className)} {...props} />;
}
