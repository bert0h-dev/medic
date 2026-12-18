import { useId, type ComponentProps, type ReactNode } from 'react';

import { cn } from '@/lib/utilidades';

export const claseInput =
  'h-10 w-full rounded-control border border-borde bg-superficie px-3 text-sm text-texto placeholder:text-secundario transition-colors hover:border-secundario/60 focus-visible:border-acento focus-visible:outline-2 focus-visible:outline-offset-0 disabled:opacity-50';

/** Etiqueta + control + ayuda, con los `aria-*` conectados. */
export function Campo({
  etiqueta,
  ayuda,
  derecha,
  error,
  className,
  ...props
}: Omit<ComponentProps<'input'>, 'id'> & {
  etiqueta: string;
  ayuda?: string;
  derecha?: ReactNode;
  error?: string | undefined;
}) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium">
        {etiqueta}
      </label>
      <div className="relative">
        <input
          id={id}
          aria-describedby={error ? `${id}-error` : ayuda ? `${id}-ayuda` : undefined}
          aria-invalid={error ? true : undefined}
          className={cn(
            claseInput,
            derecha && 'pr-11',
            error && 'border-peligro hover:border-peligro',
            className,
          )}
          {...props}
        />
        {derecha && <div className="absolute inset-y-0 right-1 flex items-center">{derecha}</div>}
      </div>
      {error && (
        <p id={`${id}-error`} className="text-xs text-peligro-texto">
          {error}
        </p>
      )}
      {ayuda && !error && (
        <p id={`${id}-ayuda`} className="text-xs text-secundario">
          {ayuda}
        </p>
      )}
    </div>
  );
}
