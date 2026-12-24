# VRChat Asset Library

Aplicación de escritorio para organizar una biblioteca **local** de bases de avatar y assets de VRChat. Está construida con Electron, React y TypeScript, con catálogo SQLite y archivos en una ubicación elegida por el usuario.

> **Estado del proyecto:** versión de desarrollo / pre-lanzamiento. La compilación y las pruebas deben ejecutarse en el equipo de destino antes de distribuir una versión oficial.


## Update 66 — Supabase configurado para el propietario

La configuración de Proyecto Enlace se ha vinculado al proyecto Supabase elegido por el propietario (`gradbvpxnsgsnzvzxfqh`). El paquete privado de preparación incluye únicamente la URL y la clave pública Publishable necesarias para compilar el cliente; los usuarios finales no deben introducir claves ni ejecutar SQL. La configuración no incluye secretos de administración. Consulta `UPDATE-66-SUPABASE-PROJECT-CONFIG.md` para los límites de verificación.

## Funcionalidades

- Catálogo local de bases y assets, con categorías, favoritos y relaciones de compatibilidad.
- Vista conjunta de todos los recursos y vista conjunta de todos los modelos, sin una sección «Multibase» separada.
- Portadas y galerías de imágenes administradas localmente.
- Importación manual y desde páginas web públicas; incluye un flujo especializado para BOOTH.
- Análisis opcional con Gemini para clasificar assets/bases, organizar requisitos y traducir contenido al español.
- Centro de descargas con progreso porcentual, velocidad en tiempo real, cancelación y estados de descarga/extracción.
- Descarga mediante enlaces asignados a cada ficha (incluidos enlaces de Google Drive compatibles).
- Instalación automática de ZIP en carpetas independientes; conserva la estructura del paquete y elimina el ZIP temporal tras una extracción correcta.
- Detección de instalaciones locales, archivos eliminados o incompletos y actualización de la biblioteca con F5.
- Destino de descargas configurable desde Ajustes.
- Modo administrador local para crear, editar, ordenar y eliminar registros.
- Biblioteca unificada para consultar Assets y Bases desde una sola sección, conservando sus tipos y funciones específicas.
- **Proyecto Enlace (opcional):** grupos familiares privados de hasta 10 miembros, catálogo combinado de aportaciones, invitaciones, roles y publicación automática opcional de nuevas incorporaciones.

**La biblioteca personal sigue siendo local y funciona sin conexión.** Proyecto Enlace es un espacio adicional y voluntario que usa Supabase para cuentas, permisos y fichas compartidas. No existe un catálogo global ni público. Los archivos originales y las imágenes de portada/galería permanecen en cada equipo; en esta primera entrega se sincronizan metadatos y enlaces de origen/descarga.

La consulta y organización de datos personales ya guardados funciona sin conexión. La importación web, Gemini, las descargas desde enlaces externos y Proyecto Enlace requieren Internet.

## Tecnologías

- Electron
- React 19 + TypeScript
- Vite / electron-vite
- SQLite mediante `sql.js`
- Vitest

## Requisitos

- Windows 10/11 (plataforma objetivo).
- Node.js **24.21.0** recomendado (se indica en `.nvmrc`); mínimo declarado: `22.16.0`.
- npm incluido con Node.js.

## Instalación y desarrollo

Desde la carpeta raíz del proyecto:

```powershell
npm ci
npm run dev
```

También puedes ejecutar `INSTALL_AND_START.bat` en Windows. El script comprueba Node.js, instala las dependencias de escritorio y abre Electron en modo desarrollo.

### Verificaciones

```powershell
npm run typecheck
npm test
npm run build
npm run verify
```

`npm run verify` ejecuta las comprobaciones de TypeScript, Vitest y la compilación de escritorio.

### Crear paquetes para Windows

```powershell
npm run dist:win
```

O ejecuta `BUILD_WINDOWS.bat`. Los artefactos se generan en `release/`.

## Configurar Gemini AI

1. Inicia la aplicación.
2. Abre **Configuración → Gemini AI**.
3. Introduce tu clave de Google AI Studio, selecciona el modelo y prueba la conexión.
4. Utiliza **Analizar todo con Gemini AI** desde el importador WEB/BOOTH.

La clave se gestiona en el proceso principal de Electron y se cifra mediante `safeStorage`. No coloques claves API en el código fuente, archivos `.env` versionados, capturas ni issues. El análisis con Gemini requiere conexión y está sujeto a los límites de Google.

## Datos locales y secretos

