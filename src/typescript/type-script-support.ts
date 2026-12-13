import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';

import type { TypeScriptWorkerConfig } from './type-script-worker-config.js';
import { resolveTypeScriptGoBinPath } from './type-script-go-runner.js';

async function assertTypeScriptGoExecutable(config: TypeScriptWorkerConfig) {
  try {
    await resolveTypeScriptGoBinPath(config);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to resolve the native TypeScript executable: ${message}`, {
      cause: error,
    });
  }
}

function assertTypeScriptSupport(config: TypeScriptWorkerConfig) {
  if (config.useNativeChecker) {
    const getExePathPath = path.resolve(path.dirname(config.typescriptPath), './lib/getExePath.js');
    if (!fs.existsSync(getExePathPath)) {
      throw new Error(
        `Cannot find the native TypeScript executable resolver at "${getExePathPath}".`,
      );
    }
  } else {
    if (path.basename(config.typescriptPath) === 'package.json') {
      throw new Error(
        "Set `typescript.typescriptPath` to `require.resolve('typescript')` for TypeScript 5.8 or 6, or `require.resolve('typescript/package.json')` for TypeScript 7+.",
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
