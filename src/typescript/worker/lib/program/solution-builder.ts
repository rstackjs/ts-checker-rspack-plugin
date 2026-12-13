import type * as ts from 'typescript';

import { getConfigFilePathFromBuilderProgram, getParsedConfig } from '../config.js';
import { updateDiagnostics, getDiagnosticsOfProgram } from '../diagnostics.js';
import { createWatchSolutionBuilderHost } from '../host/watch-solution-builder-host.js';
import { startTracingIfNeeded, stopTracingIfNeeded } from '../tracing.js';
import { emitTsBuildInfoIfNeeded } from '../tsbuildinfo.js';
import { typescript } from '../typescript.js';
import { config } from '../worker-config.js';

let solutionBuilderHost:
  ts.SolutionBuilderWithWatchHost<ts.SemanticDiagnosticsBuilderProgram> | undefined;
let solutionBuilder: ts.SolutionBuilder<ts.SemanticDiagnosticsBuilderProgram> | undefined;
let hostDiagnostics: ts.Diagnostic[] = [];
const HOST_DIAGNOSTICS_KEY = `GLOBAL_${config.configFile}`;

export function useSolutionBuilder() {
  if (!solutionBuilderHost) {
    const parsedConfig = getParsedConfig();

    solutionBuilderHost = createWatchSolutionBuilderHost(
      parsedConfig,
      (
        rootNames,
        compilerOptions,
        host,
        oldProgram,
        configFileParsingDiagnostics,
        projectReferences,
      ) => {
        if (compilerOptions) {
          startTracingIfNeeded(compilerOptions);
        }
        return typescript.createSemanticDiagnosticsBuilderProgram(
          rootNames,
          compilerOptions,
          host,
          oldProgram,
          configFileParsingDiagnostics,
          projectReferences,
        );
      },
      (diagnostic) => {
        // SolutionBuilder can emit graph-level diagnostics while building the project graph
        // (e.g. invalid/cyclic project references) — i.e. before any Program/BuilderProgram exists.
        hostDiagnostics.push(diagnostic);
        updateDiagnostics(HOST_DIAGNOSTICS_KEY, hostDiagnostics);
      },
      (diagnostic) => {
        // clean host diagnostics when rebuild start
        // 6031: 'Starting compilation in watch mode...'
        // 6032: 'File change detected. Starting incremental compilation...'
        if (diagnostic.code === 6031 || diagnostic.code === 6032) {
          hostDiagnostics = [];
          updateDiagnostics(HOST_DIAGNOSTICS_KEY, hostDiagnostics);
        }
      },
      undefined,
      undefined,
      (builderProgram) => {
        updateDiagnostics(
          getConfigFilePathFromBuilderProgram(builderProgram),
          getDiagnosticsOfProgram(builderProgram),
        );
        emitTsBuildInfoIfNeeded(builderProgram);
        stopTracingIfNeeded(builderProgram);
      },
    );
  }
  if (!solutionBuilder) {
    solutionBuilder = typescript.createSolutionBuilderWithWatch(
      solutionBuilderHost,
      [config.configFile],
      { watch: true },
    );
    solutionBuilder.build();
  }
}

export function invalidateSolutionBuilder(withHost = false) {
  if (withHost) {
    solutionBuilderHost = undefined;
  }
  solutionBuilder = undefined;
  hostDiagnostics = [];
}
