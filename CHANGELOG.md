# Changelog

## Unreleased

### Changed
- Text is written by a new engine: each letter has one drawing, bent anew each time by movements learned from real handwriting. The per-letter tilt and size jitter and the three drawings per letter are gone.

### Added
- `hand` option and `hands`: natural, clean, neat, loose, slanted, tall, round, bold, random, or your own.

## 3.1.0

### Added
- `applyTheme()` and `themes`: chalkboard, notebook and blueprint.
- `fitGrain()`, to size pencil and chalk grain for drawings you insert yourself.

### Fixed
- Pencil and chalk grain no longer turns to blotches on large drawings.

## 3.0.0

### Breaking
- License changed from ISC to PolyForm Shield 1.0.0. Versions up to 2.0.1 stay ISC.
- Charts are no longer shaded by default. Pass `fill: "hatch"` for the old look.

### Added
- Hand-drawn 3D solids and 3D bar charts, with lighting, shadows, and round or squircle corners.
- Diagrams with boxes and arrows.
- Area, scatter, grouped bar and stacked bar charts.
- Wavy, arrow, check and scribble annotations.
- Pen styles and animation controls (speed, pause, resume, replay, `onFinish`).
- React components (`glyphed.js/react`) and SVG/GIF export.
- Arabic with joined letters, Cyrillic, Greek, accented Latin, and many more symbols.
- 99 new icons.

### Fixed
- Characters such as `%`, `$`, `/` and `#` no longer disappear.
- Reduced-motion setting is respected.
- Untrusted colors and path data can no longer inject CSS or markup.
