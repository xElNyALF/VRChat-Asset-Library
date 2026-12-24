# Update 28 — Temas, fondos personalizados y requisitos visibles

Versión: `0.1.17`
Base: Update 27 (`0.1.16`)

## Cambios

### Fichas de assets y bases
- Los requisitos aparecen ahora en el panel de resumen, junto a formato y compatibilidad.
- Se muestran agrupados por categoría y con etiquetas de estado: obligatorio, recomendado, probado, tecnología o confirmar.
- Los requisitos vinculados a un asset de la biblioteca permiten abrir su ficha.
- Cuando no hay requisitos registrados, se muestra un estado vacío explícito en vez de ocultar la sección.
- Se retiró la repetición del bloque de requisitos de la zona inferior de la descripción.

### Temas
Se incorporó el selector de cinco temas al principio de Configuración:
1. Liquid Glass.
2. Midnight.
3. Aurora.
4. Sakura.
5. Pearl.

Liquid Glass es el tema predeterminado para instalaciones nuevas. Los temas aplican una paleta y superficies coherentes y conservan las preferencias de densidad, esquinas, acento y animaciones.

### Fondos personalizados
- Se puede seleccionar una imagen JPG, PNG o WEBP desde el ordenador.
- La imagen se procesa y se guarda dentro de `userData/theme-backgrounds`, no se conserva una ruta arbitraria del archivo original.
- Se muestra detrás de la interfaz con controles de desenfoque (0–30 px) y oscurecimiento (0–80 %).
- El usuario puede cambiar o quitar el fondo.
- El fondo y las preferencias de tema se conservan localmente en este equipo.
- Se usa un protocolo privado `theme-background://` con validación de nombre y una carpeta acotada para servir la imagen.

## Conservación
No se modificaron tablas de SQLite, descargas, extracción ZIP, Google Drive, BOOTH, Gemini, favoritos ni navegación de descargas.
