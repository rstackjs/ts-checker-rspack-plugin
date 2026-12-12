import { createRequire } from 'node:module';

import { expect, test } from 'rstack/test';

import { TsCheckerRspackPlugin } from '../../../lib';
import { createFixture } from '../helpers/fixture';
import {
  closeCompiler,
  createCompiler,
  createRspackConfig,
  getStatsMessages,
  runCompiler,
} from '../helpers/rspack';

const require = createRequire(import.meta.url);

test('supports the TypeScript 5.8 compatibility baseline', async () => {
  const fixture = await createFixture('basic');
  await fixture.write(
    'tsconfig.json',
    JSON.stringify({
      compilerOptions: {
        declaration: true,
        lib: ['ES2020', 'DOM'],
        module: 'ESNext',
        moduleResolution: 'Node',
        outDir: './types',
        rootDir: './src',
        strict: true,
        target: 'ES2020',
      },
      include: ['src'],
    }),
  );
  await fixture.replace('src/index.ts', 'add(1, 2)', "add(1, '2')");

  const plugin = new TsCheckerRspackPlugin({
    typescript: {
      tsgo: false,
      typescriptPath: require.resolve('typescript-5-8'),
    },
  });
  const compiler = createCompiler(createRspackConfig(fixture.root, plugin));

  try {
    const stats = await runCompiler(compiler);
    expect(stats.hasErrors()).toBe(true);
    expect(getStatsMessages(stats).errors.join('\n')).toContain('TS2345');
  } finally {
    await closeCompiler(compiler);
    await fixture.cleanup();
  }
});