- Catálogo: `%APPDATA%\vrchat-asset-library\library.sqlite` (modo normal).
- Modo portable: carpeta `VRChat Asset Library Data` junto al ejecutable cuando Electron se inicia en modo portable.
- Archivos importados: carpeta de biblioteca configurada por el usuario.
- La clave de Gemini se gestiona mediante el proceso principal de Electron y `safeStorage`; no se incluye en este repositorio.

## Fase 2 — Ubicación central de la biblioteca

En **Configuración → Ubicación de la biblioteca** puedes elegir dónde se guardan los archivos originales de assets y bases, las portadas y las galerías. La app crea `objects/`, `previews/`, `.incoming/`, `backups/` y `exports/`; al cambiar de carpeta copia y verifica SHA-256, actualiza las rutas de archivos e historial de descargas y conserva la ubicación anterior como respaldo. No se permite cambiar mientras hay descargas activas.

El catálogo SQLite y las credenciales cifradas por `safeStorage` permanecen en el perfil local de Windows, para mantener la apertura offline y no trasladar secretos a una unidad externa. Consulta [PHASE-02-LIBRARY-STORAGE.md](PHASE-02-LIBRARY-STORAGE.md) antes de desconectar o mover una unidad.


## Seguridad y contribución

- No publiques bases de datos personales, carpetas `asset-previews`, archivos descargados ni credenciales.
- Antes de abrir un issue, elimina tokens, claves y datos privados de los registros.
- No hay una licencia de código abierto incluida actualmente (`UNLICENSED`). No se debe asumir permiso para redistribuir o reutilizar el código sin autorización del propietario.
- Las notas históricas se conservan en el repositorio. Los documentos anteriores a Update 22 pueden describir funciones que fueron retiradas; no son instrucciones para la versión actual.

## Actualizaciones recientes

- **Update 22 — Local Only:** antecedente histórico que retiró catálogo global y sincronización pública. La biblioteca local sigue siendo la base de la aplicación; Proyecto Enlace añade ahora un espacio familiar privado y opcional, sin reintroducir un catálogo global. Consulta `UPDATE-22-LOCAL-ONLY.md`.
- **Update 63 — Proyecto Enlace:** unificación de navegación Assets/Bases, grupos familiares privados, roles, invitaciones, catálogo compartido y opción de compartir automáticamente futuras incorporaciones. Consulta `PROJECT-ENLACE-SETUP.md` y la migración SQL.

- **Update 06 — Offline & Performance:** persistencia optimizada y consultas locales en segundo plano.
- **Update 07 — Gemini Model Recovery:** catálogo de modelos y respaldo ante límites de cuota.
- **Update 08 — Premium Library Home:** rediseño de la portada de Inicio.
- **Fase 2 — Storage & Unified Scale:** ubicación central para originales, portadas y galerías, migración verificada por SHA-256, historial de descargas reubicado y escala de detalle ajustada al Inicio. Consulta [PHASE-02-LIBRARY-STORAGE.md](PHASE-02-LIBRARY-STORAGE.md).

Para detalles técnicos y límites conocidos, consulta los informes `*-TEST-REPORT.md` incluidos en el repositorio.

---

## Development Update 03 — modo administrador y rendimiento

- Se eliminó la entrada redundante «Todos los assets»; «Inicio» es la entrada principal.
- Se añadió «Modo administrador» en Configuración. Al activarlo aparecen las acciones para agregar y mantener bases/assets; al desactivarlo, la app queda en modo de consulta y descarga.
- El estado del modo administrador se conserva en SQLite.
- Se optimizó el catálogo reduciendo desenfoques por tarjeta, difiriendo contenido fuera de pantalla, usando imágenes con decodificación asíncrona, `useDeferredValue`, memoización y contadores precalculados.
- Ver detalles y límites de validación en `DEVELOPMENT-UPDATE-03.md`.


## Atlas Identity Integration — Update 01

La identidad Atlas ya está integrada en el código Electron: icono de aplicación, fondo del centro de recursos y paleta carbón/rojo/blanco con acentos dorados. Consulta `ATLAS-INTEGRATION-01.md` para ver los cambios y las validaciones.

## Navegación de bases (ATLAS UPDATE 03)
En la barra lateral, el acceso al catálogo completo de bases ahora aparece como una acción compacta `Ver todas` en la misma línea del encabezado `BASES`. Las bases individuales permanecen debajo como filtros directos. Esto elimina la fila redundante sin perder la vista agregada ni los accesos individuales. Consulta `SIDEBAR-NAVIGATION-UPDATE-01.md`.

## Atlas x VRChat — Detail Workspace 01

