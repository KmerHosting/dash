// Checks for the KmerHosting dashboard design system (docs/DESIGN_SYSTEM.md of KmerHosting/dash).
// Ported from scripts/audit-design.mjs: the stylesheets are imported by src/styles/index.ts in the
// order of the old root layout, and the density switch sits on <html> in index.html.
import { Violations, read } from './audit-lib';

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

v.finish('Design system audit failed', `Design system audit passed (${selectors.length} density rules, switch ${html.includes('data-density="compact"') ? 'on' : 'off'}).`);
