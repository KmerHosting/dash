// Checks for the KmerHosting dashboard design system (docs/DESIGN_SYSTEM.md of KmerHosting/dash).
// Ported from scripts/audit-design.mjs: the stylesheets are imported by src/styles/index.ts in the
// order of the old root layout, and the density switch sits on <html> in index.html.
import { Violations, collect, read } from './audit-lib';

const styles = read('src/styles/index.ts');
const html = read('index.html');
const density = read('src/styles/dash-density.scss');
const v = new Violations();

// The density layer must exist, be loaded after every other stylesheet, and stay switchable.
const imports = [...styles.matchAll(/import '\.\/([\w-]+\.s?css)';/g)].map((match) => match[1]);
if (!imports.includes('dash-density.scss')) v.push('src/styles/index.ts must import ./dash-density.scss.');
else if (imports[imports.length - 1] !== 'dash-density.scss') v.push('dash-density.scss must be the last stylesheet imported in src/styles/index.ts.');

// Every rule in the density layer must depend on the switch, so removing it is a full rollback.
const selectors = density
  .replace(/\/\/.*$/gm, '')
  .replace(/#\{[^}]*\}/g, 'X')
  .split('{')
  .slice(0, -1)
  .map((part) => part.split(/[;}]/).pop()!.trim())
  .filter((selector) => selector && !selector.startsWith('@') && !selector.startsWith('$') && !/^[a-z-]+\s*:/.test(selector));
for (const selector of selectors) {
  if (!selector.includes("data-density='compact'")) v.push(`dash-density.scss selector is not scoped to the density switch: ${selector}`);
}

// An entrance animation that keeps its last frame (`both`, `forwards`) and moves the block with
// `transform` turns this block into the frame of every `position: fixed` pop-up inside it: the
// pop-up is then centred on the block, behind the header and the sidebar. `backwards` looks the same.
// The status screens hold no pop-up and need the layer that `both` gives them.
const noPopUps = ['kh-status-rise'];
const sheets = collect('src').filter((path) => /\.s?css$/.test(path)).map((path) => ({ path, text: read(path).replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '') }));
const moving = new Set(sheets.flatMap(({ text }) => [...text.matchAll(/@keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*)/g)]).filter((match) => /\btransform\s*:/.test(match[2])).map((match) => match[1]));
for (const { path, text } of sheets) {
  for (const [, value] of text.matchAll(/\banimation\s*:([^;}]*)/g)) {
    const names = value.match(/[\w-]+/g) ?? [];
    const name = names.find((entry) => moving.has(entry) && !noPopUps.includes(entry));
    if (name && names.some((entry) => entry === 'both' || entry === 'forwards')) v.push(`${path}: "animation: ${value.trim()}" keeps the transform of ${name}; use backwards, or pop-ups inside are cut off.`);
  }
}

v.finish('Design system audit failed', `Design system audit passed (${selectors.length} density rules, switch ${html.includes('data-density="compact"') ? 'on' : 'off'}).`);
