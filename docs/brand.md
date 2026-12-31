# Relay brand assets

[All guides](README.md) · [Asset directory](../assets/)

The mark combines the **R** in Relay with the tail of a chat bubble. The cutout stays transparent so the symbol works in one color. The preview follows a request through the layers of a router.

| File | Dimensions | Use |
| --- | --- | --- |
| [Logo](../assets/logo.svg) | 272 × 82 | Light surfaces |
| [Dark theme logo](../assets/logo-dark.svg) | 272 × 82 | Dark surfaces |
| [Mark](../assets/mark.svg) | 32 × 32 | Inline SVG that inherits `currentColor` |
| [Favicon](../assets/favicon.svg) | 32 × 32 | Standalone icon with a color scheme media query |
| [Social preview SVG](../assets/social-preview.svg) | 1280 × 640 | Scalable source artwork |
| [Social preview PNG](../assets/social-preview.png) | 1280 × 640 | Ready for a repository social preview or a service that accepts raster images |
| [Device comparison](../assets/devices.png) | 2190 × 1860 | Side-by-side readings from the synthetic lab |
| [README cover](../assets/gallery/routeros-dashboard.png) | 1920 × 1284 | Full dashboard with an English translation of the IPv6 conversation and sample chat history |
| [Dashboard gallery](../assets/gallery/) | Various | English lab screenshots for the [README tour](../README.md#dashboard-gallery) |

## Embed the logo

Use the following from the repository root. Preserve the aspect ratio and use the symbol alone when there is too little space for the name.

```html
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg">
  <img src="assets/logo.svg" width="216" alt="Relay">
</picture>
```

The wordmark and preview use outlines from the bundled [Inter typeface](../apps/web/styles/inter/OFL.txt). The SVGs load no remote fonts or images. If you update the preview, render the complete SVG at its native size and replace the PNG alongside it.

## Social preview

![Relay. Chat with your MikroTik routers. A network trace runs through an exploded view of a router.](../assets/social-preview.png)