La ficha de una base ahora funciona como un espacio de trabajo con navegación lateral visible, banner temático VRChat/Atlas, cuadrícula de recursos compatibles y panel derecho con pestañas de Información, Galería y Archivos. Consulta `ATLAS-VRCHAT-DETAIL-01.md` para los detalles y el estado de validación.


## Importación automática de fichas BOOTH — Update 01

Con **Modo administrador** activo, la barra superior muestra **Importar URL**. Pega una URL pública de un producto BOOTH, analiza la ficha, revisa/corrige los metadatos y elige si se guardará como asset o como base. El importador recupera título, creador, descripción, URL original, formatos/categoría sugeridos y portada + hasta 20 imágenes públicas del CDN de BOOTH.

La importación de la ficha NO descarga el archivo `.unitypackage`, `.fbx` o `.zip`; ese archivo se añade después mediante importación local o un enlace directo autorizado. No se muestran ni guardan precios. Los assets requieren confirmar manualmente sus bases compatibles. Consulta [BOOTH-IMPORT-UPDATE-01.md](BOOTH-IMPORT-UPDATE-01.md) para límites, seguridad y verificación.

## Detección de requisitos de assets

El importador BOOTH puede detectar dependencias mencionadas en la descripción (por ejemplo lilToon, Poiyomi, Modular Avatar, VRCFury, NDMF, VRChat SDK, AudioLink y versiones de Unity). Antes de guardar, el administrador puede revisar, corregir, eliminar o agregar requisitos manualmente. Las fichas muestran si el recurso está disponible localmente, si está instalado localmente, si solo figura en el catálogo o si debe verificarse externamente.

Esta comprobación compara recursos y archivos registrados en Atlas; no inspecciona un proyecto Unity ni confirma qué paquetes están instalados en Unity. Consulta `REQUIREMENTS-DETECTION-UPDATE-01.md` para conocer los estados y sus límites.


## Admin / BOOTH Import Update 02

- El importador separa dependencias obligatorias, recomendaciones, versiones probadas y características utilizadas. El ejemplo japonés reconoce lilToon obligatorio, VRChat SDK 3.70 o superior, VRC Constraint como característica y Unity 2022.3.22f1 como versión probada.
- Los nombres conocidos de bases pueden mostrarse con su nombre canónico (por ejemplo `しなの` → `Shinano`) sin perder el título original.
- En Modo administrador, las tarjetas permiten eliminación mediante clic derecho y reordenamiento persistente por arrastrar y soltar.
- Las escrituras administrativas se validan también en el proceso principal de Electron.
- Detalles, límites y pasos de ejecución: `ADMIN-IMPORT-UPDATE-02.md`.


## Gemini AI — Update 02

El botón superior **Importar** abre el selector **Manual / Por WEB**. El método WEB reconoce automáticamente BOOTH y abre el importador especializado sin pedir la URL dos veces. Desde el propio importador se encuentra **Analizar todo con Gemini AI**, que utiliza un prompt permanente para identificar el asset, traducir el texto público recuperado al español y conservar el original para revisión. El formulario manual sigue funcionando sin IA.

El modelo predeterminado es **`gemini-4-hydrogen`** (multimodal y equilibrado para análisis y clasificación). También se ofrecen Gemini 4 Neon (respuesta rápida), Gemini 4 Carbon (análisis avanzado) y Gemini 3.5 Flash-Lite como alternativa. Las preferencias antiguas u obsoletas se migran automáticamente, sin borrar la API Key cifrada. La integración usa Interactions API y salida JSON estructurada. La extracción de páginas aplica validación DNS/IP contra SSRF y límites de tiempo, redirecciones y tamaño. La clave continúa cifrada mediante Electron `safeStorage` en el proceso principal.

Consulta [GEMINI-AI-UPDATE-02.md](GEMINI-AI-UPDATE-02.md) para el flujo, prompt permanente, configuración y límites de extracción. Los resultados de validación están en [GEMINI-AI-UPDATE-02-TEST-REPORT.md](GEMINI-AI-UPDATE-02-TEST-REPORT.md). La lectura sigue limitada al HTML público que entrega el servidor y no ejecuta JavaScript de la página. Gemini sí puede inspeccionar visualmente una muestra acotada de hasta cuatro imágenes públicas descargadas de forma segura; el usuario también puede seleccionar manualmente las imágenes que se guardarán.


## Atlas UI & Library Cleanup — Update 03

