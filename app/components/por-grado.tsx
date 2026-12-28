import type { ReactNode } from 'react';
import { ChevronRight } from 'lucide-react';

/** Agrupa por grado sin cambiar el orden en que vienen (la base ya los ordena de 7.º a 12.º). */
export function agrupar<T extends { nivel: string }>(lista: T[]): [string, T[]][] {
  const g = new Map<string, T[]>();
  for (const x of lista) { const k = x.nivel || 'Sin grado'; const l = g.get(k); if (l) l.push(x); else g.set(k, [x]); }
  return [...g];
}

// Las secciones se muestran por grado y cerradas: se abre solo el grado que se toca.
// `abierto` deja a la vista el grado de la sección elegida; al elegir en otro grado, el anterior se cierra.
export default function PorGrado<T extends { nivel: string }>({ lista, abierto, nota, children }: {
  lista: T[]; abierto?: (x: T) => boolean; nota?: (grupo: T[]) => ReactNode; children: (grupo: T[], grado: string) => ReactNode;
}) {
  return <div className="grados">{agrupar(lista).map(([grado, grupo]) => <details key={grado} className="grado" open={abierto ? grupo.some(abierto) : undefined}>
    <summary><ChevronRight size={18} aria-hidden="true"/><strong>{grado}</strong><span>{grupo.length} {grupo.length === 1 ? 'sección' : 'secciones'}</span>{nota?.(grupo)}</summary>
    <div className="grado-cuerpo">{children(grupo, grado)}</div></details>)}</div>;
}
