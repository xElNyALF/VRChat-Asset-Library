# UI Repair — Update 71

## Dock layout regression

Fixed a regression where the global search field and native window controls appeared inside the bottom dock. The dock used `backdrop-filter`, which creates a containing block for fixed-position descendants. The search field and window controls are intentionally positioned at the top edge of the app window, so they were being positioned relative to the dock instead.

The dock now uses an opaque surface without backdrop filtering in both dark and light themes. Its search field remains at the upper-left of the app window, window controls remain at the upper-right, and the navigation dock remains centered at the bottom. Navigation and application logic were not changed.

## Validation

- Verified the dock CSS contains no backdrop filter that can capture the fixed search/window-control elements.
- Verified the top search and window-control rules remain fixed to the app viewport.
- ZIP integrity checked after packaging.
- Full Electron build not run in this environment.
