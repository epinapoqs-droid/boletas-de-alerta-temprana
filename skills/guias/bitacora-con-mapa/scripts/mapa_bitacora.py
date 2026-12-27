#!/usr/bin/env python3
"""Genera un mapa JSON de una bitácora en Markdown, para encontrar una parte sin leerla entera.

Uso:  python3 mapa_bitacora.py BITACORA.md [--salida MAPA.json] [--temas temas.json]
temas.json (opcional):  {"base-de-datos": ["migración", "tabla"], "publicacion": ["commit", "despliegue"]}

Niveles: «## » secciones, «### » subsecciones y filas de tabla con fecha, y puntos con título en negrita.
Cada nodo trae sus líneas y el texto exacto para buscarlo. Solo usa la biblioteca estándar.
"""
import argparse, datetime, json, pathlib, re

FECHA = re.compile(r'\b(20\d\d-\d\d-\d\d)\b')
COMMIT = re.compile(r'`([0-9a-f]{7,40})`')


def corto(t, n=110):
    t = re.sub(r'\*\*|`', '', t).strip()
    return t if len(t) <= n else t[:n - 1].rstrip() + '…'


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('bitacora', type=pathlib.Path)
    ap.add_argument('--salida', type=pathlib.Path)
    ap.add_argument('--temas', type=pathlib.Path)
    a = ap.parse_args()
    temas = json.loads(a.temas.read_text(encoding='utf-8')) if a.temas else {}
    rx = {k: re.compile(r'(?<!\w)(' + '|'.join(map(re.escape, v)) + r')(?!\w)', re.I) for k, v in temas.items() if v}
    lineas = a.bitacora.read_text(encoding='utf-8').splitlines()
    indices = {'tema': {}, 'fecha': {}, 'commit': {}}

    def nodo(ident, titulo, ini, fin, fecha=None):
        texto = '\n'.join(lineas[ini - 1:fin])
        for k, r in rx.items():
            if r.search(texto): indices['tema'].setdefault(k, []).append(ident)
        for c in sorted(set(COMMIT.findall(texto))): indices['commit'].setdefault(c, []).append(ident)
        if fecha: indices['fecha'].setdefault(fecha, []).append(ident)
        return {'id': ident, 'titulo': corto(titulo), 'fecha': fecha, 'lineas': [ini, fin], 'buscar': lineas[ini - 1].strip()[:90]}

    # Encabezados reales: los que están dentro de un bloque de código no cuentan.
    enc, codigo = [], False
    for i, l in enumerate(lineas, 1):
        if l.lstrip().startswith('```'): codigo = not codigo
        m = None if codigo else re.match(r'^(##|###) (.+)', l)
        if m: enc.append((i, len(m.group(1)), m.group(2).strip()))
    secciones = []
    h2 = [e for e in enc if e[1] == 2]
    for n, (ini, _, titulo) in enumerate(h2, 1):
        fin = h2[n][0] - 1 if n < len(h2) else len(lineas)
        sec = {'id': str(n), 'titulo': corto(titulo), 'lineas': [ini, fin], 'buscar': '## ' + titulo, 'partes': []}
        h3 = [e for e in enc if e[1] == 3 and ini < e[0] <= fin]
        tope = h3[0][0] - 1 if h3 else fin
        for i in range(ini + 1, tope + 1):
            l = lineas[i - 1]
            fila = re.match(r'^\|\s*(20\d\d-\d\d-\d\d)[^|]*\|\s*(.+?)\s*\|', l)
            punto = re.match(r'^\s*(?:[-*]|\d+\.)\s+\*\*(.+?)\*\*', l)
            if fila or punto:
                sec['partes'].append(nodo(f'{n}.{len(sec["partes"]) + 1}', (fila.group(2) if fila else punto.group(1)), i, i, fila.group(1) if fila else None))
        for j, (hi, _, ht) in enumerate(h3):
            hf = h3[j + 1][0] - 1 if j + 1 < len(h3) else fin
            f = FECHA.search(ht)
            p = nodo(f'{n}.{len(sec["partes"]) + 1}', ht, hi, hf, f.group(1) if f else None)
            p['puntos'] = [{'titulo': corto(m.group(1)), 'linea': i} for i in range(hi + 1, hf + 1)
                           if (m := re.match(r'^\s*(?:[-*]|\d+\.)\s+\*\*(.+?)\*\*', lineas[i - 1]))]
            sec['partes'].append(p)
        f = FECHA.search(titulo)
        if f: indices['fecha'].setdefault(f.group(1), []).append(str(n))
        secciones.append(sec)
    salida = a.salida or a.bitacora.with_name('MAPA-' + a.bitacora.stem + '.json')
    mapa = {'bitacora': a.bitacora.name, 'lineas_totales': len(lineas),
            'generado': datetime.datetime.now().astimezone().isoformat(timespec='seconds'),
            'como_usar': 'Buscar en los índices por tema, fecha o commit, abrir solo «lineas» de ese nodo. Si no calzan, usar «buscar» y regenerar el mapa.',
            'indice_por_tema': indices['tema'], 'indice_por_fecha': dict(sorted(indices['fecha'].items())), 'indice_por_commit': indices['commit'], 'secciones': secciones}
    salida.write_text(json.dumps(mapa, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print(f'{salida.name}: {len(secciones)} secciones, {sum(len(s["partes"]) for s in secciones)} partes, {len(indices["commit"])} commits.')


if __name__ == '__main__':
    main()
