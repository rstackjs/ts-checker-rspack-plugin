import type * as rspack from '@rspack/core';

import { getInfrastructureLogger } from '../infrastructure-logger.js';
import type { TsCheckerRspackPluginState } from '../plugin-state.js';
import type { RpcWorker } from '../rpc/index.js';

function tapStopToTerminateWorkers(
  compiler: rspack.Compiler,
  getIssuesWorker: RpcWorker,
  getDependenciesWorker: RpcWorker,
  state: TsCheckerRspackPluginState,
) {
  const { debug } = getInfrastructureLogger(compiler);

  const terminateWorkers = () => {
    debug('Compiler is going to close - terminating workers...');
    getIssuesWorker.terminate();
    getDependenciesWorker.terminate();
  };

  compiler.hooks.watchClose.tap('TsCheckerRspackPlugin', () => {
    terminateWorkers();
  });

  compiler.hooks.done.tap('TsCheckerRspackPlugin', () => {
    if (!state.watching) {
      terminateWorkers();
    }
  });

  compiler.hooks.failed.tap('TsCheckerRspackPlugin', () => {
    if (!state.watching) {
      terminateWorkers();
    }
  });
}

export { tapStopToTerminateWorkers };
