import assert from 'node:assert';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { rspack } from '@rspack/core';
import chokidar, { FSWatcher } from 'chokidar';

import { createPluginState } from '../../../src/plugin-state';
import {
  createIsIgnored,
  InclusiveNodeWatchFileSystem,
} from '../../../src/watch/inclusive-node-watch-file-system';

describe('createIsIgnored', () => {
  const gitPath = '/path/to/.git/foo';
  const nodeModulesPath = '/path/to/node_modules/foo/dist/index.js';
  const distModulePath = '/path/to/dist/foo.js';
  const srcModulePath = '/path/to/src/foo.ts';

  it('should handle built-in ignored directories', () => {
    const customPath = '/path/without/git/or/node_modules';
    const isIgnored = createIsIgnored([], []);
    expect(isIgnored(gitPath)).toBe(true);
    expect(isIgnored(customPath)).toBe(false);
    expect(isIgnored('/path/to/.github/foo')).toBe(false);
  });

  it('should allow to passing RegExp to the first argument', () => {
    const isIgnored = createIsIgnored([/[\\/](?:\.git|node_modules)[\\/]/], []);
    expect(isIgnored(gitPath)).toBe(true);
    expect(isIgnored(nodeModulesPath)).toBe(true);
    expect(isIgnored(distModulePath)).toBe(false);
    expect(isIgnored(srcModulePath)).toBe(false);
  });

  it('should allow to passing string path to the first argument', () => {
    const isIgnored = createIsIgnored(['/path/to/.git'], []);
    expect(isIgnored(gitPath)).toBe(true);
    expect(isIgnored(nodeModulesPath)).toBe(false);
    expect(isIgnored(distModulePath)).toBe(false);
    expect(isIgnored(srcModulePath)).toBe(false);
  });

  it('should use a function passed as the first argument', () => {
    const isIgnored = createIsIgnored((path) => path.endsWith('/foo.ts'), []);
    expect(isIgnored(srcModulePath)).toBe(true);
    expect(isIgnored(distModulePath)).toBe(false);
  });

  it('should allow to passing string path to the second argument', () => {
    // exclude: ["dist"] in tsconfig.json
    const isIgnored = createIsIgnored([], ['/path/to/dist']);
    expect(isIgnored(gitPath)).toBe(true);
    expect(isIgnored(nodeModulesPath)).toBe(false);
    expect(isIgnored(distModulePath)).toBe(true);
    expect(isIgnored(srcModulePath)).toBe(false);
  });

  it('should allow to passing glob path to the second argument', () => {
    // exclude: ["dist/**"] in tsconfig.json
    const isIgnored1 = createIsIgnored([], ['/path/to/dist/**']);
    expect(isIgnored1(gitPath)).toBe(true);
    expect(isIgnored1(nodeModulesPath)).toBe(false);
    expect(isIgnored1(distModulePath)).toBe(true);
    expect(isIgnored1(srcModulePath)).toBe(false);

    // exclude: ["**/dist/**"] in tsconfig.json
    const isIgnored2 = createIsIgnored([], ['/path/to/**/dist/**']);
    expect(isIgnored2(gitPath)).toBe(true);
    expect(isIgnored2(nodeModulesPath)).toBe(true);
    expect(isIgnored2(distModulePath)).toBe(true);
    expect(isIgnored2(srcModulePath)).toBe(false);

    // exclude: ["**/dist/*"] in tsconfig.json
    const isIgnored3 = createIsIgnored([], ['/path/to/**/dist/*']);
    expect(isIgnored3(gitPath)).toBe(true);
    expect(isIgnored3(nodeModulesPath)).toBe(true);
    expect(isIgnored3(distModulePath)).toBe(true);
    expect(isIgnored3(srcModulePath)).toBe(false);

    // exclude: ["**/dist"] in tsconfig.json
    const isIgnored4 = createIsIgnored([], ['/path/to/**/dist']);
    expect(isIgnored4(gitPath)).toBe(true);
    expect(isIgnored4(nodeModulesPath)).toBe(true);
    expect(isIgnored4(distModulePath)).toBe(true);
    expect(isIgnored4(srcModulePath)).toBe(false);

    // exclude: ["**/dist/"] in tsconfig.json
    const isIgnored5 = createIsIgnored([], ['/path/to/**/dist/']);
    expect(isIgnored5(gitPath)).toBe(true);
    expect(isIgnored5(nodeModulesPath)).toBe(true);
    expect(isIgnored5(distModulePath)).toBe(true);
    expect(isIgnored5(srcModulePath)).toBe(false);

    // exclude: ["dist/**/*"] in tsconfig.json
    const isIgnored6 = createIsIgnored([], ['/path/to/dist/**/*']);
    expect(isIgnored6(gitPath)).toBe(true);
    expect(isIgnored6(nodeModulesPath)).toBe(false);
    expect(isIgnored6(distModulePath)).toBe(true);
    expect(isIgnored6(srcModulePath)).toBe(false);
  });

  it('should combine multiple ignore patterns', () => {
    const isIgnored = createIsIgnored([/[\\/]node_modules[\\/]/], ['/path/to/dist']);
    expect(isIgnored(gitPath)).toBe(true);
    expect(isIgnored(nodeModulesPath)).toBe(true);
    expect(isIgnored(distModulePath)).toBe(true);
    expect(isIgnored(srcModulePath)).toBe(false);
  });
});

