# VRChat Asset Library — Documento maestro del proyecto

**Tipo:** Aplicación de escritorio para Windows  
**Nombre visible:** VRChat Asset Library  
**Versión del código fuente:** 0.1.0 — primera implementación integrada; el primer hito visual es TEST 01  
**Stack obligatorio:** Electron + React + TypeScript  
**Idioma inicial de la interfaz:** Español  
**Identidad visual:** Tema oscuro violeta, basado en la primera maqueta aprobada por el usuario.

---

## 1. Instrucción principal para la IA desarrolladora

Trabaja directamente dentro de la carpeta del proyecto. Antes de modificar nada, inspecciona los archivos existentes, identifica el estado real del repositorio y conserva todo lo que ya funcione. No reemplaces el proyecto entero sin necesidad.

Construye una aplicación de escritorio real, no una página web presentada como aplicación. Usa Electron para el proceso principal y las capacidades de escritorio, React para la interfaz y TypeScript en todo el código nuevo. Mantén una arquitectura modular y deja documentadas las decisiones técnicas importantes.

Implementa el proyecto por fases. **La primera entrega solicitada es TEST 01**: una aplicación Electron que arranque en Windows, reproduzca con fidelidad el diseño visual aprobado y permita navegar y probar las interacciones principales con datos de demostración. No afirmes que una descarga, una unidad o una nube están conectadas cuando todavía sean simuladas. Los estados simulados deben identificarse claramente como demostración.

No incluyas logos, nombres, colores corporativos ni referencias a Atlas Corporation, Advanced Warfare u otras compañías. El programa es un producto independiente del usuario. Su identidad visible es únicamente **VRChat Asset Library**.

No inventes URL reales, creadores, licencias, precios ni archivos descargables. Los registros de demostración deben mostrar que son ejemplos ficticios y no enlaces operativos.

---

## 2. Objetivo del producto

VRChat Asset Library es una biblioteca visual de assets relacionados con bases y modelos de avatares de VRChat. Debe permitir registrar y consultar ropa, zapatos, accesorios, cabello, texturas y otros recursos, mostrar para qué bases son compatibles, guardar el origen y los enlaces del producto, y conocer si los archivos están disponibles localmente o en la nube.

El usuario debe poder seleccionar una base —por ejemplo, Miltina o Shinano—, elegir una categoría y ver únicamente los assets correspondientes. Un mismo asset puede estar asociado a varias bases sin duplicar su registro ni el archivo físico.

Ejemplo esencial:

- Un par de zapatos es compatible con Miltina y Shinano.
- Se crea un solo registro del producto y una sola referencia al archivo.
- En la sección Miltina aparece ese producto.
- En la sección Shinano aparece el mismo producto.
- La aplicación no crea dos copias por el hecho de estar asociado a dos bases.

La aplicación debe funcionar localmente aunque no haya conexión a Internet. La nube se incorpora en fases posteriores y no debe ser un requisito para abrir la biblioteca local.

---

## 3. Stack y herramientas

### Obligatorio

- Electron: aplicación de escritorio.
- React: interfaz.
- TypeScript: lenguaje principal, con `strict` activado.
- electron-vite: desarrollo y compilación de los procesos main, preload y renderer.
- Vite: integrado mediante electron-vite.
- CSS moderno o Tailwind CSS: estilos. La fidelidad visual importa más que usar una librería concreta.
- lucide-react: iconos consistentes.
- SQLite: catálogo local persistente.
- electron-builder: empaquetado de instalador y versión portátil.

### Herramientas recomendadas

- Vitest para pruebas unitarias.
- React Testing Library para componentes.
- Playwright para pruebas de flujos de interfaz cuando corresponda.
- ESLint y Prettier para calidad y formato.
- Un registro local de errores con fecha, nivel y contexto, sin guardar secretos.

Usa versiones estables y compatibles entre sí en el momento de instalación. No fijes versiones antiguas copiadas de tutoriales. Revisa la documentación oficial antes de instalar o actualizar dependencias.

### Comando de creación recomendado, si la carpeta aún no tiene proyecto

