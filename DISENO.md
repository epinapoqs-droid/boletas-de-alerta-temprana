# Diseño de SAAT

**Para quién y dónde se usa:** docentes de colegio, en la computadora del aula o en el celular y con pocos minutos entre lecciones; también administración, auxiliares y personal administrativo.
**Idea en una frase:** un talonario de boletas de papel con sus copias de color.

| Rasgo | Decisión | Por qué |
|---|---|---|
| Navegación | Barra abajo a la derecha (ancho completo en el celular) con «Nueva boleta», «Pasar lista» y «Menú». El menú se despliega hacia arriba en hojas: cuenta, Colegio, Mis grupos y Día a día | Lo más usado queda siempre a la vista y cerca del pulgar |
| Pieza principal | Boletas abiertas como talones: matriz de color con sección y fecha, línea perforada y cuerpo blanco | Se ve de un vistazo qué estudiante necesita seguimiento |
| Color | Papel gris claro `#eaedee`, copias rosada `#f1dade` y amarilla `#f1e6bf`, tinta `#3d3a44`, gris ciruela `#5e5566` para actuar | Tonos suaves, a pedido del usuario; todos los textos con contraste de 4,5 o más |
| Letra | Barlow Semi Condensed, incluida en `app/fonts` (licencia OFL) | Parece letra de formulario y no depende de internet |
| Forma | Esquinas rectas, sin sombras en los paneles; la línea de puntos separa como una perforación | Papel cortado |
| Sello | Las hojas del talonario que se levantan una tras otra al abrir el menú | Nadie más lo usa entre los proyectos |

**Color de cada estado:** Activada, rosada · En proceso, amarilla · En espera, gris · Cerrada, verde claro. El estado siempre va también escrito.

**Dónde está:** `app/talonario.css` (variables y estilos, se carga después de `globals.css`), `app/components/app-shell.tsx` (cabecera, barra y menú), `Inicio` en `app/page.tsx`, `app/components/admin-atajos.tsx` (se abre desde la hoja Colegio o con Alt + A).

**No hacer:** volver al menú lateral oscuro ni a los cuatro indicadores; poner sombras o esquinas redondas en los paneles; usar rosado o amarillo como adorno donde no signifiquen un estado o un grupo; inventar cifras: si no hay dato, se dice.
