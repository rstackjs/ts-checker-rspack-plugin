import assert from 'node:assert/strict';
import path from 'node:path';
import { promisify } from 'node:util';
import { rspack } from '@rspack/core';
import { TsCheckerRspackPlugin } from 'ts-checker-rspack-plugin';
import pkg from 'ts-checker-rspack-plugin/package.json' with { type: 'json' };

assert.equal(pkg.version, TsCheckerRspackPlugin.version);
await assert.rejects(import('ts-checker-rspack-plugin/lib/index.js'), {
  code: 'ERR_PACKAGE_PATH_NOT_EXPORTED',
});

// Only async watch builds run the issues and dependencies workers separately.
const compiler = rspack({
  mode: 'development',
  entry: {},
  plugins: [new TsCheckerRspackPlugin({ async: true })],
});
const hooks = TsCheckerRspackPlugin.getCompilerHooks(compiler);

try {
  const { issues, compilation } = await new Promise((resolve, reject) => {
    hooks.error.tap('package-runtime', reject);
    hooks.issues.tap('package-runtime', (issues, compilation) => {
      resolve({ issues, compilation });
    });
    compiler.watch({}, (error) => {
      if (error) reject(error);
    });
  });

  const configFile = path.resolve('rspack.config.ts');
  assert.ok(
    issues.some(({ code, file }) => code === 'TS2322' && file && path.resolve(file) === configFile),
    `Expected TS2322 in ${configFile}, received ${JSON.stringify(issues)}`,
  );
  assert.ok(compilation.fileDependencies.has(configFile), `Missing dependency: ${configFile}`);
} finally {
  await promisify(compiler.close.bind(compiler))();
}
