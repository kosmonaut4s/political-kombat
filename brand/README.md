# Marke

Logo und App-Symbol liegen als Base64-Text hier, weil der GitHub-Connector keine Binärdateien pushen kann. Der Build (`vite.config.ts`, Plugin `emit-brand`) erzeugt daraus die echten PNGs in `dist/assets/ui/logo.<hash>.png` und `dist/icons/*.png` (überschreibt die alten Symbole in `public/icons/`).

- `logo.png.b64` — transparent ausgeschnittenes Logo (goldene Faust, rote Sprechblase), KI-generiert 27.12.2026
- `icon-*.png.b64`, `maskable-512.png.b64`, `apple-touch-icon.png.b64`, `favicon-32.png.b64` — PK-Symbol mit Blitz, KI-generiert 27.12.2026