```powershell
npm create @quick-start/electron@latest vrchat-asset-library -- --template react-ts
cd vrchat-asset-library
npm install
npm run dev
```

Si ya existe una carpeta o un repositorio, inspecciónalo primero. No crees un proyecto anidado por accidente.

---

## 4. Diseño visual aprobado

La interfaz debe seguir la primera imagen violeta aprobada por el usuario, no la variante con estética militar.

### Apariencia

- Tema oscuro, elegante y moderno.
- Fondo azul-negro o morado muy oscuro.
- Acentos violeta y púrpura luminosos.
- Bordes finos morados, paneles redondeados y sombras sutiles.
- Tipografía legible y moderna.
- Tarjetas visuales grandes con imágenes de assets.
- Iconos lineales coherentes.
- Animaciones breves y discretas para hover, selección y apertura de paneles.
- No usar logotipos de empresas ni identidad de Atlas.

### Distribución de la ventana principal

**A. Barra lateral izquierda**

- Identidad tipográfica: VRChat Asset Library.
- Inicio.
- Mis modelos.
- Bases disponibles, inicialmente Miltina y Shinano.
- Otras bases.
- Separador.
- Categorías: Ropa, Zapatos, Accesorios, Cabello, Texturas y Otros.
- Favoritos.
- Descargas.
- Configuración.
- Panel inferior de almacenamiento con unidad configurada, estado y capacidad si los datos reales están disponibles.

**B. Barra superior**

- Buscador global: buscar por nombre, creador o categoría.
- Acceso visual a sincronización de nube.
- Acceso a configuración.
- Controles de ventana integrados con el diseño.

**C. Zona central**

- Filtros: todas las bases, categoría, creador, gratuito/de pago y orden.
- Tarjetas de assets con miniatura, nombre, creador, etiquetas pequeñas de bases compatibles y estado.
- Un asset compatible con varias bases debe mostrar todas sus bases, por ejemplo `M + S`.
- Paginación o carga progresiva si el catálogo crece.
- Los contadores de categorías deben salir del catálogo; no deben estar escritos como números ficticios permanentes.

**D. Panel de detalle derecho**

Al seleccionar una tarjeta, mostrar:

- Imagen de vista previa.
- Nombre del asset.
- Creador.
- Categoría.
- Bases compatibles.
- Formatos disponibles.
- Precio o tipo de licencia si el usuario lo registra.
- Página original del producto.
- Botón de descarga o acción para abrir la página original, según el tipo de enlace.
- Estado del archivo local.
- Ruta local cuando exista.
- Estado de nube principal y respaldo cuando estén configurados.

**E. Barra inferior de estado**

- Estado general de la biblioteca.
- Estado de la última sincronización, o texto `Sin configurar` / `No sincronizado` cuando corresponda.
- No mostrar estados verdes de éxito para servicios que todavía no estén conectados.

### Tamaño y comportamiento

- Diseñar primero para escritorio Windows, con una ventana inicial aproximada de 1440 × 900.
- Establecer un tamaño mínimo razonable para conservar la estructura.
- Los paneles deben adaptarse al redimensionar la ventana.
- Evitar que el panel de detalles o la navegación se corten a resoluciones menores.
- La búsqueda y los filtros deben funcionar de verdad en el estado de demostración.

---

## 5. Navegación y comportamiento

Las siguientes interacciones deben funcionar en TEST 01 con datos de demostración:

1. Pulsar Inicio muestra el catálogo general.
2. Pulsar Miltina filtra a assets compatibles con Miltina.
3. Pulsar Shinano filtra a assets compatibles con Shinano.
4. Pulsar una categoría filtra el catálogo.
5. Seleccionar un asset actualiza el panel de detalle.
6. Buscar por nombre o creador filtra los resultados.
7. Los filtros pueden combinarse sin romperse.
8. El botón de favorito alterna el estado del asset.
9. Favoritos muestra únicamente los assets marcados.
10. Descargas muestra el historial de demostración, claramente marcado como simulado.
11. Configuración abre una pantalla o panel navegable.
12. El botón de página original puede abrir una URL de demostración claramente no operativa o estar deshabilitado; nunca inventar enlaces reales.
13. Los controles de nube y almacenamiento muestran estados de demostración, no conexión real.

