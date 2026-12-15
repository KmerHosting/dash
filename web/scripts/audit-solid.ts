// The web app is SolidJS (web/CONVENTIONS of the KmerHosting Rust ports): no React leftovers.
import { extname } from 'node:path';
import { Violations, collect, read } from './audit-lib';

const files = collect('src').filter((file) => ['.tsx', '.ts'].includes(extname(file)));
const v = new Violations();
const rules: Array<[RegExp, string]> = [
  [/\bclassName=/, 'uses className (Solid uses class)'],
  [/from ['"](react|react-dom|next)(\/[^'"]*)?['"]/, 'imports React or Next.js'],
  [/\b(useState|useEffect|useLayoutEffect|useMemo|useCallback|useRef|useReducer)\(/, 'uses a React hook'],
  [/^['"]use client['"]/m, 'keeps a Next.js "use client" directive'],
  [/\bhtmlFor=/, 'uses htmlFor (Solid uses for)'],
];
for (const file of files) {
  const source = read(file);
  for (const [pattern, message] of rules) if (pattern.test(source)) v.push(`${file} ${message}.`);
}
v.finish('Solid audit failed', `Solid audit passed across ${files.length} files.`);
