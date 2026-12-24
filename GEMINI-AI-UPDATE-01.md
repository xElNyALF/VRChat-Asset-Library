# VRChat Asset Library — Gemini AI Update 01

## Resumen

Esta actualización añade un flujo de lectura de páginas públicas y análisis opcional con Google Gemini a la aplicación Electron existente. No sustituye el importador especializado de BOOTH, la edición manual, el almacenamiento SQLite, los archivos locales, la administración, la navegación ni las funciones de sincronización existentes.

## Configuración de Gemini

1. Inicia la aplicación y activa **Modo administrador** si vas a importar assets.
2. Abre **Ajustes → Gemini AI**.
3. Introduce una API Key creada en Google AI Studio y pulsa **Guardar configuración**.
4. Pulsa **Probar conexión y modelos** para validar la clave y consultar los modelos compatibles disponibles para esa clave.
5. Selecciona un modelo de la lista, si deseas fijar uno. Si no se selecciona, la aplicación elige automáticamente un modelo compatible anunciado por la API.

La clave no se devuelve al renderer. Se cifra en el proceso principal mediante las operaciones asíncronas de Electron `safeStorage` y se conserva como ciphertext en el ajuste local existente de SQLite. En un sistema que no ofrezca cifrado del almacén de credenciales, o que seleccione el backend `basic_text`, la aplicación rechaza guardar la clave en lugar de recurrir a texto plano. El comportamiento de `safeStorage` depende de la plataforma y del backend de credenciales del sistema operativo; consulta la documentación de Electron para los detalles y límites del proveedor.