Usa datos de demostración suficientes para que la interfaz parezca una biblioteca real, pero marca esos registros como ejemplos. No uses datos falsos para afirmar que el usuario compró o posee productos.

---

## 6. Reglas fundamentales del catálogo

### Compatibilidad muchos-a-muchos

Una prenda o asset puede ser compatible con una, dos o muchas bases. La compatibilidad se gestiona mediante relaciones independientes, no copiando el producto dentro de cada avatar.

### Un asset puede tener varios archivos

Un producto puede incluir varias variantes: `.unitypackage`, `.fbx`, `.zip`, texturas u otros formatos. Cada archivo debe registrarse por separado dentro del mismo producto.

### Evitar duplicados físicos

Calcular SHA-256 de cada archivo que se importe o descargue. Si dos registros apuntan a contenido idéntico, reutilizar el mismo objeto físico y asociarlo con ambos assets cuando corresponda. No asumir que dos archivos con el mismo nombre son idénticos: comparar hashes.

### Información por asset

Campos mínimos:

- ID estable.
- Nombre.
- Descripción opcional.
- Creador.
- Categoría.
- Bases compatibles.
- Imagen o miniatura.
- Página original del producto.
- Enlace directo de descarga, si existe y está permitido.
- Precio o tipo gratuito/de pago/desconocido.
- Notas.
- Fecha de creación y última modificación.
- Estado de disponibilidad.

### No confundir enlaces

La página de un producto no siempre es un enlace directo al archivo. Si solo existe una página de tienda, el botón debe abrir esa página para que el usuario pueda comprar o descargar manualmente. La aplicación no debe prometer una descarga automática cuando solo tiene una URL de página web.

---

## 7. Modelo de datos previsto

Diseñar SQLite con migraciones versionadas. La IA puede proponer ajustes, pero debe conservar la separación entre producto, compatibilidad y archivo físico.

Tablas sugeridas:

- `avatar_bases`: bases como Miltina y Shinano.
- `categories`: Ropa, Zapatos, Accesorios, Cabello, Texturas, Otros.
- `creators`: información del creador.
- `assets`: producto o recurso del catálogo.
- `asset_bases`: tabla intermedia muchos-a-muchos entre assets y bases.
- `stored_files`: archivo físico único, con hash, tamaño, formato, ubicación y estado.
- `asset_files`: relación entre un asset y uno o varios archivos/variantes.
- `asset_images`: miniaturas y vistas previas.
- `downloads`: historial y estado de descargas.
- `favorites`: favoritos del usuario.
- `storage_locations`: ubicaciones y unidades registradas.
- `sync_jobs`: operaciones de sincronización futuras.
- `schema_migrations`: control de cambios de esquema.

Aplicar claves foráneas, índices para búsquedas frecuentes y restricciones únicas donde tengan sentido. Las migraciones deben conservar los datos existentes. No borrar ni recrear la base de datos al iniciar la aplicación.

---

## 8. Almacenamiento local y discos externos

### Ubicación de la base de datos

Por defecto, guardar la base de datos y la configuración en el directorio de datos de usuario de Electron. No colocar la única copia del catálogo dentro de un disco externo que el usuario pueda desconectar.

### Biblioteca de archivos

- Ubicación predeterminada sugerida: `Documentos/VRChatAssets`.
- El usuario podrá elegir un disco externo o cualquier carpeta con permisos.
- Guardar rutas relativas dentro de cada ubicación cuando sea posible.
- Registrar un identificador estable de volumen/unidad además de su punto de montaje o letra.
- No depender solo de `D:` porque Windows puede reasignar letras.
- Crear una abstracción `DriveProvider` / `StorageProvider` para que la detección de unidades esté separada del resto de la aplicación.

### Estados locales

Distinguir claramente:

- `Disponible localmente`: el archivo existe y se puede leer.
- `En la nube`: no existe localmente, pero hay una copia confirmada en nube.
- `Disco desconectado`: se sabe qué unidad debería contener el archivo, pero no está conectada.
- `No descargado`: no existe una copia local ni una copia de nube registrada.
- `Verificando`: se está comprobando el archivo.
- `Error`: hubo un problema y debe mostrarse una explicación.

