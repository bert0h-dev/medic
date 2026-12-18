import { Check } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { type ComponentProps } from 'react';

import { cn } from '@/lib/utilidades';

export const Menu = DropdownMenu.Root;
export const MenuDisparador = DropdownMenu.Trigger;
export const MenuGrupoRadio = DropdownMenu.RadioGroup;

export function MenuContenido({
  className,
  ...props
}: ComponentProps<typeof DropdownMenu.Content>) {
  return (
    <DropdownMenu.Portal>
      <DropdownMenu.Content
        sideOffset={6}
        align="end"
        className={cn(
          'z-50 min-w-48 rounded-panel border border-borde bg-elevada p-1 text-sm text-texto shadow-flotante',
          'data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95',
          className,
        )}
        {...props}
      />
    </DropdownMenu.Portal>
  );
}

const claseItem =
  'flex cursor-default items-center gap-2 rounded-control px-2.5 py-2 outline-none select-none data-[highlighted]:bg-acento-suave data-[disabled]:opacity-50';

export function MenuItem({ className, ...props }: ComponentProps<typeof DropdownMenu.Item>) {
  return <DropdownMenu.Item className={cn(claseItem, className)} {...props} />;
}

export function MenuItemRadio({
  className,
  children,
  ...props
}: ComponentProps<typeof DropdownMenu.RadioItem>) {
  return (
    <DropdownMenu.RadioItem className={cn(claseItem, 'pl-8 relative', className)} {...props}>
      <DropdownMenu.ItemIndicator className="absolute left-2.5">
        <Check className="size-4 text-acento-texto" aria-hidden />
      </DropdownMenu.ItemIndicator>
      {children}
    </DropdownMenu.RadioItem>
  );
}

export function MenuEtiqueta({ className, ...props }: ComponentProps<typeof DropdownMenu.Label>) {
  return (
    <DropdownMenu.Label
      className={cn('px-2.5 py-1.5 text-xs text-secundario', className)}
      {...props}
    />
  );
}

export function MenuSeparador() {
  return <DropdownMenu.Separator className="-mx-1 my-1 h-px bg-borde" />;
}
