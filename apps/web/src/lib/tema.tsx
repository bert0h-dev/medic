import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';

export type Tema = 'claro' | 'oscuro' | 'sistema';
const CLAVE = 'medic.tema'; // misma clave que el script de index.html

const leer = (): Tema => {
  try {
    const v = localStorage.getItem(CLAVE);
    return v === 'claro' || v === 'oscuro' ? v : 'sistema';
  } catch {
    return 'sistema';
  }
};

export const aplicarTema = (tema: Tema) => {
  const oscuro =
    tema === 'oscuro' || (tema === 'sistema' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.classList.toggle('dark', oscuro);
};

const Contexto = createContext<{ tema: Tema; cambiar: (t: Tema) => void } | null>(null);

export function ProveedorTema({ children }: { children: ReactNode }) {
  const [tema, setTema] = useState<Tema>(leer);

  useEffect(() => {
    aplicarTema(tema);
    if (tema !== 'sistema') return;
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const alCambiar = () => {
      aplicarTema('sistema');
    };
    mq.addEventListener('change', alCambiar);
    return () => {
      mq.removeEventListener('change', alCambiar);
    };
  }, [tema]);

  const cambiar = (t: Tema) => {
    try {
      localStorage.setItem(CLAVE, t);
    } catch {
      // sin almacenamiento: el tema vale solo para esta sesión
    }
    setTema(t);
  };

  return <Contexto value={{ tema, cambiar }}>{children}</Contexto>;
}

export function useTema() {
  const c = useContext(Contexto);
  if (!c) throw new Error('useTema fuera de ProveedorTema');
  return c;
}
