import { ChevronDown } from 'lucide-react';
import { useId, type ComponentProps } from 'react';

import { cn } from '@/lib/utilidades';

import { claseInput } from './campo';

/** Select nativo con el estilo de `Campo` (accesible y cómodo en móvil). */
export function CampoSelect({
  etiqueta,
  etiquetaOculta = false,
  ayuda,
  error,
  className,
  children,
  ...props
}: Omit<ComponentProps<'select'>, 'id'> & {
  etiqueta: string;
  etiquetaOculta?: boolean;
  ayuda?: string;
  error?: string | undefined;
}) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className={cn('block text-sm font-medium', etiquetaOculta && 'sr-only')}>
        {etiqueta}
      </label>
      <div className="relative">
        <select
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : ayuda ? `${id}-ayuda` : undefined}
          className={cn(
            claseInput,
            'appearance-none pr-9',
            error && 'border-peligro hover:border-peligro',
            className,
          )}
          {...props}
        >
          {children}
        </select>
        <ChevronDown
          className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-secundario"
          aria-hidden
        />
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
