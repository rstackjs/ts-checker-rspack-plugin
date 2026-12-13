import type * as rspack from '@rspack/core';

import type { FormatterConfig } from './formatter/index.js';
import { createFormatterConfig } from './formatter/index.js';
import { getInfrastructureLogger } from './infrastructure-logger.js';
import type { IssueConfig } from './issue/issue-config.js';
import { createIssueConfig } from './issue/issue-config.js';
import type { Logger } from './logger.js';
import type { TsCheckerRspackPluginOptions } from './plugin-options.js';
import type { TypeScriptWorkerConfig } from './typescript/type-script-worker-config.js';
import { createTypeScriptWorkerConfig } from './typescript/type-script-worker-config.js';

interface TsCheckerRspackPluginConfig {
  async: boolean;
  typescript: TypeScriptWorkerConfig;
  issue: IssueConfig;
  formatter: FormatterConfig;
  logger: Logger;
  devServer: boolean;
}

function createPluginConfig(
  compiler: rspack.Compiler,
  options: TsCheckerRspackPluginOptions = {},
): TsCheckerRspackPluginConfig {
  return {
    async: options.async === undefined ? compiler.options.mode === 'development' : options.async,
    typescript: createTypeScriptWorkerConfig(compiler, options.typescript),
    issue: createIssueConfig(compiler, options.issue),
    formatter: createFormatterConfig(options.formatter),
    logger:
      options.logger === 'webpack-infrastructure'
        ? (() => {
            const { info, error } = getInfrastructureLogger(compiler);

            return {
              log: info,
              error,
            };
          })()
        : options.logger || console,
    devServer: options.devServer !== false,
  };
}

export { createPluginConfig };

export type { TsCheckerRspackPluginConfig };
