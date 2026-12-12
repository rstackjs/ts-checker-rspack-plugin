import { createRequire } from 'node:module';
import { resolve } from 'node:path';

export const typeScript7Root = resolve('examples/typescript-7');
export const typeScript7PackageJsonPath = createRequire(
  resolve(typeScript7Root, 'package.json'),
).resolve('typescript/package.json');
