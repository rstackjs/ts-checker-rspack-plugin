import type * as rspack from '@rspack/core';

import type { FilesChange } from '../files-change.js';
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
  try {
    return await start.promise(filesChange, compilation);
  } catch (error) {
    reportCheckerError(error, compilation, config, state);
    return undefined;
  }
}