No marcar un archivo como perdido solo porque el disco esté desconectado.

### Operaciones

- Elegir carpeta principal.
- Cambiar destino de descargas.
- Escanear o verificar la ubicación.
- Detectar cambios de letra de unidad.
- Mostrar espacio total y libre si se puede consultar de forma fiable.
- Permitir quitar una ubicación sin borrar los registros del catálogo.
- Nunca borrar archivos del usuario sin confirmación explícita.

---

## 9. Descargas e importación

Fase posterior a TEST 01.

- El usuario podrá importar archivos que ya tenga mediante un selector de archivos.
- Permitir descargar desde enlaces directos autorizados.
- Mostrar progreso, velocidad, tamaño y destino.
- Permitir cancelar y reintentar.
- Reanudar mediante HTTP Range solo si el servidor lo admite.
- Descargar primero a un archivo temporal y moverlo al destino definitivo al finalizar.
- Verificar SHA-256 después de descargar.
- Detectar archivos duplicados por contenido.
- Evitar sobrescribir archivos existentes sin confirmación.
- Registrar errores legibles y permitir abrir la carpeta de destino.
- Si solo se dispone de una página de producto, abrirla en el navegador para que el usuario obtenga el archivo por el procedimiento autorizado; después podrá importarlo.

No automatizar inicios de sesión en tiendas, no eludir pagos, no evitar protecciones de descarga y no extraer archivos de cuentas o páginas sin autorización.

---

## 10. Arquitectura de nube prevista

Se utilizarán dos proveedores con funciones diferentes:

### Cloudflare R2 — nube principal

- Almacenamiento principal de archivos de la biblioteca que el usuario tenga derecho a respaldar.
- Objetos privados, no públicos por defecto.
- Claves de objetos basadas en contenido/hash para reducir duplicados.
- Descargas y subidas autorizadas mediante enlaces temporales generados por un backend.

### Backblaze B2 — respaldo secundario

- Segunda copia independiente de los archivos respaldados en R2.
- Verificación de integridad después de copiar.
- Versionado o retención de versiones para recuperación, según configuración elegida.
- Copias de seguridad también del catálogo y manifiestos necesarios para reconstruir la biblioteca.

### Reglas de seguridad

- Nunca incluir claves maestras de R2 o B2 dentro del ejecutable.
- Nunca guardar secretos en React ni exponerlos mediante `preload`.
- Implementar un backend/API autenticado para emitir permisos o URLs temporales.
- Mantener buckets privados.
- No generar enlaces públicos permanentes para assets privados.
- Diseñar interfaz `CloudStorageProvider` con adaptadores separados para R2 y B2.
- Implementar colas, reintentos, límites de concurrencia y registro de operaciones.
- Comparar hashes para verificar copias.
- Resolver conflictos de metadatos sin sobrescribir silenciosamente versiones más nuevas.
- Mantener modo local/offline cuando los servicios no estén disponibles.

La sincronización de catálogo y la copia de archivos son operaciones distintas. Deben tener estados y registros separados. La implementación concreta de autenticación y backend se definirá antes de conectar cuentas reales; no inventar credenciales ni simular una nube conectada.

**Importante sobre licencias:** subir a una nube privada únicamente archivos que el usuario posea y cuya licencia permita esa copia de seguridad. No convertir la biblioteca en un repositorio público ni redistribuir assets de creadores.

---

## 11. Seguridad de Electron

Aplicar las recomendaciones oficiales de Electron:

- `contextIsolation: true`.
- `nodeIntegration: false`.
- `sandbox: true` para el renderer cuando sea compatible con la configuración.
- Exponer mediante `contextBridge` solo funciones concretas y tipadas.
- No exponer `ipcRenderer` completo ni APIs genéricas de ejecución.
- Validar argumentos y validar el emisor de mensajes IPC en el proceso principal.
- Mantener acceso al sistema de archivos exclusivamente en main/preload mediante funciones controladas.
- Definir Content Security Policy restrictiva.
- Restringir navegación y ventanas externas.
- Validar las URL antes de abrirlas externamente.
- No ejecutar contenido remoto dentro de la ventana principal.
- No desactivar `webSecurity` ni el aislamiento para resolver errores de forma rápida.

