import { type ComponentProps } from 'react';

import { cn } from '@/lib/utilidades';

/** Tabla con borde y superficie; en pantallas angostas se desplaza en horizontal. */
export function Tabla({ className, ...props }: ComponentProps<'table'>) {
  return (
    <div className="overflow-x-auto rounded-panel border border-borde bg-superficie">
      <table className={cn('w-full text-left text-sm', className)} {...props} />
    </div>
  );
}

export const TablaCabecera = (props: ComponentProps<'thead'>) => (
  <thead className="border-b border-borde text-secundario" {...props} />
);

export const TablaCuerpo = (props: ComponentProps<'tbody'>) => (
  <tbody className="divide-y divide-borde" {...props} />
);

export const Fila = ({ className, ...props }: ComponentProps<'tr'>) => (
  <tr className={cn('align-middle', className)} {...props} />
);

export const Th = ({ className, ...props }: ComponentProps<'th'>) => (
  <th
    scope="col"
    className={cn('px-4 py-2.5 font-medium whitespace-nowrap', className)}
    {...props}
  />
);

export const Td = ({ className, ...props }: ComponentProps<'td'>) => (
  <td className={cn('px-4 py-3', className)} {...props} />
);
