import type * as ts from 'typescript';

import { getParsedConfig } from './config.js';
import { config } from './worker-config.js';

export function emitDtsIfNeeded(program: ts.Program | ts.BuilderProgram) {
  const parsedConfig = getParsedConfig();

  if (config.mode === 'write-dts' && parsedConfig.options.declaration) {
    // emit .d.ts files only
    program.emit(undefined, undefined, undefined, true);
  }
}