- Inicio se rediseñó como portada independiente del catálogo, con resumen real, bases y categorías; «Explorar biblioteca» abre el catálogo. Se retiraron los bloques de estado del sistema y últimos añadidos, junto con los ejemplos precargados.
- Al arrancar, la base de datos elimina únicamente assets y bases con `is_demo = 1`, conserva las fichas reales y mantiene las categorías. También elimina únicamente el registro de demostración «Ejemplo de creador» cuando ya no tiene fichas asociadas; no elimina creadores reales sin fichas. Se retiraron diez ilustraciones SVG de muestra que ya no se utilizaban.
- La barra superior se simplificó: búsqueda global retirada, indicador de administrador reducido a un escudo, accesos únicos a Configuración e Importar y un icono para abrir el centro de descargas.
- El centro de descargas ahora es una ventana modal compacta que se cierra al hacer clic fuera. Se retiró su acceso duplicado de la navegación y del Inicio.
- Los diálogos de importación, edición y portada se cierran al hacer clic en el fondo; se retiraron sus botones de cierre `X`. La `X` de la ventana principal y la del visor de imágenes ampliadas se conservan porque cumplen funciones diferentes.
- Clic derecho sobre bases o assets en modo administrador abre opciones para abrir la ficha, editarla o eliminarla. El menú no se muestra en modo usuario.
- BOOTH reutiliza la primera imagen como portada y primera referencia de galería en lugar de almacenar dos copias procesadas. Además, las galerías filtran imágenes visualmente casi idénticas (hash perceptual) para limpiar duplicados de importaciones anteriores. En la vista previa BOOTH, la portada no vuelve a repetirse en las miniaturas.
- Configuración se reorganizó en tarjetas y columnas, con Gemini AI y copias/restauración en secciones amplias.

Consulta `DEVELOPMENT-UPDATE-04.md` y `DEVELOPMENT-UPDATE-04-TEST-REPORT.md` para el detalle y el estado de validación.


## Atlas Refinement — Update 04

- El importador WEB muestra miniaturas de las imágenes públicas detectadas. Puedes quitar o volver a incluir cada imagen antes de importar; la primera seleccionada se asigna como portada y las demás a la galería. Las URLs se validan de nuevo en el proceso principal y solo se permiten imágenes extraídas de la vista previa pendiente.
- La selección de imágenes del formulario manual muestra miniaturas locales reducidas, identifica la portada y permite quitar elementos antes de guardar. Se filtran selecciones repetidas por miniatura idéntica.
- Se compactó el menú contextual administrativo (abrir, editar y eliminar) y se mantiene la confirmación previa al borrado.
- BOOTH usa una cola compartida para lecturas: una URL repetida reutiliza la petición activa y las distintas URLs se procesan en secuencia, evitando el mensaje de importación ya en curso.
- Se mejora la normalización de requisitos repetidos y su agrupación por tipo; la ficha se centra en la descripción del producto y deja los requisitos en su sección categorizada.
- La clasificación Gemini distingue asset, base o resultado no concluyente. El modelo multimodal principal es `gemini-4-hydrogen`; ante indisponibilidad de modelo, se prueban `gemini-3.8-flash` y `gemini-3.5-flash-lite` en ese orden.

Consulta `UI-REFINEMENT-UPDATE-04.md` y `DEVELOPMENT-UPDATE-05-TEST-REPORT.md` para detalles y límites de validación.

## Latest UI refinement

See [UI & Performance Update 05](./UI-PERFORMANCE-UPDATE-05.md) for the latest changes to save responsiveness, base cards, the collapsed navigation control, and dark native select menus. See [the test report](./UI-PERFORMANCE-UPDATE-05-TEST-REPORT.md) for verified checks and remaining validation requirements.


## Offline & Performance — Optimization Update 06

La biblioteca local no requiere conexión a Internet para consultar, organizar, editar o mantener fichas ya guardadas, ni para gestionar imágenes y archivos locales. Las funciones que sí dependen de Internet son la importación desde páginas públicas, el análisis con Gemini y las descargas desde enlaces externos.

Esta actualización reduce las esperas locales:

- Las escrituras de SQLite se agrupan durante una ventana corta de 180 ms y se guardan de forma atómica; las modificaciones pendientes se fuerzan al cerrar la aplicación.
- Las imágenes de portada y galería se guardan como archivos locales por hash SHA-256 en `asset-previews`, en lugar de mantener sus bytes dentro del archivo SQLite. Esto evita exportar de nuevo todas las imágenes al modificar una ficha.
- La migración de base de datos versión 7 mueve las imágenes BLOB existentes a esos archivos locales. Las copias de catálogo siguen siendo portables: al exportarlas, la aplicación vuelve a incluir los bytes de las imágenes en el snapshot.
- El inicio devuelve primero el catálogo local. La detección de instalaciones y archivos locales se consulta después y por separado; la navegación del catálogo reutiliza los datos ya cargados.
- La comprobación periódica de almacenamiento se realiza cada 60 segundos y no bloquea el catálogo.
- Gemini aplica reintentos con espera progresiva para errores temporales y prueba modelos alternativos si el servicio o el modelo configurado no responde. Los errores HTTP 503 pueden seguir ocurriendo cuando Google está saturado; ningún fallback puede garantizar disponibilidad si todo el servicio está afectado.

