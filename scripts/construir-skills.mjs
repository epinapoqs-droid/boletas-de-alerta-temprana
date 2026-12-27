#!/usr/bin/env node
// Índice de skills de SAAT: lee las etiquetas del código y construye las skills reutilizables.
//
//   npm run skills            actualiza skills/INDICE.md y construye todo en ../skills-construidas (fuera del repo)
//   npm run skills:revisar    solo comprueba etiquetas, rutas, datos sensibles e índice al día (no escribe nada)
//
// Etiquetas en el código:
//   // @skill: nombre-uno, nombre-dos      en las primeras líneas: el archivo entero es fuente de esas skills
//   // @skill-inicio: nombre … // @skill-fin: nombre      solo ese tramo (en .sql, con «--»)
// Las migraciones ya aplicadas no se tocan: sus funciones se nombran en skills/indice.json.
// Una skill con skills/guias/<nombre>/GUIA.md sale «lista»; sin guía sale en borradores/, con su código de origen.

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateRawSync } from 'node:zlib';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const revisar = process.argv.includes('--revisar');
const SALIDA = path.resolve(process.argv.slice(2).find(a => !a.startsWith('--')) ?? path.join(REPO, '..', 'skills-construidas'));
const errores = [];
const leer = p => fs.readFileSync(path.join(REPO, p), 'utf8').replace(/\r\n/g, '\n');
const existe = p => fs.existsSync(path.join(REPO, p));

