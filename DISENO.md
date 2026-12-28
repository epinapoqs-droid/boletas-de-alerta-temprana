# Diseño de SAAT

**Para quién y dónde se usa:** docentes de colegio, en la computadora del aula o en el celular; también administración, auxiliares y personal administrativo.
**Idea en una frase:** la misma estructura del Registro Académico (tarjetas con dibujo y barra inferior), en azul espacial con luz neón.

Decisión de Carlos (25/12/2026): que SAAT siga el diseño del Registro. Reemplaza al diseño «Talonario», que no le gustó.

| Rasgo | Decisión | Por qué |
|---|---|---|
| Navegación | Barra inferior centrada: Inicio, Nueva boleta, Nueva incidencia, los módulos del colegio según el permiso y «Más» | Igual que el Registro; sirve con el pulgar |
| Pieza principal | Inicio con bienvenida, ocho tarjetas ilustradas (cuatro columnas; dos en el celular) y un resumen con datos reales | Se reconoce cada módulo por su dibujo |
| Color | Noche azul `#060d1a`, tarjetas `#0f2135`, neón `#6fe3f0`. Las pantallas de trabajo van en claro con botones azul petróleo `#14657a` | Las tablas y los formularios largos se leen mejor en claro |
| Letra | Inter, incluida en `app/fonts` (licencia OFL) | La del Registro |
| Forma | Esquinas suaves y borde fino con brillo | La del Registro |
| Sello | La barra gira como una rueda al pasar el cursor | La del Registro |

**Dónde está:** `app/estilo.css` (variables y estilos, después de `globals.css`), `app/components/app-shell.tsx` (franja, barra y «Más»), `app/components/modulos.ts` (tarjetas y módulos), `app/components/barra-rueda.ts`, `Inicio` en `app/page.tsx`.

**Dibujos** (`public/ilustraciones`, proporción 9:4): `asistencia`, `incidencias`, `estudiantes` y `secciones` vienen del Registro; `boletas`, `buzon`, `mover` y `cuenta` se dibujaron para SAAT.

**Tutorial** (`/tutorial`): una línea con lo que va primero y lo que depende de eso, no un manual. Para docentes: sección, materia, estudiantes, pasar lista, encargado, mensaje. Para soporte: además, «Preparar el colegio». Los pasos y su estado real están en `app/tutorial/pasos.ts`. En el inicio, `para-empezar.tsx` muestra el paso que sigue hasta que el docente pasa su primera lista.

**Registro de asistencia** (26/12/2026, según la imagen de Carlos): secciones a la izquierda; a la derecha «Asistencia», «Pasar lista» y «Resumen REAC» sobre la misma hoja; arriba, período, sesiones y grupo dividido. En la tabla, el estado se lee en una pastilla y se cambia con «Cambiar»; abajo, los totales. Estilos `reg-*` en `app/estilo.css`.

**Secciones por grado** (28/12/2026, pedido de Carlos): las secciones van dentro de su grado y todo empieza cerrado; se abre al tocarlo (`app/components/por-grado.tsx`). Se usa en Mis secciones, Asistencia, Soporte y las descargas. Asistencia no abre ninguna sección sola, salvo que se llegue desde «Pasar lista» de una tarjeta.

**Quién asigna** (28/12/2026): las secciones y materias se asignan solo en el Panel de soporte (auxiliares, administración y administrativos). Ninguna otra pantalla permite elegirlas, ni siquiera a soporte.

**Mis secciones** (26/12/2026): una tarjeta por sección asignada, también para el administrador, con sus materias, «Pasar lista» y «Respaldo» en Excel (semana, mes, todo el año o fechas elegidas). Estilos `ms-*`; pantalla en `app/components/mis-secciones.tsx`; Excel en `lib/excel-asistencia.ts`.

**No hacer:** repetir en «Más» lo que en el inicio ya está como tarjeta; poner tablas sobre fondo oscuro; inventar cifras en el resumen.
