import * as arrows from "./arrows.js";
import * as interfaceIcons from "./interface.js";
import * as media from "./media.js";
import * as nature from "./nature.js";
import * as objects from "./objects.js";
import * as tech from "./tech.js";
import * as things from "./things.js";
import type { Icon } from "./types.js";

export { icon, type Icon } from "./types.js";
export * from "./arrows.js";
export * from "./interface.js";
export * from "./objects.js";
export * from "./media.js";
export * from "./tech.js";
export * from "./nature.js";
export * from "./things.js";

/**
 * Every bundled icon keyed by its kebab-case name (`"arrow-right"`, `"bar-chart"`, …).
 * Importing this pulls in the whole set; import icons by name to keep only what you use.
 */
export const icons: Record<string, Icon> = Object.fromEntries(
  [...Object.values(arrows), ...Object.values(interfaceIcons), ...Object.values(objects),
    ...[media, tech, nature, things].flatMap((set) => Object.values(set))].map((i) => [i.name, i]),
);
