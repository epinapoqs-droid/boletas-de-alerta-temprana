# Boletas de Alerta Temprana (ATO)

Aplicación estática para GitHub Pages: crea boletas ATO en el navegador, administra un padrón local e integra carga opcional a OneDrive. No es la aplicación de Registro.

## Publicar en GitHub Pages

1. Crea un repositorio y sube el contenido completo de esta carpeta, incluida `templates/` y `vendor/`.
2. En **Settings → Pages**, publica la rama `main` desde la carpeta raíz (`/(root)`).
3. Abre la dirección de GitHub Pages. Para instalarla como aplicación de escritorio, usa la opción de instalar del navegador.

El service worker permite conservar la interfaz y el machote en caché después de la primera visita. Para evitar una versión anterior, actualiza la página tras publicar cambios.

## Pantalla de acceso

La aplicación muestra una pantalla que solicita una clave compartida antes de mostrar la interfaz. La clave inicial se entrega al administrador del proyecto y se puede distribuir a los docentes por un medio separado.

Esta pantalla es una barrera sencilla de uso: GitHub Pages y el repositorio siguen siendo públicos. El código HTML/JavaScript y el verificador se pueden inspeccionar, y una persona con conocimientos técnicos puede omitir la pantalla. No uses aquí contraseñas institucionales ni guardes datos reales de estudiantes en GitHub. Para control de acceso real se requiere proteger el sitio en el servicio de alojamiento o utilizar autenticación institucional.

## Funciones

- Formulario ATO con los 74 indicadores, estados, observaciones, fechas, plan de atención y contacto familiar.
- Gestión de secciones y padrón de estudiantes, ingreso desde el formulario e importación de `.xlsx`, `.xls` y `.csv` con vista previa.
- Descarga Excel rellenando el machote institucional `templates/BOLETAATOFERTAIIICICLOYEDUCDIVERSIFICADA (6).xlsx` (boleta, seguimiento y plan de atención). No usa el formato genérico de salida temprana.
- Respaldo e importación de los datos en JSON.
- Carga directa a la carpeta configurada de OneDrive con Microsoft Entra ID y Microsoft Graph. Requiere Client ID SPA, permiso delegado `Files.ReadWrite` y acceso a la cuenta propietaria de la carpeta. El botón de descarga local se mantiene disponible por separado.

## Datos y límites

Los estudiantes, secciones, boletas y ajustes se guardan en IndexedDB en el navegador del docente. No se suben al repositorio ni se comparten automáticamente entre profesores o computadoras. GitHub Pages aloja archivos estáticos; no ofrece una base de datos compartida ni backend. Mantén respaldos JSON fuera del repositorio y nunca subas archivos con datos reales de estudiantes.

La dirección OneDrive directa solo abre el servicio. La verificación real de la cuenta institucional y la carga automática requieren iniciar sesión con Entra ID. Para limitar la institución, define los dominios aprobados.

## Configuración de Entra ID

Registra una aplicación de plataforma **Single-page application (SPA)** en Microsoft Entra ID. Agrega como redirect URI la dirección exacta de GitHub Pages del proyecto, por ejemplo `https://usuario.github.io/repositorio/`. Configura permiso delegado de Microsoft Graph `Files.ReadWrite` (y `User.Read`) y el consentimiento requerido por la organización. En la app, abre **Configurar nube** y guarda Client ID, Tenant ID, dominio institucional, correo del docente y nombre de carpeta.

Los valores de `config.js` y los ajustes de la interfaz son visibles al público en el navegador. No incluyas secretos, contraseñas, tokens, listas ni boletas en GitHub. Usa el Client ID público de la SPA únicamente; Microsoft no entrega secretos de cliente a una app estática.

## Dependencias del navegador

Las bibliotecas ExcelJS, SheetJS y MSAL Browser están incluidas en `vendor/`. La aplicación carga `templates/` al generar un Excel; asegúrate de publicar ese directorio junto con los archivos de la raíz.