La interfaz React nunca debe acceder directamente a Node.js o al sistema de archivos.

---

## 12. Distribución

Preparar dos formatos de Windows:

1. **Instalador `.exe`** para instalación normal y futuras actualizaciones.
2. **Versión portátil** para ejecutar sin instalación.

La versión portátil debe conservar los datos de usuario de forma predecible y permitir elegir la ubicación de la biblioteca. Probar qué ocurre al mover la carpeta y al conectar/desconectar el disco externo.

No implementar actualizaciones automáticas hasta que el empaquetado básico sea estable. Después, agregar un sistema de actualización con verificación de versión, progreso, errores y recuperación. La versión portátil puede requerir un mecanismo de actualización distinto del instalador.

---

## 13. Organización recomendada del código

Mantener una separación similar a esta; adaptar nombres al template real sin forzar una estructura vacía:

```text
vrchat-asset-library/
├── build/
├── docs/
├── resources/
├── src/
│   ├── main/
│   │   ├── windows/
│   │   ├── ipc/
│   │   ├── database/
│   │   ├── storage/
│   │   ├── drives/
│   │   ├── downloads/
│   │   ├── cloud/
│   │   └── logging/
│   ├── preload/
│   │   ├── index.ts
│   │   └── index.d.ts
│   └── renderer/
│       └── src/
│           ├── app/
│           ├── components/
│           ├── pages/
│           ├── features/
│           ├── hooks/
│           ├── services/
│           ├── styles/
│           ├── types/
│           └── data/
├── tests/
├── electron.vite.config.ts
├── electron-builder.yml
├── package.json
├── tsconfig.json
├── .env.example
├── .gitignore
└── README.md
```

No crear carpetas vacías solo para aparentar arquitectura. Añadir módulos cuando se implementen.

---

## 14. Fases de desarrollo y criterios de aceptación

### TEST 01 — Interfaz ejecutable

**Incluye:** ventana Electron, diseño violeta aprobado, navegación, catálogo con datos ficticios, filtros, búsqueda, selección de asset, favoritos, panel de detalles y pantallas base de descargas/configuración.

**No incluye todavía:** SQLite definitivo, escaneo real de discos, descargas reales, inicio de sesión, R2 ni B2.

Criterios de aceptación:

- `npm run dev` abre una ventana Electron sin errores bloqueantes.
- La interfaz se parece a la maqueta violeta aprobada.
- Las interacciones descritas en la sección 5 funcionan.
- No hay enlaces inventados ni estados de nube falsamente conectados.
- `npm run build` termina correctamente.
- `npm run typecheck` o el script equivalente termina correctamente.
- La consola no contiene errores de React ni errores evitables.
- Se entrega una captura de la aplicación funcionando.

### TEST 02 — Catálogo local

- SQLite y migraciones.
- Crear, editar y eliminar registros con confirmación.
- Agregar varias bases compatibles al mismo asset.
- Agregar uno o varios archivos a un asset.
- Importar miniaturas.
- Buscar y filtrar desde datos persistentes.
- Recuperar el catálogo después de cerrar y abrir.

### TEST 03 — Almacenamiento y unidades

- Elegir carpeta principal y destino de descargas.
- Detectar unidad conectada/desconectada.
- Reconocer la unidad por identificador estable.
- Verificar existencia, tamaño y hash.
- Mostrar correctamente los estados de disponibilidad.
- No perder registros cuando la unidad se desconecta.

### TEST 04 — Descargas

- Importación local.
- Descarga directa autorizada.
- Progreso, cancelación, reintento y reanudación compatible.
- Hash y deduplicación.
- Registro de historial y errores.

### TEST 05 — Nube doble

- Backend seguro y autenticación.
- R2 como almacenamiento principal.
- B2 como respaldo.
- Subidas/descargas temporales autorizadas.
- Verificación de integridad y restauración.
- Sincronización del catálogo y tratamiento de conflictos.
- Modo offline.

### TEST 06 — Distribución y mantenimiento

