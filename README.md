# glyphed.js

Hand-drawn text, icons, charts, diagrams and 3D shapes that draw themselves.

Website: https://glyphed-js.vercel.app. Docs: https://glyphed-js.vercel.app/docs.html.

https://github.com/user-attachments/assets/8fdea748-8754-4a62-8efc-0b1919ef7160

| Folder | What it is |
|---|---|
| [library/](library/) | The `glyphed.js` npm package. Start with [its README](library/README.md). |
| [skill/](skill/) | A skill that teaches AI assistants to use the library. |
| [model/](model/) | Learns how pens move from handwriting and writes `library/src/learned.ts`. |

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
