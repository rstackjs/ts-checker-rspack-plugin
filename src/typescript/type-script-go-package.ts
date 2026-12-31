import path from 'node:path';

import { requireModule } from '../utils/module.js';

// tsrs has the same command line, `lib/getExePath.js` and version numbers as TypeScript 7.
const NATIVE_CHECKER_PACKAGES = ['typescript', 'tsrs'];

export function getTypeScriptGoVersion(packageJsonPath: string) {
  if (!path.isAbsolute(packageJsonPath) || path.basename(packageJsonPath) !== 'package.json') {
    return undefined;
  }

  try {
    const { name, version }: { name?: string; version?: string } = requireModule(packageJsonPath);
    const match =
      name && NATIVE_CHECKER_PACKAGES.includes(name) && version?.match(/^(\d+)\.(\d+)(?:\.|$|-)/);
    if (match && Number(match[1]) >= 7) {
      return { major: Number(match[1]), minor: Number(match[2]) };
    }
  } catch {
    // The package may be missing or unreadable.
  }

  return undefined;
}
