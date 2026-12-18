import { Check, Minus } from 'lucide-react';
import { Checkbox as Radix } from 'radix-ui';
import { type ComponentProps, useId } from 'react';

import { cn } from '@/lib/utilidades';

/** Casilla con etiqueta; `checked="indeterminate"` para "algunos" (seleccionar todo el módulo). */
export function Casilla({
  etiqueta,
  ayuda,
  className,
  ...props
}: Omit<ComponentProps<typeof Radix.Root>, 'id' | 'children'> & {
  etiqueta: string;
  ayuda?: string;
}) {
  const id = useId();
  return (
    <div className="flex items-start gap-2.5">
      <Radix.Root
        id={id}
        className={cn(
          'mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-[4px] border border-borde bg-superficie transition-colors hover:border-secundario data-[state=checked]:border-acento data-[state=checked]:bg-acento data-[state=indeterminate]:border-acento data-[state=indeterminate]:bg-acento disabled:opacity-50',
          className,
        )}
        {...props}
      >
        <Radix.Indicator className="text-sobre-acento">
          {props.checked === 'indeterminate' ? (
            <Minus className="size-3" aria-hidden />
          ) : (
            <Check className="size-3" aria-hidden />
          )}
        </Radix.Indicator>
      </Radix.Root>
      <label htmlFor={id} className="text-sm leading-5">
        {etiqueta}
        {ayuda && <span className="block text-xs text-secundario">{ayuda}</span>}
      </label>
    </div>
  );
}
