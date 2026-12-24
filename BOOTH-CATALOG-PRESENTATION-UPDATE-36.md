# BOOTH Catalog Presentation — Update 36

Version: `0.1.26`

## Changes

- Reworked the BOOTH product listing presentation to more closely follow the marketplace's product-first layout.
- Product covers are the primary visual element; listing cards now use a larger four-column desktop grid, with five columns on very wide displays and responsive layouts at smaller widths.
- Improved public cover-image extraction by prioritizing BOOTH's `data-origin` image metadata and other high-resolution/lazy image fields before a low-resolution `src` placeholder.
- Added BOOTH's dedicated `3D Shoes` and `3D Hair` categories as Calzado and Cabello.
- Kept the VRChat category scope and removed the local-avatar selector/filter from the BOOTH marketplace.
- Kept in-app search, category browsing, offers, free listings, price sorting/filtering, pagination, product details and import handoff.
- Continued to exclude age-restricted listings and categories that are outside the selected VRChat resource scope.

## Data and behavior

The application reads public paginated BOOTH listing pages on demand. Product covers are loaded from BOOTH's public image host. The app does not copy the full BOOTH catalogue into its database and does not add fictional product cards.
