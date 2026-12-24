# UI Refinement Update 04

## Cambios
- Menú contextual administrativo más compacto, con acciones diferenciadas y confirmación de eliminación.
- Confirmación de borrado de imágenes desde cada miniatura en la ficha.
- BOOTH permite retirar imágenes individualmente de la selección antes de guardar; el proceso principal acepta solo URLs presentes en la vista previa validada. El importador WEB genérico también incluye miniaturas locales y controles X/+, con selección explícita antes de guardar.
- El formulario manual de assets y bases muestra miniaturas locales reducidas, marca la portada y permite retirar cada imagen antes de guardar. Las selecciones de miniatura idéntica se filtran en el renderer.
- El menú contextual administrativo se ajustó a una presentación más compacta y nativa: abrir, editar y eliminar, con confirmación de borrado.
- Cola de peticiones BOOTH compartida: la misma URL reutiliza una petición en curso y URLs distintas esperan su turno.
- Conteo de imágenes importadas basado en entradas realmente añadidas, no en descargas intentadas.
- Clasificación de requisitos deduplicada por categoría y nombre normalizado.
- Formulario manual conserva el ID de la base si falla el guardado de imágenes, evitando crear duplicados al reintentar.
- Se oculta la categoría de asset cuando Gemini identifica una base; se elimina el campo de versión de la revisión web.
- Modelo Gemini multimodal predeterminado `gemini-4-hydrogen`; Gemini 4 Neon y Carbon quedan disponibles. Ante error explícito de disponibilidad, se intenta `gemini-3.8-flash` y luego `gemini-3.5-flash-lite`. Gemini recibe hasta cuatro imágenes públicas validadas de la página junto con el texto, para mejorar la clasificación asset/base.

## Nota de IA
Google documenta Gemini 4 Hydrogen con entrada de texto e imágenes y muestra el uso de Interactions API con salida JSON estructurada. Gemini 4 Carbon se describe como el modelo de razonamiento más fuerte y Gemini 4 Neon como alternativa rápida. La capacidad de la clave concreta debe confirmarse con una prueba de conexión desde el equipo del usuario.

## Conservación
No se ha ejecutado ninguna migración destructiva ni se han eliminado assets existentes.