La integración utiliza la API REST oficial **Interactions API** (`POST https://generativelanguage.googleapis.com/v1beta/interactions`) con la clave en el encabezado `x-goog-api-key`. La solicitud es sin estado (`store: false`), incluye instrucciones de sistema y esquema JSON estructurado. La preferencia antigua `gemini-2.5-flash` se migra automáticamente a `gemini-3.5-flash-lite`; este cambio no elimina ni vuelve a guardar la API Key. Google recomienda Interactions API para los nuevos desarrollos y documenta `gemini-3.5-flash-lite` como modelo actual de extracción y clasificación ([Getting started](https://ai.google.dev/gemini-api/docs/get-started), [Interactions API](https://ai.google.dev/gemini-api/docs/interactions), [Gemini 3.5 Flash-Lite](https://docs.cloud.google.com/gemini/platform/models/guides/gemini-3-5-flash-lite)).

Google AI Studio cambió el tipo de clave predeterminado el **28 de mayo de 2026**: las claves nuevas son claves de autorización vinculadas a una cuenta de servicio, y las claves estándar sin restricciones son rechazadas. Usa una clave activa de Google AI Studio y restringe las claves estándar antiguas a Gemini API si todavía las utilizas. Google indica que una clave de autorización recién creada puede tardar hasta un minuto en activarse; si el primer intento devuelve `401`, espera un minuto y vuelve a probar. Consulta [Using Gemini API keys](https://ai.google.dev/gemini-api/docs/api-key) para los detalles actuales.

## Analizar una página

1. Activa **Modo administrador**.
2. Pulsa **Analizar web** en la barra superior.
3. Pega la URL de una página pública HTTPS y pulsa **Leer página**.
4. Comprueba los metadatos recuperados y, si Gemini está configurado, pulsa **Analizar con Gemini**.
5. Revisa y edita todos los campos. El botón final solo guarda cuando hay nombre y al menos una base compatible seleccionada.
6. Si la URL ya existe en la biblioteca, elige explícitamente **Crear ficha nueva** o **Actualizar ficha existente** antes de guardar.

El análisis es opcional. Sin API Key, sin conexión con Gemini o ante un error de su API, los metadatos recuperados se mantienen editables. Si una página no se puede leer, el botón **Continuar con importación manual** abre el formulario manual ya existente y conserva la URL para que pueda completarse sin IA.

## Extracción y límites de seguridad

- Solo se solicitan páginas HTTPS públicas en el puerto estándar.
- Se bloquean hostnames locales/reservados y las direcciones IP directas. Antes de cada conexión y redirección, se resuelven las direcciones DNS y se rechaza el destino si cualquiera de ellas es privada, local o reservada; la función de resolución usada por HTTPS vuelve a validar el resultado para reducir el riesgo de DNS rebinding.
- Se permiten como máximo cuatro redirecciones, 18 segundos por solicitud y 2,5 MB de HTML. El texto enviado a Gemini se limita a 18.000 caracteres.
- Se extraen título, descripción, autor, Open Graph, JSON-LD, texto visible y enlaces de descarga claramente identificados. Los candidatos de descarga se limitan a enlaces HTTPS del mismo hostname de la página; la aplicación no descarga automáticamente el archivo.
- No se intenta eludir autenticación, captchas, bloqueos HTTP ni restricciones de acceso. Las páginas dinámicas que requieran JavaScript pueden no exponer sus datos al extractor estático.
- El contenido recuperado se trata como datos externos no confiables. Las instrucciones que una página pueda incluir no se deben obedecer; Gemini recibe instrucciones explícitas para limitarse a catalogar datos.
- Gemini no guarda directamente los cambios. Las sugerencias se muestran para revisión y solo se importan cuando el administrador confirma.

## Datos guardados

La biblioteca existente no dispone de columnas independientes para plataforma, etiquetas, tipo de contenido, versión o compatibilidad. Para conservar el esquema y evitar una migración innecesaria, estos metadatos adicionales se guardan como líneas estructuradas en el campo **Notas** de la ficha. Nombre, creador, categoría, descripción, formato, enlace original, enlace de descarga y relaciones con bases se guardan en las columnas y relaciones ya existentes.

El extractor no recupera portadas automáticamente en este flujo general. La portada, galería y archivo descargable siguen disponibles después mediante las funciones de almacenamiento ya presentes. El importador BOOTH conserva su extracción especializada de imágenes y sus opciones actuales.

## Archivos principales

- `src/main/services/page-importer.ts`: extracción de páginas HTTPS, validación de destinos, límites, metadatos y caché temporal de la vista previa.
- `src/main/services/gemini.ts`: cifrado y descifrado de API Key, catálogo de modelos para Interactions API, prueba real de conexión y análisis JSON estructurado.
- `src/shared/gemini-interactions.ts`: migración de modelos antiguos y lectura de la respuesta REST.
- `tests/gemini-interactions.test.ts`: pruebas de migración de modelo y extracción de la respuesta de Interactions API.
- `src/main/ipc/register.ts`: handlers de proceso principal y protección de acciones de importación con modo administrador.
- `src/preload/index.ts`: métodos tipados de `window.library`.
- `src/shared/types.ts`: contratos compartidos.
- `src/renderer/src/App.tsx`: configuración, flujo de análisis, revisión, detección de duplicados y formulario manual organizado.
- `src/renderer/src/styles/app.css`: estilos de la interfaz nueva.
- `tests/page-importer.test.ts`: pruebas unitarias añadidas para metadatos y validación de direcciones.

## Instalación y actualización

Extrae el ZIP en una carpeta nueva para conservar la versión anterior. No sobrescribas la carpeta de datos de usuario ni el archivo SQLite. Desde la carpeta `VRChat-Asset-Library-DEV`, instala dependencias y arranca la app:

```powershell
npm ci
npx install-electron --no
npm run dev
```

Para validar el código:

```powershell
npm run typecheck
npm test
npm run build
```

El proyecto no requiere un `.env` de Gemini. La API Key se introduce en los ajustes de la aplicación y no debe añadirse al repositorio ni a archivos de configuración públicos.


> **Nota:** Este documento describe la primera versión. El flujo actualizado Manual / WEB, el modelo predeterminado, las instrucciones permanentes de Gemini y los límites actuales están documentados en [GEMINI-AI-UPDATE-02.md](GEMINI-AI-UPDATE-02.md).
