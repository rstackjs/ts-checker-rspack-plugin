import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';

import type { TypeScriptWorkerConfig } from './type-script-worker-config';
import { TYPESCRIPT_GO_REQUIREMENT } from './type-script-go-constants';
import { resolveTypeScriptGoBinPath } from './type-script-go-runner';

async function assertTypeScriptGoExecutable(config: TypeScriptWorkerConfig) {
  try {
    await resolveTypeScriptGoBinPath(config);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(
      [
        TYPESCRIPT_GO_REQUIREMENT,
        `Failed to resolve the native TypeScript executable: ${message}`,
      ].join(os.EOL),
      { cause: error },
    );
  }
}

function assertTypeScriptSupport(config: TypeScriptWorkerConfig) {
  if (config.tsgo) {
    const getExePathPath = path.resolve(path.dirname(config.typescriptPath), './lib/getExePath.js');
    if (!fs.existsSync(getExePathPath)) {
      throw new Error(TYPESCRIPT_GO_REQUIREMENT);
    }
  } else {
    if (path.basename(config.typescriptPath) === 'package.json') {
      throw new Error(
        "When you use TsCheckerRspackPlugin without `typescript.tsgo`, `typescript.typescriptPath` should point to a path like `require.resolve('typescript')`.",
      );
    }

    let typescriptVersion: string | undefined;

    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      typescriptVersion = require(config.typescriptPath).version;
    } catch {
      // silent catch
    }

    if (!typescriptVersion) {
      throw new Error(
        'When you use TsCheckerRspackPlugin with typescript reporter enabled, you must install `typescript` package.',
      );
    }
  }

  if (!fs.existsSync(config.configFile)) {
    throw new Error(
      [
        `Cannot find the "${config.configFile}" file.`,
        `Please check Rspack and TsCheckerRspackPlugin configuration.`,
        `Possible errors:`,
        '  - wrong `context` directory in Rspack configuration (if `configFile` is not set or is a relative path in the fork plugin configuration)',
        '  - wrong `typescript.configFile` path in the plugin configuration (should be a relative or absolute path)',
      ].join(os.EOL),
    );
  }
}

export { assertTypeScriptGoExecutable, assertTypeScriptSupport };
