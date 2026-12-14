import { promisify } from 'node:util';
import { type Compilation, rspack } from '@rspack/core';
import { TsCheckerRspackPlugin } from 'src/plugin';

it('forwards child compiler hooks to the MultiCompiler and returns waterfall results', async () => {
  const multi = rspack([{}, {}]);
  const hooks = TsCheckerRspackPlugin.getCompilerHooks(multi);
  const waiting = rs.fn();
  const error = rs.fn();
  const change = { changedFiles: ['index.ts'] };
  const issue = { severity: 'error' as const, code: 'TS2322', message: 'Type mismatch' };
  hooks.start.tapPromise('test', async () => change);
  hooks.waiting.tap('test', waiting);
  hooks.error.tap('test', error);
  hooks.issues.tap('test', () => [issue]);

  try {
    for (const compiler of multi.compilers) {
      const child = TsCheckerRspackPlugin.getCompilerHooks(compiler);
      const compilation = { compiler } as Compilation;
      const failure = new Error('Checker failed');
      await expect(child.start.promise({}, compilation)).resolves.toEqual(change);
      child.waiting.call(compilation);
      child.error.call(failure, compilation);
      expect(waiting).toHaveBeenLastCalledWith(compilation);
      expect(error).toHaveBeenLastCalledWith(failure, compilation);
      expect(child.issues.call([], compilation)).toEqual([issue]);
    }
  } finally {
    await promisify(multi.close.bind(multi))();
  }
});