describe('InclusiveNodeWatchFileSystem', () => {
  it.each([
    { code: 'EBUSY', level: 'warn' },
    { code: 'ENOSPC', level: 'error' },
  ])('logs $code from directory watchers at the $level level', ({ code, level }) => {
    const dirWatcher = new FSWatcher();
    const chokidarWatch = rs.spyOn(chokidar, 'watch').mockReturnValue(dirWatcher);
    const compiler = rspack({});
    const log = rs.fn(() => true as const);
    compiler.hooks.infrastructureLog.tap('test', log);
    const pluginState = createPluginState();
    const dir = process.cwd();
    pluginState.lastDependencies = { files: [], dirs: [dir], excluded: [], extensions: ['.ts'] };
    assert(compiler.watchFileSystem);
    const watching = new InclusiveNodeWatchFileSystem(
      compiler.watchFileSystem,
      compiler,
      pluginState,
    ).watch([], [], [], Date.now(), {}, rs.fn(), rs.fn());

    try {
      const error = Object.assign(new Error(code), { code });
      dirWatcher.emit('error', error);
      expect(log).toHaveBeenCalledWith('TsCheckerRspackPlugin', level, [
        expect.stringContaining(dir),
        error,
      ]);
    } finally {
      watching.close();
      chokidarWatch.mockRestore();
    }
  });

  it('matches complete mapper suffixes for added and removed files', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ts-checker-mapper-watch-'));
    const chokidarWatch = rs.spyOn(chokidar, 'watch');
    const compiler = rspack({});
    const pluginState = createPluginState();
    pluginState.lastDependencies = {
      files: [],
      dirs: [dir],
      excluded: [],
      extensions: ['.ts'],
      contentMappers: { extensions: ['.module.css'] },
    };
    assert(compiler.watchFileSystem);
    const fileSystem = new InclusiveNodeWatchFileSystem(
      compiler.watchFileSystem,
      compiler,
      pluginState,
    );
    const watching = fileSystem.watch([], [], [], Date.now(), {}, rs.fn(), rs.fn());
    try {
      const dirWatcher: FSWatcher = chokidarWatch.mock.results[0].value;
      await new Promise((resolve) => dirWatcher.on('ready', resolve));
      assert(fileSystem.watcher);
      const onChange = rs.spyOn(fileSystem.watcher, '_onChange').mockImplementation(() => {});
      const onRemove = rs.spyOn(fileSystem.watcher, '_onRemove').mockImplementation(() => {});
      const ordinaryStyle = join(dir, 'style.css');
      const mappedStyle = join(dir, 'style.module.css');

      dirWatcher.emit('add', ordinaryStyle);
      dirWatcher.emit('unlink', ordinaryStyle);
      expect(onChange).not.toHaveBeenCalled();
      expect(onRemove).not.toHaveBeenCalled();

      dirWatcher.emit('add', mappedStyle);
      dirWatcher.emit('unlink', mappedStyle);
      expect(onChange).toHaveBeenCalledWith(mappedStyle, 1, mappedStyle, 'rename');
      expect(onRemove).toHaveBeenCalledWith(dir, mappedStyle, 'rename');
    } finally {
      watching.close();
      chokidarWatch.mockRestore();
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it.each([
    { poll: true, backend: 'polling', interval: undefined },
    { poll: 50, backend: 'polling', interval: 50 },
    { poll: 0, backend: 'auto', interval: undefined },
  ])('watches dependency dirs with poll: $poll', async ({ poll, backend, interval }) => {
    const dir = mkdtempSync(join(tmpdir(), 'ts-checker-watch-'));
    const chokidarWatch = rs.spyOn(chokidar, 'watch');
    const compiler = rspack({});
    const pluginState = createPluginState();

    pluginState.lastDependencies = { files: [], dirs: [dir], excluded: [], extensions: ['.ts'] };
    assert(compiler.watchFileSystem);

    const watching = new InclusiveNodeWatchFileSystem(
      compiler.watchFileSystem,
      compiler,
      pluginState,
    ).watch([], [], [], Date.now(), { poll }, rs.fn(), rs.fn());

    const dirWatcher: FSWatcher = chokidarWatch.mock.results[0].value;
    const watchOptions = chokidarWatch.mock.calls[0][1];
    const errors: unknown[] = [];

    dirWatcher.on('error', (error) => errors.push(error));
    await new Promise((resolve) => dirWatcher.on('ready', resolve));

    watching.close();
    chokidarWatch.mockRestore();
    rmSync(dir, { recursive: true, force: true });

    expect(errors).toEqual([]);
    expect(watchOptions?.backend).toBe(backend);
    expect(watchOptions?.pollingInterval).toBe(interval);
    expect(watchOptions?.pollingBinaryInterval).toBe(interval);
  });
});