- Instalador y versión portátil.
- Pruebas de instalación, actualización y desinstalación.
- Persistencia de datos.
- Registros de errores exportables.
- Documentación de recuperación y copias de seguridad.

---

## 15. Reglas de trabajo para la IA desarrolladora

1. Trabaja una fase a la vez y no adelantes sistemas de nube en TEST 01.
2. Antes de editar, revisa archivos, scripts y dependencias existentes.
3. No elimines código funcional ni cambies tecnologías sin explicar la razón.
4. No sustituyas código con pseudocódigo ni dejes botones decorativos que aparenten funcionar.
5. Si una función todavía no está implementada, márcala como pendiente y evita mostrar éxito falso.
6. Mantén TypeScript estricto; evita `any` salvo justificación documentada.
7. Divide componentes grandes y servicios de acceso a datos.
8. Mantén secretos fuera del repositorio; incluir solo `.env.example` con nombres de variables vacíos.
9. Añade manejo de errores y mensajes comprensibles.
10. Después de cada cambio relevante ejecuta las pruebas disponibles y corrige errores antes de continuar.
11. No actualices muchas dependencias a la vez sin necesidad.
12. Documenta comandos para ejecutar, probar y empaquetar.
13. Al terminar cada TEST, informa: archivos creados/modificados, funciones completadas, pruebas ejecutadas, errores pendientes y comando exacto para iniciar.
14. No declares una fase terminada si sus criterios de aceptación no se cumplen.
15. No inventes resultados de pruebas ni afirmes que ejecutaste comandos que no ejecutaste.

---

## 16. Primera tarea que debe ejecutar la IA

Comienza con **TEST 01 únicamente**.

1. Inspecciona la carpeta y el entorno.
2. Si no existe un proyecto, crea Electron + React + TypeScript con electron-vite usando el template `react-ts`.
3. Confirma que la ventana Electron abre antes de diseñar la interfaz.
4. Reproduce la primera maqueta violeta aprobada: barra lateral, modelos Miltina/Shinano, categorías, buscador, tarjetas, panel derecho de detalles y estados de almacenamiento/nube.
5. Implementa los filtros, búsqueda, selección y favoritos con datos de demostración.
6. Mantén los estados de almacenamiento y nube como demostración/no configurados.
7. Ejecuta typecheck, pruebas y build.
8. Entrega una captura del programa funcionando y un resumen técnico.

**No comiences TEST 02 hasta que TEST 01 esté ejecutable y revisado.**

---

## 17. Referencias oficiales

- Electron — Seguridad: https://www.electronjs.org/docs/latest/tutorial/security
- Electron — Context isolation: https://www.electronjs.org/docs/latest/tutorial/context-isolation
- electron-vite — Guía de inicio: https://electron-vite.org/guide/
- electron-builder — Documentación: https://www.electron.build/
- electron-builder — Windows targets: https://www.electron.build/docs/win/
- Cloudflare R2: https://developers.cloudflare.com/r2/
- Backblaze B2: https://www.backblaze.com/cloud-storage



---

## 17. Estado real de la implementación entregada (17 de diciembre de 2026)

Esta carpeta ya contiene una primera implementación integrada, no solo una maqueta. Antes de empezar a reescribir módulos, inspecciona el código existente y conserva las funciones que ya están implementadas.

### Ya implementado en el código fuente

