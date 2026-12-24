# VRChat Asset Library — Requirement Detection Update 01

## Objetivo

Añadir a cada ficha importada desde BOOTH una sección que identifique dependencias mencionadas en la descripción del producto y compare esas dependencias con los recursos registrados en la biblioteca Atlas.

Esta función no convierte el programa en un instalador de Unity ni inspecciona un proyecto Unity externo. El resultado indica qué recursos se han registrado en esta biblioteca y qué archivos relacionados se encuentran disponibles.

## Dependencias detectadas

El detector actual reconoce menciones de:

| Clave | Nombre mostrado | Tipo |
|---|---|---|
| `liltoon` | lilToon | Shader |
| `poiyomi` | Poiyomi Toon Shader | Shader |
| `modular-avatar` | Modular Avatar | Herramienta de avatar |
| `vrcfury` | VRCFury | Herramienta de avatar |
| `ndmf` | Non-Destructive Modular Framework (NDMF) | Framework |
| `vrchat-sdk-avatars` | VRChat SDK - Avatars | SDK |
| `vrcquesttools` | VRCQuestTools | Herramienta de avatar |
| `audiolink` | AudioLink | Plugin |
| `gesture-manager` | Gesture Manager | Herramienta de avatar |
| `vrc-physbones` | VRChat PhysBones | SDK |
| `dynamic-bone` | Dynamic Bone | Plugin |
| `final-ik` | Final IK | Plugin |
| `vrm-converter-vrc` | VRM Converter for VRChat | Plugin |
| `unity-editor` | Unity Editor | Unity |

La detección utiliza patrones de texto en la descripción recuperada. También conserva el fragmento de texto que provocó cada coincidencia para que el administrador pueda verificarla.

## Obligatorio, opcional y por confirmar

- **Obligatorio:** el texto cercano a la dependencia contiene expresiones como `required`, `requires`, `must be installed`, `needed`, `dependency`, `depends on` o expresiones japonesas equivalentes.
- **Opcional / recomendado:** el texto contiene `optional`, `recommended`, `not required` u otras expresiones equivalentes. En el modelo actual ambos casos se muestran agrupados como “Opcional / recomendado”.
- **Mención detectada; confirmar:** la dependencia aparece, pero el texto no aclara si es obligatoria u opcional.

La detección es heurística. El administrador debe revisar el fragmento de evidencia antes de guardar. Se pueden corregir, eliminar o añadir requisitos manualmente en el importador.

## Versiones

El importador intenta detectar versiones próximas a la mención de la dependencia. También reconoce versiones de Unity, por ejemplo `2022.3.22f1`.

La versión es una sugerencia extraída del texto; no representa una comprobación de compatibilidad ejecutada en Unity.

## Comparación con la biblioteca Atlas

Al guardar la ficha, las dependencias se persisten en SQLite y se comparan con recursos registrados en el catálogo y sus archivos relacionados.

Estados mostrados:

- `available-local`: se encontró un archivo vinculado cuya ruta local existe.
- `in-library`: existe un recurso coincidente en el catálogo, pero no hay un archivo local disponible.
- `missing`: no se encontró una coincidencia en los recursos registrados.
- `external`: se trata de Unity o un SDK que no se encontró en la biblioteca; debe verificarse en el entorno Unity.

La versión Local Only no consulta proveedores externos ni estados de copias remotas.

La coincidencia se basa en nombres de recursos y nombres de archivos asociados. Se utilizan alias conocidos para herramientas y shaders habituales.

## Límites importantes

1. La aplicación no abre ni inspecciona un proyecto Unity.
2. No confirma que lilToon, Poiyomi, Modular Avatar u otros paquetes estén instalados realmente en Unity.
3. Un recurso en estado `available-local` significa que existe un archivo local registrado; no garantiza que su versión sea compatible con el producto.
4. La coincidencia no prueba que un paquete esté instalado o configurado dentro de Unity.
5. Si BOOTH no incluye un requisito en la descripción o usa una expresión no reconocida, el administrador puede añadirlo manualmente.
6. No se descarga automáticamente el archivo principal del producto BOOTH. Los metadatos, portada y galería se importan por separado del archivo Unity/ZIP, que se añade después mediante el flujo de archivos autorizado.

## Cambios técnicos

- Tipos compartidos para requisitos detectados y disponibilidad.
- Parser de descripción BOOTH con catálogo de dependencias y captura de evidencia.
- Migración SQLite v5 para `asset_requirements` y `base_requirements`.
- Persistencia transaccional de requisitos y validación de entradas.
- Comparación con recursos y archivos registrados.
- Sección de requisitos en fichas de assets y bases.
- Editor de requisitos en el modal de importación BOOTH.
- Reimportación de una URL existente para actualizar sus metadatos y requisitos en lugar de generar duplicados.

## Comprobaciones realizadas en este entorno

- Transpilación sintáctica TS/TSX: 16 archivos, 0 errores de sintaxis.
- Pruebas directas del parser mediante fixture HTML: 12/12 aserciones aprobadas.
- SQL de tablas e índices: aprobado en SQLite independiente.
- Inserción de requisitos de asset: aprobada.
- Rollback transaccional: aprobado.
- Borrado en cascada mediante clave foránea: aprobado.

No se pudo ejecutar el typecheck completo, Vitest ni Electron porque la instalación de dependencias no terminó correctamente en este entorno. El directorio `node_modules` parcial fue excluido del ZIP. En Windows, ejecutar `npm install` mediante el lanzador del proyecto y después `npm run verify` para completar estas validaciones.
