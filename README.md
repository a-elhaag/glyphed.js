# glyphed.js

Hand-drawn text, icons, charts, diagrams and 3D shapes that draw themselves.

| Folder | What it is |
|---|---|
| [library/](library/) | The `glyphed.js` npm package. Start with [its README](library/README.md). |
| [skill/](skill/) | A skill that teaches AI assistants to use the library. |
| [model/](model/) | Learns how pens move from handwriting and writes `library/src/learned.ts`. |
| [docs/](docs/) | The website. |

The studio editor is a separate, private project.

```bash
npm install
npm test
```

## Install the skill

Teaches Claude Code to draw with glyphed.js:

```bash
npx skills add a-elhaag/glyphed.js -g
```

It always loads the newest 5.x of the library. To update the skill's own instructions:

```bash
npx skills update -g
```
