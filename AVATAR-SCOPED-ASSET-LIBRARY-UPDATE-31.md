# Update 31 — Biblioteca de assets por avatar

Versión: `0.1.20`

## Qué cambia

- Desde la ficha de una base se puede abrir **Explorar assets** para entrar al catálogo filtrado por esa base.
- El catálogo contextual presenta las categorías existentes con etiquetas más claras: `Ropa` se muestra como **Vestimentas** y `Zapatos` como **Calzado**. Los valores persistidos en SQLite no cambian.
- Los assets vinculados a varias bases se reutilizan como una sola ficha; no se duplican.
- Los elementos que estén enlazados como correspondencias de requisitos obligatorios quedan separados de los complementos normales y ocultos por defecto en la vista del avatar.
- Un control permite incluir esos recursos obligatorios en el catálogo contextual cuando sea necesario.
- Al añadir un asset desde el catálogo de una base, esa base queda preseleccionada en el formulario.

## Datos y compatibilidad

No se añade ninguna tabla ni migración de SQLite. La vista utiliza las relaciones existentes entre assets y bases, además de `matchedAssetId` y los indicadores de obligatoriedad de los requisitos. Las categorías siguen guardándose con sus valores anteriores para no romper bibliotecas existentes.

## Uso

1. Abre **Modelos y Bases**.
2. Entra en la ficha de un avatar.
3. Pulsa **Explorar assets**.
4. Filtra por Vestimentas, Calzado, Accesorios, Cabello, Texturas u Otros.
5. Activa **Incluir requisitos obligatorios** solo cuando quieras ver también los recursos que sirven como dependencias identificadas.
6. Al agregar un recurso desde esta vista, confirma su categoría y compatibilidad; la base actual ya estará seleccionada.

La asociación de compatibilidad es información del catálogo y debe revisarse antes de guardar. El programa no garantiza por sí mismo que un asset funcione en Unity con un avatar concreto.
