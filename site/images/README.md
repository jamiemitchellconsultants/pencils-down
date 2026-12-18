# Site images

Each diagram has one source: its `.drawio` file. The `.svg` beside it is exported from that file
and is what the site and the README embed. Never edit the SVG by hand.

To change a diagram:

1. Edit the `.drawio` file, in draw.io or as XML (it is stored uncompressed).
2. Re-export the SVG with the same name: in draw.io, **File → Export as → SVG**, with a 24 px
   border, a white background, and the dark-mode appearance turned off, so the colours do not
   invert in dark browsers.
3. Commit both files together.

| Source | Export | Used in |
| --- | --- | --- |
| `knowledge-transfer-comparison.drawio` | `knowledge-transfer-comparison.svg` | `README.md`, `site/index.html`, `site/process.html` |
