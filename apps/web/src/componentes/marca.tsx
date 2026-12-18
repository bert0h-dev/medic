import { useTranslation } from 'react-i18next';

import { cn } from '@/lib/utilidades';

export function SimboloMarca({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('size-8', className)} aria-hidden>
      <rect width="32" height="32" rx="8" className="fill-acento" />
      <path
        d="M5 13c3-4 6-4 9 0s6 4 9 0 3-2 4-1M5 20c3-4 6-4 9 0s6 4 9 0 3-2 4-1"
        fill="none"
        stroke="var(--sobre-acento)"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Marca({ className }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <SimboloMarca />
      <span className="text-base font-semibold tracking-tight">{t('marca.nombre')}</span>
    </div>
  );
}
