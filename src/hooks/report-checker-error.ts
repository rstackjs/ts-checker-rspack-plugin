import { styleText } from 'node:util';
import type * as rspack from '@rspack/core';

import type { TsCheckerRspackPluginConfig } from '../plugin-config.js';
import { getPluginHooks } from '../plugin-hooks.js';
import type { TsCheckerRspackPluginState } from '../plugin-state.js';
import { RpcExitError } from '../rpc/index.js';
import { AbortError } from '../utils/async/abort-error.js';

export function reportCheckerError(
  error: unknown,
  compilation: rspack.Compilation,
  config: Pick<TsCheckerRspackPluginConfig, 'async' | 'logger'>,
  state: TsCheckerRspackPluginState,
) {
  getPluginHooks(compilation.compiler).error.call(error, compilation);
  if (error instanceof AbortError) {
    return;
  }

  // Asynchronous watch checks can finish after the compilation has been reported.
  if (state.watching && config.async) {
    config.logger.error(String(error));
  } else {
    compilation.errors.push(error instanceof Error ? error : new Error(String(error)));
  }

  if (error instanceof RpcExitError) {
    if (error.signal === 'SIGINT') {
      config.logger.error(
        styleText(
          'red',
          '[type-check] Issues checking service interrupted - If running in a docker container, this may be caused ' +
            "by the container running out of memory. If so, try increasing the container's memory limit " +
            'or lowering the `memoryLimit` value in the TsCheckerRspackPlugin configuration.',
        ),
      );
    } else {
      config.logger.error(
        styleText(
          'red',
          '[type-check] Issues checking service aborted - probably out of memory. ' +
            'Check the `memoryLimit` option in the TsCheckerRspackPlugin configuration.\n' +
            "If increasing the memory doesn't solve the issue, it's most probably a bug in the TypeScript.",
        ),
      );
    }
  }
}
