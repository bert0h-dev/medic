// Líneas de contorno ondulantes (evocan la costa del Pacífico). Se generan una vez y son estáticas;
// solo el trazo de entrada se anima (y se desactiva con prefers-reduced-motion, ver estilos.css).
const N = 18;
const trayectorias = Array.from({ length: N }, (_, i) => {
  const base = 330 + i * 38;
  const puntos: string[] = [];
  for (let x = 0; x <= 800; x += 10) {
    const y =
      base +
      (16 + i * 1.6) * Math.sin(x / 118 + i * 0.42) +
      (9 + i * 0.7) * Math.sin(x / 47 - i * 0.9);
    puntos.push(`${x === 0 ? 'M' : 'L'}${String(x)} ${y.toFixed(1)}`);
  }
  return { d: puntos.join(' '), opacidad: 0.18 + (i / (N - 1)) * 0.6, retraso: i * 90 };
});

export function Olas() {
  return (
    <svg
      viewBox="0 0 800 1000"
      preserveAspectRatio="xMidYMax slice"
      className="absolute inset-0 size-full stroke-acento dark:stroke-acento-texto"
      fill="none"
      aria-hidden
    >
      {trayectorias.map((p, i) => (
        <path
          key={i}
          d={p.d}
          pathLength={1}
          strokeWidth={1}
          strokeOpacity={p.opacidad}
          vectorEffect="non-scaling-stroke"
          className="ola"
          style={{ animationDelay: `${String(p.retraso)}ms` }}
        />
      ))}
    </svg>
  );
}
