# Update 32 — Selector de avatar integrado en Assets

## Objetivo

Permitir elegir un modelo o base directamente desde la pantalla existente de Assets y filtrar el catálogo por los complementos asociados a ese avatar, sin abrir su ficha individual.

## Cambios

- El selector «Modelo de avatar» aparece en la parte superior de la pantalla Assets.
- La opción predeterminada «Todos los avatares» conserva la biblioteca completa.
- Al elegir un modelo se reutilizan las asociaciones existentes entre assets y bases; no se duplican registros.
- Se conservan las categorías, búsqueda, filtros por creador y ordenamiento.
- El filtro de requisitos obligatorios solo aparece al seleccionar un avatar y permanece desactivado por defecto.
- Al añadir un asset desde una vista filtrada por avatar, el formulario recibe esa base como selección predeterminada.
- La ficha individual solo se abre cuando el usuario selecciona una tarjeta; elegir un avatar en el selector nunca abre su ficha.
- El botón «Explorar assets» de la ficha de una base sigue conduciendo a la misma biblioteca con ese modelo preseleccionado.
- Se mejoró el mensaje vacío para distinguir entre falta de complementos, requisitos separados y filtros sin resultados.

## Persistencia y datos

- No se añadieron tablas ni migraciones.
- No se alteró la estructura SQLite.
- Se reutilizan las relaciones `Asset.bases` y la separación de dependencias existente.

## Versión

- Aplicación: `0.1.21`
- Entrega: Update 32
