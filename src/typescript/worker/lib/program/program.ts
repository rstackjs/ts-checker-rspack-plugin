import type * as ts from 'typescript';

import { getConfigFilePathFromProgram, getParsedConfig } from '../config.js';
import { updateDiagnostics, getDiagnosticsOfProgram } from '../diagnostics.js';
import { emitDtsIfNeeded } from '../emit.js';
import { createCompilerHost } from '../host/compiler-host.js';
import { startTracingIfNeeded, stopTracingIfNeeded } from '../tracing.js';
import { typescript } from '../typescript.js';

let compilerHost: ts.CompilerHost | undefined;
let program: ts.Program | undefined;

export function useProgram() {
  const parsedConfig = getParsedConfig();

  if (!compilerHost) {
    compilerHost = createCompilerHost(parsedConfig);
  }
  if (!program) {
    startTracingIfNeeded(parsedConfig.options);
    program = typescript.createProgram({
      rootNames: parsedConfig.fileNames,
      options: parsedConfig.options,
      projectReferences: parsedConfig.projectReferences,
      host: compilerHost,
    });
  }

  updateDiagnostics(getConfigFilePathFromProgram(program), getDiagnosticsOfProgram(program));
  emitDtsIfNeeded(program);
  stopTracingIfNeeded(program);
}

export function invalidateProgram(withHost = false) {
  if (withHost) {
    compilerHost = undefined;
  }
  program = undefined;
}