const { skills } = JSON.parse(leer('skills/indice.json'));
const nombres = new Set(skills.map(s => s.nombre));
if (nombres.size !== skills.length) errores.push('indice.json: hay un nombre repetido.');
for (const s of skills) {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(s.nombre) || s.nombre.length > 64) errores.push(`${s.nombre}: nombre no válido (minúsculas, números y guiones).`);
  if (!s.descripcion || s.descripcion.length > 250 || /[<>"]/.test(s.descripcion)) errores.push(`${s.nombre}: descripción vacía, muy larga o con signos no permitidos.`);
}

// 1) Etiquetas. Solo archivos de git (nunca .env, node_modules ni archivos ignorados); los nuevos cuentan aunque falte el commit.
const git = args => execFileSync('git', ['-c', 'safe.directory=*', '-c', 'core.quotepath=false', ...args], { cwd: REPO, encoding: 'utf8' }).split('\n').filter(Boolean);
const archivos = [...new Set(git(['ls-files', '--cached', '--others', '--exclude-standard']))]
  .filter(f => /\.(ts|tsx|mjs|js|sql|css)$/.test(f) && !f.startsWith('skills/') && f !== 'scripts/construir-skills.mjs' && existe(f)).sort();
const fuentes = new Map(skills.map(s => [s.nombre, []])); // { archivo, desde, hasta, texto }
const agregar = (n, f) => { if (nombres.has(n)) fuentes.get(n).push(f); else errores.push(`${f.archivo}:${f.desde}: la skill «${n}» no está en skills/indice.json.`); };
const partir = t => t.split(',').map(x => x.trim()).filter(Boolean);
const sinEtiquetas = l => l.filter(x => !/^\s*(\/\/|--) @skill/.test(x)).join('\n').trimEnd() + '\n';
for (const archivo of archivos) {
  const l = leer(archivo).split('\n'); const abiertos = new Map();
  l.forEach((x, i) => {
    const m = /^\s*(?:\/\/|--) @skill(-inicio|-fin)?:\s*(.+)$/.exec(x); if (!m) { if (/^\s*(\/\/|--)\s*@skill/.test(x)) errores.push(`${archivo}:${i + 1}: etiqueta mal escrita.`); return; }
    for (const n of partir(m[2])) {
      if (!m[1]) { if (i > 2) errores.push(`${archivo}:${i + 1}: «@skill» va en las primeras líneas.`); agregar(n, { archivo, desde: 1, hasta: l.length, texto: sinEtiquetas(l), entero: true }); }
      else if (m[1] === '-inicio') { if (abiertos.has(n)) errores.push(`${archivo}:${i + 1}: «${n}» ya estaba abierta.`); abiertos.set(n, i + 1); }
      else if (!abiertos.has(n)) errores.push(`${archivo}:${i + 1}: cierre de «${n}» sin inicio.`);
      else { const d = abiertos.get(n); abiertos.delete(n); agregar(n, { archivo, desde: d + 1, hasta: i, texto: sinEtiquetas(l.slice(d, i)) }); }
    }
  });
  for (const [n, d] of abiertos) errores.push(`${archivo}:${d}: falta «@skill-fin: ${n}».`);
}

// 2) Funciones de las migraciones y archivos de fuera del repo.
function funcionSql(sql, nombre) {
  const inicio = sql.search(new RegExp(`create or replace function private\\.${nombre}\\(`)); if (inicio < 0) return null;
  const a = sql.indexOf('$$', inicio); const b = sql.indexOf('$$', a + 2); const fin = sql.indexOf(';', b);
  if (a < 0 || b < 0 || fin < 0) return null;
  return { desde: sql.slice(0, inicio).split('\n').length, hasta: sql.slice(0, fin).split('\n').length, texto: sql.slice(inicio, fin + 1) + '\n' };
}
for (const s of skills) {
  for (const m of s.sql ?? []) {
    if (!existe(m.archivo)) { errores.push(`${s.nombre}: no existe ${m.archivo}.`); continue; }
    const sql = leer(m.archivo);
    if (!m.funciones) { fuentes.get(s.nombre).push({ archivo: m.archivo, desde: 1, hasta: sql.split('\n').length, texto: sql, entero: true }); continue; }
    for (const f of m.funciones) { const x = funcionSql(sql, f); if (x) fuentes.get(s.nombre).push({ archivo: m.archivo, funcion: f, ...x }); else errores.push(`${s.nombre}: no encontré private.${f}() en ${m.archivo}.`); }
  }
  for (const e of s.externos ?? []) {
    if (existe(e)) { const t = leer(e); fuentes.get(s.nombre).push({ archivo: e, desde: 1, hasta: t.split('\n').length, texto: t, entero: true }); }
    else if (!e.startsWith('../')) errores.push(`${s.nombre}: no existe ${e}.`); // fuera del repo puede faltar en otra copia
    else console.warn(`Aviso: ${s.nombre} no llevará ${e} (no está en esta computadora).`);
  }
  if (!fuentes.get(s.nombre).length && !existe(`skills/guias/${s.nombre}/GUIA.md`)) errores.push(`${s.nombre}: no tiene código etiquetado ni guía.`);
}

// 3) Contenido de cada skill.
const guia = n => existe(`skills/guias/${n}/GUIA.md`) ? leer(`skills/guias/${n}/GUIA.md`).trim() : null;
function propios(dir, base = dir) {
  const abs = path.join(REPO, dir); if (!fs.existsSync(abs)) return [];
  return fs.readdirSync(abs, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)).flatMap(d => { const p = `${dir}/${d.name}`; return d.isDirectory() ? propios(p, base) : [[p.slice(base.length + 1), leer(p)]]; }).filter(([p]) => p !== 'GUIA.md');
}
function armar(s) {
  const g = guia(s.nombre); const ref = new Map(); const tabla = [];
  for (const f of fuentes.get(s.nombre)) {
    const nombre = f.archivo.replace(/^\.\.\//, '').replace(/^supabase\/migrations\//, '').replace(/[[\]]/g, '').replace(/^\./, '').replace(/\//g, '__');
    const donde = f.funcion ? `función \`${f.funcion}\`` : f.entero ? 'completo' : `líneas ${f.desde} a ${f.hasta}`;
    const marca = nombre.endsWith('.sql') ? '--' : nombre.endsWith('.yml') || nombre === 'gitignore' ? '#' : '//';
    ref.set(nombre, (ref.has(nombre) ? ref.get(nombre) + '\n' : `${marca} Ejemplo real de SAAT: ${f.archivo}. Es una referencia para leer, no para copiar tal cual.\n\n`) + f.texto);
    tabla.push(`| \`referencias/${nombre}\` | ${donde} |`);
  }
  const partes = ['---', `name: ${s.nombre}`, `description: "${s.descripcion}"`, '---', ''];
  if (g) partes.push(g); else partes.push(`# ${s.nombre}`, '', `**Borrador.** Le falta la guía. Qué enseña: ${s['enseña']}`, '', 'Hasta tener la guía, leer el código de origen, explicar la idea y proponer los pasos antes de usarlo.');
  if (tabla.length) partes.push('', '## Código de origen (SAAT)', '', 'Leer solo el que haga falta. Los nombres (docente, sección, boleta) son del ejemplo: cambiarlos por los del proyecto.', '', '| Archivo | Qué trae |', '| --- | --- |', ...tabla);
  const recursos = (s.recursos ?? []).map(r => { if (!existe(`skills/guias/${r}`)) { errores.push(`${s.nombre}: no existe el recurso ${r}.`); return null; } return [r.split('/').slice(1).join('/'), leer(`skills/guias/${r}`)]; }).filter(Boolean);
  return { lista: !!g, archivos: [['SKILL.md', partes.join('\n') + '\n'], ...propios(`skills/guias/${s.nombre}`), ...recursos, ...[...ref].map(([n, t]) => [`referencias/${n}`, t])] };
}
const armadas = skills.map(s => ({ s, ...armar(s) }));

// 4) Nada sensible: claves, correos reales, rutas de la computadora ni identificadores de servicios.
const PROHIBIDO = [[/eyJ[A-Za-z0-9_-]{20,}/, 'una clave'], [/sb_secret_[A-Za-z0-9]{6,}/, 'una clave secreta'], [/ghp_[A-Za-z0-9]{20,}/, 'un token de GitHub'], [/postgres(ql)?:\/\/[^\s:]+:[^\s@[]+@/, 'una conexión con contraseña'],
  [/[A-Za-z0-9._%+-]+@(?!colegio-prueba\.test|otro\.test|familia\.)[A-Za-z0-9-]+\.(com|cr|net|org|edu)\b/i, 'un correo'], [/[A-Z]:\\Users\\/i, 'una ruta personal'], [/\b(prj|team|dpl)_[A-Za-z0-9]{16,}/, 'un identificador de Vercel'], [/https:\/\/[a-z]{20}\.supabase\.co/, 'la dirección de la base']];
for (const a of armadas) for (const [p, t] of a.archivos) for (const [rx, que] of PROHIBIDO) if (rx.test(t)) errores.push(`${a.s.nombre}/${p}: contiene ${que}.`);

// 5) Índice legible (se genera; no se edita a mano).
const md = ['# Índice de skills de SAAT', '', '> Lo genera `npm run skills` a partir de las etiquetas `@skill` del código y de `skills/indice.json`. No editarlo a mano.', '',
  `${armadas.filter(a => a.lista).length} listas y ${armadas.filter(a => !a.lista).length} en borrador. Para terminar un borrador, escribir \`skills/guias/<nombre>/GUIA.md\`.`, ''];
for (const g of [...new Set(skills.map(s => s.grupo))]) {
  md.push(`## ${g}`, '', '| Skill | Estado | Qué enseña | Sirve para |', '| --- | --- | --- | --- |');
  for (const a of armadas) if (a.s.grupo === g) md.push(`| [\`${a.s.nombre}\`](#${a.s.nombre}) | ${a.lista ? 'lista' : 'borrador'} | ${a.s['enseña']} | ${a.s.sirve_para} |`);
  md.push('');
}
md.push('## De dónde sale cada una', '');
for (const a of armadas) {
  md.push(`### ${a.s.nombre}`, '');
  const f = fuentes.get(a.s.nombre).map(x => { const t = x.funcion ? ` · \`${x.funcion}\`` : x.entero ? '' : ' (un tramo)'; return x.archivo.startsWith('../') ? `- \`${x.archivo}\`${t}` : `- [\`${x.archivo}\`](../${x.archivo.replace(/\[/g, '%5B').replace(/\]/g, '%5D')})${t}`; });
  md.push(...(f.length ? f : ['- Solo su guía y sus archivos en `skills/guias`.']), '');
}
const indice = md.join('\n');
if (revisar && (!existe('skills/INDICE.md') || leer('skills/INDICE.md') !== indice)) errores.push('skills/INDICE.md no está al día: corre «npm run skills».');
if (errores.length) { console.error(`\n${errores.length} problema(s):\n- ${errores.join('\n- ')}\n`); process.exit(1); }
if (revisar) { console.log(`Todo bien: ${skills.length} skills, ${armadas.filter(a => a.lista).length} listas.`); process.exit(0); }
if (SALIDA === REPO || SALIDA.startsWith(REPO + path.sep)) { console.error('La salida debe quedar fuera del repositorio.'); process.exit(1); }

// 6) Escribir carpetas y paquetes .skill (un zip). Se sobrescribe; no se borra nada.
function zip(entradas) {
  const partes = [], central = []; let pos = 0;
  for (const [nombre, texto] of entradas) {
    const n = Buffer.from(nombre), d = Buffer.from(texto), z = deflateRawSync(d), crc = crc32(d);
    const c = Buffer.alloc(26); c.writeUInt16LE(20, 0); c.writeUInt16LE(0x800, 2); c.writeUInt16LE(8, 4); c.writeUInt16LE(0, 6); c.writeUInt16LE(0x5c21, 8);
    c.writeUInt32LE(crc, 10); c.writeUInt32LE(z.length, 14); c.writeUInt32LE(d.length, 18); c.writeUInt16LE(n.length, 22);
    const local = Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), c, n, z]);
    const resto = Buffer.alloc(14); resto.writeUInt32LE(pos, 10);
    central.push(Buffer.concat([Buffer.from('PK\x01\x02\x14\x00', 'latin1'), c, resto, n])); partes.push(local); pos += local.length;
  }
  const dir = Buffer.concat(central); const fin = Buffer.alloc(22); fin.write('PK\x05\x06', 0, 'latin1');
  fin.writeUInt16LE(entradas.length, 8); fin.writeUInt16LE(entradas.length, 10); fin.writeUInt32LE(dir.length, 12); fin.writeUInt32LE(pos, 16);
  return Buffer.concat([...partes, dir, fin]);
}
fs.writeFileSync(path.join(REPO, 'skills/INDICE.md'), indice);
for (const a of armadas) {
  const dir = path.join(SALIDA, a.lista ? 'listas' : 'borradores', a.s.nombre);
  for (const [p, t] of a.archivos) { fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true }); fs.writeFileSync(path.join(dir, p), t); }
  if (a.lista) { fs.mkdirSync(path.join(SALIDA, 'paquetes'), { recursive: true }); fs.writeFileSync(path.join(SALIDA, 'paquetes', `${a.s.nombre}.skill`), zip(a.archivos.map(([p, t]) => [`${a.s.nombre}/${p}`, t]))); }
}
console.log(`Índice: skills/INDICE.md\nSkills: ${armadas.filter(a => a.lista).length} listas y ${armadas.filter(a => !a.lista).length} borradores en ${SALIDA}`);
