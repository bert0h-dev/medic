import { cva, type VariantProps } from 'class-variance-authority';
import { CircleAlert, CircleCheck, Info, TriangleAlert, type LucideIcon } from 'lucide-react';
import { type ReactNode } from 'react';

import { cn } from '@/lib/utilidades';

const variantes = cva('flex gap-3 rounded-panel border p-3.5 text-sm', {
  variants: {
    variante: {
      exito: 'border-exito/40 bg-exito-suave text-exito-texto',
      advertencia: 'border-advertencia/40 bg-advertencia-suave text-advertencia-texto',
      peligro: 'border-peligro/40 bg-peligro-suave text-peligro-texto',
      info: 'border-info/40 bg-info-suave text-info-texto',
    },
  },
  defaultVariants: { variante: 'info' },
});

const iconos: Record<NonNullable<VariantProps<typeof variantes>['variante']>, LucideIcon> = {
  exito: CircleCheck,
  advertencia: TriangleAlert,
  peligro: CircleAlert,
  info: Info,
};

/** Alert semántico. Peligro anuncia con role=alert; el resto con role=status. */
export function Aviso({
  variante = 'info',
  titulo,
  children,
  className,
}: VariantProps<typeof variantes> & { titulo?: string; children?: ReactNode; className?: string }) {
  const Icono = iconos[variante ?? 'info'];
  return (
    <div
      role={variante === 'peligro' ? 'alert' : 'status'}
      className={cn(variantes({ variante }), className)}
    >
      <Icono className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0 space-y-0.5">
        {titulo && <p className="font-semibold">{titulo}</p>}
        {children && <div>{children}</div>}
      </div>
    </div>
  );
}
