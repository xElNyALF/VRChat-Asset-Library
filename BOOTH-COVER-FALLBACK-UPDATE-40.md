# Update 40 — BOOTH Cover Fallback

Version: `0.1.30`

## Why Update 39 still showed unavailable covers

Update 39 still depended on the listing page exposing the image URL inside an `img` or `source` element. BOOTH can place lazy-loaded covers on sibling containers, CSS backgrounds, data attributes, or page state. A product can therefore have a valid title and price but no image URL in the listing parser.

The image transport also rejected all redirects. That is unnecessarily strict for a CDN image endpoint: a legitimate canonical-image redirect could make an otherwise valid BOOTH cover fail.

## Changes

- The listing parser now examines attributes on all HTML elements, not only `img` and `source`.
- Added support for lazy cover attributes such as `data-image-url`, `data-image-src`, `data-cover`, `data-thumbnail`, `data-background`, and `data-bg`.
- Added CSS background URL extraction on `div`, `span`, and other card containers.
- Added a fallback scan for escaped BOOTH CDN URLs in page/script data. The fallback accepts a URL only when its `/i/<item-id>/` path matches the exact product being parsed.
- Added `booth:catalog-cover`, a read-only IPC endpoint. When a visible card has no usable cover or its first image fails, the app fetches that public product page and reads its canonical `og:image` / Product image metadata.
- The product-page fallback is lazy: it runs only for visible cards or an opened product detail, is cached for 15 minutes on success, deduplicated while in flight, and uses the existing public-page request queue.
- Keeps the current all-ages and catalogue-scope checks before accepting a fallback product cover.
- Image requests now follow a maximum of three redirects only when the destination remains HTTPS on `booth.pximg.net` and retains the same product ID.
- Added image MIME sniffing for JPEG, PNG, WebP, AVIF and GIF when the CDN returns an unhelpful content type.
- If the local Electron image proxy still cannot display a valid cover, the UI makes one final direct-image attempt. It does not generate placeholder product images.
- Kept catalog search, sorting, offers, free filter, pagination, local library, imports and all other screens unchanged.

## Network behaviour

- The app does not download the full BOOTH catalogue.
- Product-page cover lookups happen only for visible cards that need a fallback.
- In-flight duplicate cover requests are shared.
- Successful cover URLs are cached for 15 minutes.
- CDN image requests remain limited, cached and restricted to BOOTH's image CDN.
- No BOOTH login cookies or age-verification cookies are sent.

## Known limitation

The preparation environment cannot make outbound DNS/network requests to BOOTH's CDN, and Electron dependencies are not installed here. The real Windows/Electron image request must still be verified on the user's computer. The source now has both listing-markup extraction and public product-page metadata fallback, but no Windows runtime result is claimed.