- Electron + React + TypeScript con configuración de `electron-vite`.
- Interfaz de escritorio violeta, navegación lateral, catálogo, tarjetas, selección de producto, detalles y barra de estado.
- Bases Miltina y Shinano de demostración; posibilidad de crear otras bases.
- Compatibilidad muchos-a-muchos mediante `asset_bases`.
- Categorías, búsqueda, filtro por creador y precio, orden, favoritos y assets compartidos.
- Alta, edición y eliminación de fichas propias. Las fichas de demostración no se pueden borrar ni editar.
- Enlaces originales y enlaces directos HTTPS separados.
- Importación manual y miniaturas personalizadas PNG/JPG/WEBP, optimizadas y guardadas como BLOB dentro de SQLite.
- SQLite local persistente. El directorio de la base de datos está separado del almacén de archivos.
- Almacenamiento por SHA-256 y relación `asset_files`, evitando duplicar físicamente un mismo contenido.
- Detección de volúmenes Windows mediante PowerShell, identificación de volumen y remapeo cuando cambia la letra de unidad. El estado se comprueba periódicamente.
- Descargas HTTPS con progreso, cancelación, control de redirecciones y registro de actividad.
- Servicio de nube separado. La aplicación de escritorio nunca incluye las credenciales maestras de R2/B2.
- Cloudflare R2 como almacenamiento primario y Backblaze B2 como réplica secundaria, con URL firmadas, comprobación de tamaño/metadatos SHA-256 y fallback de descarga desde B2.
- Respaldo y restauración de una instantánea SQLite del catálogo; antes de restaurar se conserva una copia local y se valida `PRAGMA integrity_check`.
- Respaldo por lotes de los archivos y recuperación de archivos ausentes.
- Token del API almacenado mediante `safeStorage` de Electron.
- Instalador NSIS, objetivo Portable x64 y scripts `.bat` para instalar, iniciar y empaquetar en Windows.
- CI de GitHub Actions para typecheck, pruebas y compilación en Windows.

### Limitaciones conocidas de esta versión

- Los diez assets que aparecen inicialmente son datos ficticios de demostración. No son productos reales, no tienen enlaces reales y no contienen archivos descargables.
- La biblioteca no rastrea ni extrae productos automáticamente desde BOOTH, Gumroad, Jinxxy u otras tiendas. La información se registra manualmente; la descarga automática solo funciona con enlaces HTTPS directos al archivo.
- La instantánea del catálogo usa una clave fija `latest.sqlite`: esta versión conserva la copia más reciente, no un historial seleccionable de versiones anteriores.
- La copia del catálogo es manual; no existe sincronización colaborativa en tiempo real ni resolución automática de cambios concurrentes entre equipos.
- Los binarios se respaldan como objetos separados del catálogo. Restaurar la base SQLite no descarga por sí solo todos los archivos; para eso existe la acción de recuperación de archivos.
- El servicio de nube incluido utiliza un token de API compartido para una instalación personal. No implementa registro de usuarios, equipos, permisos multiusuario ni panel administrativo.
- Los binarios de más de 4.5 GiB necesitan multipart upload, todavía no implementado.
- La aplicación está preparada para Windows 10/11 x64. La detección de unidades en otras plataformas es básica.
- El token guardado con `safeStorage` está cifrado para el usuario/sistema donde se creó. Al mover la versión Portable a otro PC puede ser necesario introducir el token de nuevo.

### Validación realmente ejecutada durante la generación

- Escaneo de sintaxis TypeScript/TSX mediante `transpileModule`: 13 archivos analizados, cero errores de sintaxis.
- Comprobación de imports relativos: cero rutas faltantes.
- Pruebas independientes de la lógica de catálogo: 7 de 7 comprobaciones aprobadas (filtros Miltina/Shinano, compatibilidad compartida sin duplicar, búsqueda/favoritos, URL y nombre de archivo).
- Validación de esquema SQLite en memoria: tablas, relaciones de compatibilidad y referencia a un único archivo físico.
- **No se pudo ejecutar `npm install`, el typecheck semántico completo, Vitest, Electron ni el empaquetado `.exe` en el entorno de generación porque el registro de npm no resolvió por DNS (`EAI_AGAIN`).** No afirmar que se produjo un instalador ni que la aplicación se ejecutó correctamente. En Windows, ejecutar `INSTALL_AND_START.bat` y `BUILD_WINDOWS.bat` con Node.js 22.16 o superior y acceso al registro npm.

### Regla para la IA revisora

Actúa como revisor técnico, no como generador de una segunda aplicación. Primero revisa esta carpeta, `README.md`, los scripts y el código real. Ejecuta la instalación y pruebas en Windows si tienes un entorno disponible. Corrige errores reproducibles de TypeScript, dependencias, runtime, almacenamiento, IPC o nube. No reemplaces la arquitectura ni cambies la identidad visual violeta sin justificación técnica. No inventes que las credenciales o proveedores cloud están conectados: el usuario debe configurarlos.
