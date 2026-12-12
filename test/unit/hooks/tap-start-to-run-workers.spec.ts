import type { Compilation, Compiler } from '@rspack/core';
import { SyncHook } from '@rspack/lite-tapable';
import { setImmediate } from 'node:timers/promises';

import { updateFilesChange } from 'src/files-change';
import { tapStartToRunWorkers } from 'src/hooks/tap-start-to-run-workers';
import type { TsCheckerRspackPluginConfig } from 'src/plugin-config';
import { createPluginState } from 'src/plugin-state';
import type { RpcWorker } from 'src/rpc';
import type { GetDependenciesWorker } from 'src/typescript/worker/get-dependencies-worker';
import type { GetIssuesWorker } from 'src/typescript/worker/get-issues-worker';
import { createControlledPromise } from 'src/utils/async/controlled-promise';

it('passes changes from a canceled check to the next check', async () => {
  const logger = { log: rs.fn(), debug: rs.fn(), error: rs.fn(), warn: rs.fn(), info: rs.fn() };
  const compiler = {
    hooks: {
      run: new SyncHook([]),
      watchRun: new SyncHook([]),
      compilation: new SyncHook(['compilation', 'params']),
    },
    getInfrastructureLogger: () => logger,
  } as unknown as Compiler;
  const state = createPluginState();
  state.watching = true;

  const noIssues = { issues: [] };
  const firstCheck = createControlledPromise<typeof noIssues>();
  const getIssuesWorker = rs
    .fn<GetIssuesWorker>()
    .mockReturnValueOnce(firstCheck.promise)
    .mockResolvedValue(noIssues);
  const getDependenciesWorker = async () => ({ files: [], dirs: [], excluded: [], extensions: [] });
  tapStartToRunWorkers(
    compiler,
    getIssuesWorker as unknown as RpcWorker<GetIssuesWorker>,
    getDependenciesWorker as unknown as RpcWorker<GetDependenciesWorker>,
    { async: true, issue: { defaultSeverity: 'error' } } as TsCheckerRspackPluginConfig,
    state,
  );

  async function compile(file: string) {
    updateFilesChange(compiler, { changedFiles: [file] });
    compiler.hooks.compilation.call({ compiler } as Compilation, {} as never);
    await setImmediate();
  }

  await compile('a.ts');
  await compile('b.ts');
  await compile('c.ts');

  firstCheck.resolve(noIssues);
  await state.issuesPromise;

  expect(getIssuesWorker).toHaveBeenCalledTimes(2);
  expect(getIssuesWorker.mock.calls[1][0].changedFiles).toEqual(
    expect.arrayContaining(['b.ts', 'c.ts']),
  );
});
