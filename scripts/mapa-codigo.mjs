/**
 * Escribe MAPA-CODIGO.md y el ÍNDICE de los archivos que tienen etiquetas «MARK:».
 * Uso: npm run mapa           escribe el mapa y los índices.
 *      npm run mapa:revisar   no escribe nada; falla si el mapa o un índice no está al día.
 * Solo lee código y migraciones: no se conecta a la base ni abre archivos .env.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REVISAR = process.argv.includes('--revisar');
const GRANDE = 200; // líneas: a partir de aquí un archivo debería tener etiquetas
const SALIDA = 'MAPA-CODIGO.md';

const crudo = f => fs.readFileSync(path.join(RAIZ, f), 'utf8');
const leer = f => crudo(f).replace(/\r\n/g, '\n');
const unicos = l => [...new Set(l)].sort((a, b) => a.localeCompare(b, 'es'));
const codigo = l => l.map(x => `\`${x}\``).join(', ') || '—';
const celda = t => t.replace(/\s+/g, ' ').replace(/\|/g, '\\|').trim();
const linea = (t, i) => t.slice(0, i).split('\n').length;
const pendientes = [];

function recorrer(dir, filtro) {
  return fs.readdirSync(path.join(RAIZ, dir), { withFileTypes: true }).flatMap(d => {
    const f = `${dir}/${d.name}`;
    return d.isDirectory() ? recorrer(f, filtro) : filtro.test(d.name) ? [f] : [];
  });
}
function escribir(f, texto) {
  const existe = fs.existsSync(path.join(RAIZ, f));
  if (existe && leer(f) === texto) return;
  pendientes.push(f);
  if (!REVISAR) fs.writeFileSync(path.join(RAIZ, f), existe && crudo(f).includes('\r\n') ? texto.replace(/\n/g, '\r\n') : texto);
}

const archivos = [...['app', 'lib'].flatMap(d => recorrer(d, /\.tsx?$/)), 'proxy.ts'].sort();

// MARK: Índice dentro de cada archivo
// Va después de «// @skill», que debe seguir en las primeras líneas.
const INDICE = /\/\*\n \* ÍNDICE[^\n]*\n(?: \*[^\n]*\n)*? \*\/\n/;
const etiquetas = new Map();
const fuentes = new Map();
for (const f of archivos) {
  const antes = leer(f);
  const cuerpo = antes.replace(INDICE, '');
  const halladas = [...cuerpo.matchAll(/^\s*(?:\/\/|\{\/\*) MARK: (.+?)(?: \*\/\})?$/gm)].map(m => m[1].trim());
  let despues = cuerpo;
  if (halladas.length) {
    etiquetas.set(f, halladas);
    if (new Set(halladas).size !== halladas.length) console.warn(`Etiqueta repetida en ${f}.`);
    const skill = cuerpo.match(/^\/\/ @skill:[^\n]*\n/)?.[0] ?? '';
    despues = `${skill}/*\n * ÍNDICE: busca «MARK» y el título. Lo escribe scripts/mapa-codigo.mjs.\n${halladas.map(t => ` * - ${t}`).join('\n')}\n */\n${cuerpo.slice(skill.length)}`;
  }
  escribir(f, despues);
  fuentes.set(f, despues);
}

// MARK: Funciones y tablas de la base
// Una función puede redefinirse en varias migraciones: vale la última.
const funciones = new Map();
const tablas = new Map();
for (const f of recorrer('supabase/migrations', /\.sql$/).sort()) {
  const sql = leer(f);
  for (const m of sql.matchAll(/create (?:table|(?:or replace )?view)(?: if not exists)?\s+(?:public\.)?([a-z_0-9]+)/gi)) if (!tablas.has(m[1])) tablas.set(m[1], `${f}:${linea(sql, m.index)}`);
  for (const m of sql.matchAll(/create (?:or replace )?function\s+(?:(public|private)\.)?([a-z_0-9]+)\s*\(/gi)) {
    const marca = /\bas\s+(\$[a-z_]*\$)/i.exec(sql.slice(m.index));
    const inicio = marca ? m.index + marca.index + marca[0].length : m.index;
    const fin = marca ? sql.indexOf(marca[1], inicio) : sql.indexOf(';', m.index);
    funciones.set(`${m[1] ?? 'public'}.${m[2]}`, { nombre: m[2], donde: `${f}:${linea(sql, m.index)}`, archivo: f, inicio, sql, cuerpo: sql.slice(inicio, fin) });
  }
}
const tablasEn = cuerpo => [...tablas.keys()].filter(t => new RegExp(`\\b(?:from|join|into|update)\\s+(?:only\\s+)?(?:public\\.)?${t}\\b`, 'i').test(cuerpo));
/** Tablas de una función, siguiendo las que llama (el envoltorio público llama a la privada). */
function tablasDe(clave, vistas = new Set()) {
  if (vistas.has(clave) || !funciones.has(clave)) return [];
  vistas.add(clave);
  const { cuerpo } = funciones.get(clave);
  const llama = [...cuerpo.matchAll(/\b(private|public)\.([a-z_0-9]+)\s*\(/g)].map(m => `${m[1]}.${m[2]}`);
  return unicos([...tablasEn(cuerpo), ...llama.flatMap(c => tablasDe(c, vistas))]);
}

// MARK: Relaciones entre archivos
const resolver = (desde, ruta) => {
  const base = ruta.startsWith('@/') ? ruta.slice(2) : ruta.startsWith('.') ? path.posix.join(path.posix.dirname(desde), ruta) : null;
  return base && ['', '.ts', '.tsx', '/index.ts', '/index.tsx'].map(x => base + x).find(x => fuentes.has(x));
};
const importa = new Map(archivos.map(f => [f, unicos([...fuentes.get(f).matchAll(/(?:from|import\()\s*['"]([^'"]+)['"]/g)].map(m => resolver(f, m[1])).filter(Boolean))]));
const rutaDe = f => f.replace(/^app/, '').replace(/\/(page|route)\.tsx?$/, '') || '/';
const pantallas = archivos.filter(f => /^app\/(.*\/)?page\.tsx$/.test(f));
const apis = archivos.filter(f => /\/route\.ts$/.test(f));
const piezas = archivos.filter(f => f.startsWith('app/') && !pantallas.includes(f) && !apis.includes(f) && f !== 'app/layout.tsx');
const patrones = apis.map(f => [rutaDe(f), new RegExp(`^${rutaDe(f).replace(/\[[^\]]+\]/g, '[^/]+')}$`)]);
const llamaApi = f => {
  const urls = [...fuentes.get(f).matchAll(/\/(?:api|auth)\/(?:\$\{[^}]*\}|[^'"`\s?)<>])*/g)].map(m => m[0].replace(/\$\{[^}]*\}/g, 'x'));
  return patrones.filter(([ruta, p]) => urls.some(u => u === ruta || (p.test(u) && !patrones.some(([r]) => r === u)))).map(([ruta]) => ruta);
};
const publicas = unicos([...funciones].filter(([c]) => c.startsWith('public.')).map(([, v]) => v.nombre));
const llamaFuncion = f => publicas.filter(n => new RegExp(`\\brpc(?:<[^()]*>)?\\(\\s*'${n}'`).test(fuentes.get(f)));
const usaTabla = f => [...tablas.keys()].filter(t => fuentes.get(f).includes(`.from('${t}')`));
/** Piezas y lógica que usa un archivo, también a través de otras. El marco común no cuenta. */
const COMUNES = new Set(['app/components/app-shell.tsx', 'app/components/modulos.ts']);
const alcance = (f, vistos = new Set()) => {
  for (const x of importa.get(f)) if (!vistos.has(x) && !COMUNES.has(x) && !pantallas.includes(x)) { vistos.add(x); alcance(x, vistos); }
  return [...vistos];
};
const conPiezas = (f, medir) => unicos([f, ...alcance(f)].flatMap(medir));
const lineas = f => fuentes.get(f).split('\n').length - 1;
/** Primera frase del comentario que abre el archivo. */
const resumen = f => {
  const t = fuentes.get(f).replace(/^\/\/ @skill:[^\n]*\n/, '').replace(INDICE, '').replace(/^(?:\s*(?:'use (?:client|server)';?|import\s[^;]*;)\n)+/, '').trimStart();
  const m = t.match(/^\/\*\*?([\s\S]*?)\*\//) ?? t.match(/^((?:\/\/[^\n]*\n)+)/);
  if (!m) return '';
  const frase = m[1].split('\n').map(x => x.replace(/^\s*(\*|\/\/)\s?/, '').trim()).filter(x => x && !/eslint|^MARK/.test(x)).join(' ').split(/(?<=\.) /)[0];
  return frase.length > 170 ? `${frase.slice(0, 167).replace(/\s\S*$/, '')}…` : frase;
};
const nombres = new Map([...leer('app/components/modulos.ts').matchAll(/href: '([^'?]+)', label: '([^']+)'/g)].filter(m => m[1] !== '/').map(m => [m[1], m[2]]));

// MARK: Mensajes de error
const mensajes = new Map();
const anotar = (texto, donde) => { const t = celda(texto); if (t.length > 7 && /\s/.test(t)) mensajes.set(t, [...(mensajes.get(t) ?? []), donde]); };
for (const f of archivos) {
  const t = fuentes.get(f);
  const textos = /(?:\berror:|\berrorJson\([^;\n]*?,|\b(?:setError|fail|fallar)\((?:[^;\n]*?(?:\|\||:|\?)\s*)?|new Error\((?:[^;\n]*?\|\|\s*)?|instanceof Error \? \w+\.message :)\s*(?:'((?:[^'\\\n]|\\.)+)'|`([^`\n]+)`)/g;
  for (const m of t.matchAll(textos)) anotar((m[1] ?? m[2]).replace(/\\'/g, "'").replace(/\$\{[^}]*\}/g, '…'), `${f}:${linea(t, m.index)}`);
}
for (const [clave, v] of funciones) for (const m of v.cuerpo.matchAll(/raise exception\s+'((?:[^']|'')+)'/gi)) {
  anotar(m[1].replace(/''/g, "'").replace(/%/g, '…'), `${clave} → ${v.archivo}:${linea(v.sql, v.inicio + m.index)}`);
}

// MARK: Escribir MAPA-CODIGO.md
const corto = d => d.replace('supabase/migrations/', '');
const fila = (...c) => `| ${c.join(' | ')} |`;
const tabla = (titulos, filas) => [fila(...titulos), `|${'---|'.repeat(titulos.length)}`, ...filas];
const salida = [
  '# Mapa del código de SAAT', '',
  '> Lo escribe `npm run mapa`. **No editarlo a mano:** se pierde en la siguiente ejecución. `npm run mapa:revisar` avisa si quedó viejo.', '',
  '## Cómo encontrar una falla', '',
  '1. **Si sale un mensaje:** buscarlo en la [sección 6](#6-mensajes-de-error). Dice el archivo y la línea donde nace. «…» es un dato que cambia.',
  '2. **Si falla una pantalla sin mensaje:** buscarla en la [sección 1](#1-pantallas), abrir su API o función de la base y seguir hasta las tablas.',
  '3. **Dentro de un archivo grande:** buscar `MARK: <título>`. En VS Code las etiquetas salen en el minimapa.',
  '4. **Si sale «Ocurrió un error con la base de datos.»:** el detalle queda en los registros de Vercel con `[supabase]`.', '',
  'Las migraciones están en `supabase/migrations/`. De cada función se muestra la última versión; revisar en la base si alguna se cambió a mano.', '',
  `${pantallas.length} pantallas · ${apis.length} rutas · ${publicas.length} funciones públicas · ${tablas.size} tablas y vistas · ${mensajes.size} mensajes`, '',
  '## 1. Pantallas', '', 'Cuenta también lo que usan sus componentes. El marco común (`app-shell.tsx`) no se repite.', '',
  ...tabla(['Pantalla', 'Archivo', 'Rutas que llama', 'Funciones de la base', 'Tablas directas'], pantallas.map(f => fila(
    `${nombres.has(rutaDe(f)) ? `**${nombres.get(rutaDe(f))}** ` : ''}\`${rutaDe(f)}\``, `\`${f}\``, codigo(conPiezas(f, llamaApi)), codigo(conPiezas(f, llamaFuncion)), codigo(conPiezas(f, usaTabla))))),
  '', '## 2. Rutas del servidor', '',
  ...tabla(['Ruta', 'Métodos', 'Para qué', 'Funciones de la base', 'Tablas directas', 'Lógica'], apis.map(f => fila(
    `\`${rutaDe(f)}\``, [...fuentes.get(f).matchAll(/export (?:async )?(?:function|const) (GET|POST|PUT|PATCH|DELETE)\b/g)].map(m => m[1]).join(' '), celda(resumen(f)) || '—',
    codigo(conPiezas(f, llamaFuncion)), codigo(conPiezas(f, usaTabla)), codigo(importa.get(f).filter(x => x.startsWith('lib/')))))),
  '', '## 3. Lógica y componentes', '',
  ...tabla(['Archivo', 'Para qué', 'Exporta', 'Usado por'], [...archivos.filter(f => f.startsWith('lib/') || f === 'proxy.ts'), ...piezas].map(f => {
    const exporta = unicos([...fuentes.get(f).matchAll(/^export (?:default )?(?:async )?(?:function|const|class) (\w+)/gm)].map(m => m[1]));
    const usan = archivos.filter(o => importa.get(o).includes(f));
    return fila(`\`${f}\``, celda(resumen(f)) || '—', codigo(exporta), usan.length > 4 ? `${usan.length} archivos` : codigo(usan));
  })),
  '', '## 4. Funciones públicas de la base', '',
  ...tabla(['Función', 'Última definición', 'Tablas que toca', 'Quién la llama'], publicas.map(n => {
    const privada = funciones.get(`private.${n}`);
    return fila(`\`${n}\``, `${privada ? `\`${corto(privada.donde)}\` (lógica privada)` : `\`${corto(funciones.get(`public.${n}`).donde)}\``}`, codigo(tablasDe(`public.${n}`)), codigo(archivos.filter(f => llamaFuncion(f).includes(n))));
  })),
  '', '## 5. Tablas', '',
  ...tabla(['Tabla', 'Se crea en', 'Archivos que la leen directo', 'Funciones que la usan'], unicos([...tablas.keys()]).map(t => fila(
    `\`${t}\``, `\`${corto(tablas.get(t))}\``, codigo(archivos.filter(f => usaTabla(f).includes(t))), codigo(unicos([...funciones].filter(([, v]) => tablasEn(v.cuerpo).includes(t)).map(([c]) => c)))))),
  '', '## 6. Mensajes de error', '',
  ...tabla(['Mensaje', 'Dónde nace'], [...mensajes].sort((a, b) => a[0].localeCompare(b[0], 'es')).map(([t, d]) => fila(t, unicos(d).map(x => `\`${corto(x)}\``).join('<br>')))),
  '', '## 7. Etiquetas por archivo', '',
  ...[...etiquetas].sort((a, b) => lineas(b[0]) - lineas(a[0])).map(([f, l]) => `- **\`${f}\`:** ${l.join(' · ')}`), '',
];
escribir(SALIDA, salida.join('\n'));

const sin = archivos.filter(f => lineas(f) >= GRANDE && !etiquetas.has(f));
if (sin.length) console.warn(`Archivos de más de ${GRANDE} líneas sin etiquetas MARK: ${sin.join(', ')}`);
if (REVISAR && pendientes.length) {
  console.error(`No está al día: ${pendientes.join(', ')}. Corre «npm run mapa».`);
  process.exitCode = 1;
} else console.log(`${SALIDA} ${REVISAR ? 'está al día' : 'listo'}. ${mensajes.size} mensajes, ${etiquetas.size} archivos con etiquetas, ${pendientes.length} actualizados.`);
