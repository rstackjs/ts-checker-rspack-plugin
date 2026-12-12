import type * as ts from 'typescript';

import { getParsedConfig } from './config';
import { system } from './system';
import { typescript } from './typescript';
import { config } from './worker-config';

export function invalidateTsBuildInfo() {
  const parsedConfig = getParsedConfig();

  // try to remove outdated .tsbuildinfo file for incremental mode
  if (
    typeof typescript.getTsBuildInfoEmitOutputFilePath === 'function' &&
    config.mode !== 'readonly' &&
    parsedConfig.options.incremental
  ) {
    const tsBuildInfoPath = typescript.getTsBuildInfoEmitOutputFilePath(parsedConfig.options);
    if (tsBuildInfoPath) {
      try {
        system.deleteFile(tsBuildInfoPath);
      } catch {
        // silent
      }
    }
  }
}

export function emitTsBuildInfoIfNeeded(builderProgram: ts.BuilderProgram) {
  const parsedConfig = getParsedConfig();

  if (config.mode !== 'readonly' && parsedConfig && isIncrementalEnabled(parsedConfig.options)) {
    const program = builderProgram.getProgram();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    if (typeof (program as any).emitBuildInfo === 'function') {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (program as any).emitBuildInfo();
    }
  }
}

function isIncrementalEnabled(compilerOptions: ts.CompilerOptions) {
  return Boolean(
    (compilerOptions.incremental || compilerOptions.composite) && !compilerOptions.outFile,
  );
}