Para más detalles y el estado exacto de pruebas, consulta `OPTIMIZATION-UPDATE-06.md` y `OPTIMIZATION-UPDATE-06-TEST-REPORT.md`.

## Gemini Model Catalogue & Quota Recovery — Update 07

- El selector combina los modelos devueltos por `models.list` para tu API Key con los modelos generales documentados para Gemini Interactions API. Los organiza en dos grupos: detectados por la clave y catálogo oficial con acceso por verificar.
- El catálogo carga automáticamente al abrir Configuración; no necesitas pulsar primero «Probar conexión» para ver modelos.
- Ante una cuota HTTP 429, modelo no disponible o fallo temporal, Gemini intenta alternativas: primero modelos devueltos por tu clave y después otros modelos documentados. Se prueban hasta diez alternativas y la preferencia guardada no se cambia automáticamente.
- Los límites de proyecto o facturación no se pueden evitar cambiando de modelo.

Consulta `GEMINI-MODEL-RECOVERY-UPDATE-07.md` y `GEMINI-MODEL-RECOVERY-UPDATE-07-TEST-REPORT.md` para los detalles, las pruebas y sus límites.

## Interfaz Update 10 — LiveDesk-inspired

La actualización 10 introduce un sistema visual de escritorio unificado: navegación lateral contraída por defecto en nuevas instalaciones, iconos outline de Lucide, Inicio sin banner promocional grande, paneles de detalle y configuración más sobrios y preferencias locales de apariencia. En Ajustes → Apariencia se puede cambiar tema oscuro/claro, color de acento, densidad, radio de esquinas, animaciones y estado inicial de la navegación. Estas preferencias se guardan en el perfil local de Electron.

Consulta `UI-REDESIGN-LIVEDESK-UPDATE-10.md` para el detalle de los cambios y las comprobaciones pendientes.


## Google Drive downloads (Update 12)

Administrators can paste a Google Drive file-sharing URL into an asset or base download field. Set the Drive file's General access to **Anyone with the link — Viewer**. Users download the file from the in-app **Descargar** button and monitor progress in the **Centro de descargas**; they do not need to open Drive. Folder links and private Drive files are not supported by this link-based workflow.

## Update 14 — Descargas e instalación automática

En **Configuración → Destino de descargas e instalaciones** puedes elegir la carpeta donde se crearán las instalaciones futuras. Por defecto se utiliza `Documentos/VRChatDownloads`. Cada asset/base crea una carpeta independiente. Los ZIP se extraen allí automáticamente y el archivo temporal se elimina al terminar correctamente; si hay un error, se conserva para recuperación. El centro de descargas muestra porcentaje, bytes transferidos, velocidad y fase de instalación.

## Update 43 (0.1.33)

- BOOTH toolbar compacted to reduce the vertical space used by search, categories and filters.
- Bases now uses the BOOTH-style image-led catalogue grid with search, installation-state filters and sorting.
- No database migration required.

## Proyecto Enlace — preparación única de la nube

La versión distribuible incorpora la URL y la clave Publishable de Supabase durante la compilación. Los usuarios finales no configuran Supabase. Quien prepara el instalador debe seguir `PROJECT-ENLACE-CLOUD-SETUP.md`, ejecutar el SQL de `supabase/PROJECT-ENLACE-INSTALL.sql` una vez en el Dashboard y usar `PREPARAR-UPDATE-66.bat` antes de `BUILD_WINDOWS.bat`.

Nunca distribuyas `.env.local`, claves `sb_secret_`, `service_role`, contraseñas de base de datos ni tokens personales.

## GitHub Releases y actualizaciones automáticas

La publicación de versiones estables está automatizada mediante GitHub Actions. Las instalaciones Windows NSIS comprueban periódicamente GitHub Releases y descargan las actualizaciones en segundo plano. La versión portable requiere actualización manual.

Consulta [GITHUB-AUTO-UPDATES.md](./GITHUB-AUTO-UPDATES.md) para configurar el secreto de Proyecto Enlace, publicar la primera versión y crear futuras releases. No subas `.env.local`.
