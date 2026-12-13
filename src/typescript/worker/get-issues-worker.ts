import type { FilesChange } from '../../files-change.js';
import type { FilesMatch } from '../../files-match.js';
import type { Issue, IssueDefaultSeverity } from '../../issue/index.js';
import { exposeRpc } from '../../rpc/index.js';

import { invalidateArtifacts, registerArtifacts } from './lib/artifacts.js';
import {
  didConfigFileChanged,
  didDependenciesProbablyChanged,
  didRootFilesChanged,
  getParseConfigIssues,
  invalidateConfig,
} from './lib/config.js';
import { getDependencies, invalidateDependencies } from './lib/dependencies.js';
import { getIssues, invalidateDiagnostics } from './lib/diagnostics.js';
import {
  disablePerformanceIfNeeded,
  enablePerformanceIfNeeded,
  printPerformanceMeasuresIfNeeded,
} from './lib/performance.js';
import { invalidateProgram, useProgram } from './lib/program/program.js';
import { invalidateSolutionBuilder, useSolutionBuilder } from './lib/program/solution-builder.js';
import {
  invalidateWatchProgram,
  invalidateWatchProgramRootFileNames,
  useWatchProgram,
} from './lib/program/watch-program.js';
import { system } from './lib/system.js';
import { dumpTracingLegendIfNeeded } from './lib/tracing.js';
import { invalidateTsBuildInfo } from './lib/tsbuildinfo.js';
import { config } from './lib/worker-config.js';

interface GetIssuesWorkerResult {
  issues: Issue[];
  dependencies?: FilesMatch;
}

const getIssuesWorker = async (
  change: FilesChange,
  watching: boolean,
  defaultSeverity: IssueDefaultSeverity,
  withDependencies = false,
): Promise<GetIssuesWorkerResult> => {
  system.invalidateCache();

  if (didConfigFileChanged(change)) {
    invalidateConfig();
    invalidateDependencies();
    invalidateArtifacts();
    invalidateDiagnostics();

    invalidateProgram(true);
    invalidateWatchProgram(true);
    invalidateSolutionBuilder(true);

    invalidateTsBuildInfo();
  } else if (didDependenciesProbablyChanged(getDependencies(), change)) {
    const rootFilesChanged = didRootFilesChanged();

    invalidateConfig();
    invalidateDependencies();
    invalidateArtifacts();

    if (rootFilesChanged) {
      invalidateWatchProgramRootFileNames();
      invalidateSolutionBuilder();
    }
  }

  registerArtifacts();
  enablePerformanceIfNeeded();

  const parseConfigIssues = getParseConfigIssues(defaultSeverity);
  if (parseConfigIssues.length) {
    // report config parse issues and exit
    return {
      issues: parseConfigIssues,
      dependencies: withDependencies ? getDependencies() : undefined,
    };
  }

  // use proper implementation based on the config
  if (config.build) {
    useSolutionBuilder();
  } else if (watching) {
    useWatchProgram();
  } else {
    useProgram();
  }

  // simulate file system events
  change.changedFiles?.forEach((changedFile) => {
    system?.invokeFileChanged(changedFile);
  });
  change.deletedFiles?.forEach((deletedFile) => {
    system?.invokeFileDeleted(deletedFile);
  });

  // wait for all queued events to be processed
  await system.waitForQueued();

  // retrieve all collected diagnostics as normalized issues
  const issues = getIssues(defaultSeverity);

  dumpTracingLegendIfNeeded();
  printPerformanceMeasuresIfNeeded();
  disablePerformanceIfNeeded();

  return {
    issues,
    dependencies: withDependencies ? getDependencies() : undefined,
  };
};

exposeRpc(getIssuesWorker);
export type GetIssuesWorker = typeof getIssuesWorker;
