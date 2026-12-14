import type { Compilation, Compiler } from '@rspack/core';
import { SyncHook } from '@rspack/lite-tapable';
import { setImmediate } from 'node:timers/promises';

import { updateFilesChange } from 'src/files-change';
import { tapStartToRunWorkers } from 'src/hooks/tap-start-to-run-workers';
import type { TsCheckerRspackPluginConfig } from 'src/plugin-config';
import { getPluginHooks } from 'src/plugin-hooks';
import { createPluginState } from 'src/plugin-state';
import type { RpcWorker } from 'src/rpc';
import type { GetDependenciesWorker } from 'src/typescript/worker/get-dependencies-worker';
import type { GetIssuesWorker } from 'src/typescript/worker/get-issues-worker';
import { createControlledPromise } from 'src/utils/async/controlled-promise';

function setup(watching: boolean) {
  const logger = { log: rs.fn(), debug: rs.fn(), error: rs.fn(), warn: rs.fn(), info: rs.fn() };
  const compiler = {
    hooks: {
      run: new SyncHook<[]>([]),
      watchRun: new SyncHook<[]>([]),
      compilation: new SyncHook<[Compilation, unknown]>(['compilation', 'params']),
    },
    getInfrastructureLogger: () => logger,
  } as unknown as Compiler;
  const state = createPluginState();
  state.watching = watching;

  const getIssuesWorker = rs.fn<GetIssuesWorker>();
  const getDependenciesWorker = async () => ({ files: [], dirs: [], excluded: [], extensions: [] });
  tapStartToRunWorkers(
    compiler,
    getIssuesWorker as unknown as RpcWorker<GetIssuesWorker>,
    getDependenciesWorker as unknown as RpcWorker<GetDependenciesWorker>,
    { async: true, issue: { defaultSeverity: 'error' } } as TsCheckerRspackPluginConfig,
    state,
  );
  return { compiler, state, getIssuesWorker };
}

it('registers issues and dependencies before the start hook resolves', async () => {
  const { compiler, state, getIssuesWorker } = setup(false);
  const start = createControlledPromise<{ changedFiles: string[] }>();
  getPluginHooks(compiler).start.tapPromise('test', () => start.promise);
  const dependencies = { files: ['a.ts'], dirs: [], excluded: [], extensions: ['.ts'] };
  getIssuesWorker.mockResolvedValue({ issues: [], dependencies });

  compiler.hooks.compilation.call({ compiler } as Compilation, {} as never);
  const { issuesPromise, dependenciesPromise } = state;
  const change = { changedFiles: ['a.ts'] };
  start.resolve(change);

  await expect(issuesPromise).resolves.toEqual([]);
  await expect(dependenciesPromise).resolves.toEqual(dependencies);
  expect(getIssuesWorker.mock.calls[0][0]).toEqual(change);
});

it('passes changes from a canceled check to the next check', async () => {
  const { compiler, state, getIssuesWorker } = setup(true);
  const noIssues = { issues: [] };
  const firstCheck = createControlledPromise<typeof noIssues>();
  getIssuesWorker.mockReturnValueOnce(firstCheck.promise).mockResolvedValue(noIssues);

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
