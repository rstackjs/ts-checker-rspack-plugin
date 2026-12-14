import { createRequire } from 'node:module';

import { expect, test } from 'rstack/test';

import { TsCheckerRspackPlugin } from '../../../dist/index.js';
import { typeScript7Root } from '../../typescript-7';
import { createFixture } from '../helpers/fixture';
import {
  closeCompiler,
  createCompiler,
  createRspackConfig,
  getStatsMessages,
  recordCompiler,
  runCompiler,
} from '../helpers/rspack';

const require = createRequire(import.meta.url);

test.each(['JavaScript', 'native'])(
  'fails the build when the %s checker fails',
  async (checker) => {
    const fixture = await createFixture('basic');
    const native = checker === 'native';
    if (!native) {
      await fixture.write(
        'typescript.cjs',
        `module.exports = {
          ...require(${JSON.stringify(require.resolve('typescript'))}),
          readConfigFile() { throw new Error('Failed to read config'); },
        };`,
      );
    }

    const plugin = new TsCheckerRspackPlugin({
      typescript: native
        ? { resolveRoot: typeScript7Root, context: fixture.path('missing') }
        : { typescriptPath: fixture.path('typescript.cjs') },
      issue: { exclude: () => true },
    });
    const compiler = createCompiler(
      createRspackConfig(fixture.root, plugin, { mode: 'production' }),
    );
    const recorder = recordCompiler(compiler);

    try {
      const stats = await runCompiler(compiler);
      expect(recorder.workerErrors).toHaveLength(1);
      expect(stats.hasErrors()).toBe(true);
      expect(getStatsMessages(stats).errors).toEqual([
        expect.stringContaining(native ? 'ENOENT' : 'Failed to read config'),
      ]);
    } finally {
      await closeCompiler(compiler);
      await fixture.cleanup();
    }
  },
);
