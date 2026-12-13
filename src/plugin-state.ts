import type { FilesChange } from './files-change.js';
import type { FilesMatch } from './files-match.js';
import type { Issue } from './issue/index.js';

interface TsCheckerRspackPluginState {
  issuesPromise: Promise<Issue[] | undefined>;
  dependenciesPromise: Promise<FilesMatch | undefined>;
  abortController: AbortController | undefined;
  aggregatedFilesChange: FilesChange | undefined;
  lastDependencies: FilesMatch | undefined;
  emittedFiles?: Map<string, number>;
  watching: boolean;
  initialized: boolean;
  iteration: number;
  DevServerDoneTap: any | undefined;
}

function createPluginState(): TsCheckerRspackPluginState {
  return {
    issuesPromise: Promise.resolve(undefined),
    dependenciesPromise: Promise.resolve(undefined),
    abortController: undefined,
    aggregatedFilesChange: undefined,
    lastDependencies: undefined,
    watching: false,
    initialized: false,
    iteration: 0,
    DevServerDoneTap: undefined,
  };
}

export { createPluginState };

export type { TsCheckerRspackPluginState };
