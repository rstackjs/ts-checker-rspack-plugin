import * as path from 'node:path';

import type * as rspack from '@rspack/core';

import { tapAfterCompileToAddDependencies } from './hooks/tap-after-compile-to-add-dependencies.js';
import { tapAfterEnvironmentToPatchWatching } from './hooks/tap-after-environment-to-patch-watching.js';
import { tapErrorToLogMessage } from './hooks/tap-error-to-log-message.js';
import { tapStartToRunWorkers } from './hooks/tap-start-to-run-workers.js';
import { tapStartToRunTypeScriptGo } from './hooks/tap-start-to-run-type-script-go.js';
import { tapStopToTerminateWorkers } from './hooks/tap-stop-to-terminate-workers.js';
import { createPluginConfig } from './plugin-config.js';
import { getPluginHooks } from './plugin-hooks.js';
import type { TsCheckerRspackPluginOptions } from './plugin-options.js';
import { dependenciesPool, issuesPool } from './plugin-pools.js';
import { createPluginState } from './plugin-state.js';
import { createRpcWorker } from './rpc/index.js';
import { assertTypeScriptSupport } from './typescript/type-script-support.js';
import type { GetDependenciesWorker } from './typescript/worker/get-dependencies-worker.js';
import type { GetIssuesWorker } from './typescript/worker/get-issues-worker.js';
import { readFileSync } from 'node:fs';

const pkgJson = JSON.parse(
  readFileSync(path.join(import.meta.dirname, '../package.json'), 'utf-8'),
);

class TsCheckerRspackPlugin {
  /**
   * Current version of the plugin
   */
  static readonly version: string = pkgJson.version;
  /**
   * Default pools for the plugin concurrency limit
   */
  static readonly issuesPool = issuesPool;
  static readonly dependenciesPool = dependenciesPool;

  /**
   * @deprecated Use TsCheckerRspackPlugin.issuesPool instead
   */
  static readonly pool = issuesPool;

  private readonly options: TsCheckerRspackPluginOptions;

  constructor(options: TsCheckerRspackPluginOptions = {}) {
    this.options = options;
  }

  public static getCompilerHooks(compiler: rspack.Compiler) {
    return getPluginHooks(compiler);
  }

  apply(compiler: rspack.Compiler) {
    const config = createPluginConfig(compiler, this.options);
    const state = createPluginState();

    assertTypeScriptSupport(config.typescript);

    if (config.typescript.useNativeChecker) {
      tapAfterEnvironmentToPatchWatching(compiler, state);
      tapStartToRunTypeScriptGo(compiler, config, state);
      tapAfterCompileToAddDependencies(compiler, config, state);
      tapErrorToLogMessage(compiler, config);
      return;
    }

    const getIssuesWorker = createRpcWorker<GetIssuesWorker>(
      path.resolve(import.meta.dirname, './getIssuesWorker.js'),
      config.typescript,
      config.typescript.memoryLimit,
    );
    const getDependenciesWorker = createRpcWorker<GetDependenciesWorker>(
      path.resolve(import.meta.dirname, './getDependenciesWorker.js'),
      config.typescript,
    );

    tapAfterEnvironmentToPatchWatching(compiler, state);
    tapStartToRunWorkers(compiler, getIssuesWorker, getDependenciesWorker, config, state);
    tapAfterCompileToAddDependencies(compiler, config, state);
    tapStopToTerminateWorkers(compiler, getIssuesWorker, getDependenciesWorker, state);
    tapErrorToLogMessage(compiler, config);
  }
}

export { TsCheckerRspackPlugin };
