# Changelog

## 5.4.0

### Added
- `Abgadhoz`, an Arabic-first hand and font in the spirit of old Kufic. It has its own Arabic letters, English letters and digits, and writes itself in like every other hand: `write("#a", "أبجد هوز", { hand: "Abgadhoz" })`. `applyFont(target, "Abgadhoz")` loads the font.
- `Hand.nib: [long, short, degrees]` writes with a flat pen instead of a round one.
- `Hand.letters: "Abgadhoz"` uses that hand's letters in a hand of your own.

## 5.3.1

### Added
- The seven fonts that `applyFont` loads now have Arabic: joined letters, lam-alef, vowel marks, and Arabic and Persian digits. Each file is about 100 to 130 KB larger.

### Fixed
- Arabic letters that were hard to read, most of all with a thick pen:
  - Hamza (أ إ ؤ ئ لأ لإ) is larger and no longer touches its letter.
  - Madda (آ لآ) no longer touches the alef.
  - The dots of a final ي sit under the letter, not on it.
  - Initial هـ has its closed shape.
- A vowel mark on a letter with hamza or madda goes beyond that sign.

## 5.3.0

### Added
- Paths in `icon()`, `sketch()` and diagram `CustomShape.path` accept every SVG path command: `M L H V C S Q T A Z`, absolute or relative. Before, only absolute `M L C Z` worked.
- `renderIcon` and `drawIcon` take `viewBox: [x, y, width, height]` for a canvas of any size. `size` is the longest side in px and defaults to the longest viewBox side (24 without a viewBox).
- `renderIcon` and `drawIcon` take `fill: string | true`: an opaque fill under each closed shape, so it hides what is behind. `true` uses `var(--hw-paper, #fff)`.
- `strokePath(options)` returns one drawn `<path>` as a string.
- `shade(path, box, style, options?)` returns pen shading clipped to a path, in `"hatch"`, `"cross"` or `"solid"`.
- Types `StrokeOptions` and `ShadeOptions`.

### Changed
- Lowercase `m l c z` in your own paths are now relative, as in SVG. They were read as absolute before.

## 5.2.2

### Fixed
- Mermaid flowcharts accept dotted links with no arrow head: `-.-` and `-. text .-`.

## 5.2.1

### Fixed
- Mermaid flowcharts accept labels written inside the link: `-. text .->` and `-- text -->`.

## 5.2.0

### Changed
- Four fonts and their hands have new names, because the old ones were taken or close to other fonts: `Inkling` is now `Penlet`, `Quillow` is `Wispnib`, `Scribbloo` is `Muddlenib`, `Plumpkin` is `Puddlo`. The old names still work in `hand` and `applyFont`.

## 5.1.0

### Changed
- Hands are named like the fonts: `Inkling`, `Quillow`, `Scribbloo`, `Tiltwind`, `Lankytop`, `Plumpkin`, `Thudmark`, next to `natural` and `clean`. The old names (`neat`, `loose`, `slanted`, `tall`, `round`, `bold`) still work.
- `Quillow` and `Plumpkin` draw like their fonts; `round` now draws as `Plumpkin`.

## 5.0.0

### Changed (breaking)
- `applyFont` and `GlyphedBody` use our own fonts, shipped in the package: `Inkling` (default), `Quillow`, `Scribbloo`, `Tiltwind`, `Lankytop`, `Plumpkin`, `Thudmark`. The Google Fonts names `Patrick Hand`, `Kalam` and `Caveat` are gone, and nothing is loaded from Google.
- `themes[name].font` suggests one of the new fonts.
- Redrawn `&` and `@`.

## 4.1.1

### Changed
- The movements are learned from more writers (10 for Latin letters).
- Gaps between words in the natural hand stay shorter.

## 4.1.0

### Changed
- The natural hand is more human: uneven gaps between letters and words, letters that sit a little high or low, and more movement in the line. Set `uneven: 0` in your own hand for the old even spacing.

## 4.0.0

Includes everything listed under 3.1.0, which was never published.

### Breaking
- Text is written by a new engine: each letter has one drawing, bent anew each time by movements learned from real handwriting. The per-letter tilt and size jitter and the three drawings per letter are gone, so all text looks different.
- Latin letters and digits are redrawn with rounded shapes.

### Added
- `hand` option and `hands`: natural, clean, neat, loose, slanted, tall, round, bold, random, or your own.
- `seed` option to repeat the same lettering and drawing.
- Free-form layout, sequence, entity-relationship and class diagrams, and diagrams from Mermaid text.
- Per-item styling for diagrams and sequence diagrams, and labels set into arrows.
- Handwriting fonts for body text: `applyFont()`, `bodyFonts` and `<GlyphedBody>`.

### Fixed
- Very large shapes can no longer produce an unbounded number of hatch lines.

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
