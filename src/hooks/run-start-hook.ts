import type * as rspack from '@rspack/core';

import { aggregateFilesChanges, type FilesChange } from '../files-change.js';
import { getInfrastructureLogger } from '../infrastructure-logger.js';
import type { TsCheckerRspackPluginConfig } from '../plugin-config.js';
import { getPluginHooks } from '../plugin-hooks.js';
import type { TsCheckerRspackPluginState } from '../plugin-state.js';
import { reportCheckerError } from './report-checker-error.js';

// Both diagnostics and dependency collection wait for the same start hook.
export async function runStartHook(
  compilation: rspack.Compilation,
  config: TsCheckerRspackPluginConfig,
  state: TsCheckerRspackPluginState,
  filesChange: FilesChange,
) {
  const { start } = getPluginHooks(compilation.compiler);
  const { iteration } = state;
  try {
    filesChange = await start.promise(filesChange, compilation);
  } catch (error) {
    reportCheckerError(error, compilation, config, state);
    return undefined;
  }

  let aggregatedFilesChange = filesChange;
  if (state.aggregatedFilesChange) {
    aggregatedFilesChange = aggregateFilesChanges([state.aggregatedFilesChange, filesChange]);
    getInfrastructureLogger(compilation.compiler).debug(
      [
        `Aggregating with previous files change, iteration ${iteration}.`,
        `  Changed files: ${JSON.stringify(aggregatedFilesChange.changedFiles)}`,
        `  Deleted files: ${JSON.stringify(aggregatedFilesChange.deletedFiles)}`,
      ].join('\n'),
    );
  }
  state.aggregatedFilesChange = aggregatedFilesChange;
  return { filesChange, aggregatedFilesChange };
}
