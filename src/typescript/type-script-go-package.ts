import path from 'node:path';

import { requireModule } from '../utils/module.js';

export function getTypeScriptGoVersion(packageJsonPath: string) {
  if (!path.isAbsolute(packageJsonPath) || path.basename(packageJsonPath) !== 'package.json') {
    return undefined;
  }

  try {
    const { name, version }: { name?: string; version?: string } = requireModule(packageJsonPath);
    const match = name === 'typescript' && version?.match(/^(\d+)\.(\d+)(?:\.|$|-)/);
    if (match && Number(match[1]) >= 7) {
      return { major: Number(match[1]), minor: Number(match[2]) };
    }
  } catch {
    // The package may be missing or unreadable.
  }

  return undefined;
}
