import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import type { TypeScriptWorkerConfig } from 'src/typescript/type-script-worker-config';
import type { TypeScriptWorkerOptions } from 'src/typescript/type-script-worker-options';
import type * as rspack from '@rspack/core';

describe('typescript/type-scripts-worker-config', () => {
  let compiler: rspack.Compiler;
  const context = path.resolve('webpack-context');

  const configuration: TypeScriptWorkerConfig = {
    memoryLimit: 8192,
    configFile: path.normalize(path.resolve(context, 'tsconfig.json')),
    configOverwrite: {},
    context: path.normalize(path.dirname(path.resolve(context, 'tsconfig.json'))),
    build: false,
    mode: 'readonly',
    diagnosticOptions: {
      semantic: true,
      syntactic: false,
      declaration: false,
      global: false,
    },
    profile: false,
    typescriptPath: require.resolve('typescript'),
    useNativeChecker: false,
  };
  const tempDirs: string[] = [];

  function createResolveRoot() {
    const resolveRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ts-checker-resolve-root-'));

    tempDirs.push(resolveRoot);

    return resolveRoot;
  }

  function createTypeScriptPackage(version: string, resolveRoot?: string, name = 'typescript') {
    const packagePath = resolveRoot
      ? path.join(resolveRoot, 'node_modules', 'typescript')
      : fs.mkdtempSync(path.join(os.tmpdir(), 'ts-checker-typescript-config-'));
    const binDir = path.join(packagePath, 'bin');
    const libDir = path.join(packagePath, 'lib');

    if (!resolveRoot) {
      tempDirs.push(packagePath);
    }
    fs.mkdirSync(binDir, { recursive: true });
    fs.mkdirSync(libDir, { recursive: true });
    fs.writeFileSync(
      path.join(packagePath, 'package.json'),
      JSON.stringify({
        name,
        version,
        main: 'lib/typescript.js',
        bin: {
          tsc: 'bin/tsc',
        },
      }),
    );
    fs.writeFileSync(path.join(binDir, 'tsc'), '#!/usr/bin/env node\n');
    fs.writeFileSync(
      path.join(libDir, 'typescript.js'),
      `module.exports = { version: ${JSON.stringify(version)} };\n`,
    );

    return path.join(packagePath, 'package.json');
  }

  beforeEach(() => {
    compiler = {
      options: {
        context,
      },
    } as rspack.Compiler;
  });
  afterEach(() => {
    rs.resetModules();
    for (const tempDir of tempDirs.splice(0)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it.each([
    [undefined, configuration],
    [{}, configuration],
    [{ memoryLimit: 512 }, { ...configuration, memoryLimit: 512 }],
    [
      { configFile: 'tsconfig.another.json' },
      {
        ...configuration,
        configFile: path.normalize(path.resolve(context, 'tsconfig.another.json')),
      },
    ],
    [{ build: true }, { ...configuration, build: true, mode: 'write-tsbuildinfo' }],
    [{ mode: 'readonly' }, { ...configuration, mode: 'readonly' }],
    [{ mode: 'write-tsbuildinfo' }, { ...configuration, mode: 'write-tsbuildinfo' }],
    [{ mode: 'write-dts' }, { ...configuration, mode: 'write-dts' }],
    [{ mode: 'write-references' }, { ...configuration, mode: 'write-references' }],
    [
      { configOverwrite: { compilerOptions: { strict: true }, include: ['src'] } },
      {
        ...configuration,
        configOverwrite: {
          compilerOptions: {
            strict: true,
          },
          include: ['src'],
        },
      },
    ],
    [{ diagnosticOptions: {} }, configuration],
    [
      { diagnosticOptions: { syntactic: true, semantic: false } },
      {
        ...configuration,
        diagnosticOptions: { semantic: false, syntactic: true, declaration: false, global: false },
      },
    ],
    [{ profile: true }, { ...configuration, profile: true }],
  ])('creates configuration from options %p', async (options, expectedConfig) => {
    const { createTypeScriptWorkerConfig } =
      await import('src/typescript/type-script-worker-config');
    const config = createTypeScriptWorkerConfig(compiler, options as TypeScriptWorkerOptions);

    expect(config).toEqual(expectedConfig);
  });

  it.each([
    ['6.0.3', true, false],
    ['7.0.2', false, true],
  ] as const)(
    'ignores the removed tsgo option with TypeScript %s',
    async (version, tsgo, useNativeChecker) => {
      const { createTypeScriptWorkerConfig } =
        await import('src/typescript/type-script-worker-config');
      const resolveRoot = createResolveRoot();
      createTypeScriptPackage(version, resolveRoot);
      const legacyOptions = { resolveRoot, tsgo };

      expect(createTypeScriptWorkerConfig(compiler, legacyOptions).useNativeChecker).toBe(
        useNativeChecker,
      );
    },
  );

  it('uses resolveRoot to resolve the default TypeScript package', async () => {
    const resolveRoot = createResolveRoot();
    createTypeScriptPackage('6.1.0', resolveRoot);
    const typescriptPath = require.resolve('typescript', { paths: [resolveRoot] });
    const { createTypeScriptWorkerConfig } =
      await import('src/typescript/type-script-worker-config');

    expect(
      createTypeScriptWorkerConfig(compiler, {
        resolveRoot,
      }),
    ).toEqual({
      ...configuration,
      resolveRoot,
      typescriptPath,
    });
  });

  it('uses resolveRoot when detecting the default TypeScript Go package', async () => {
    const resolveRoot = createResolveRoot();
    createTypeScriptPackage('7.1.0', resolveRoot);
    const packageJsonPath = require.resolve('typescript/package.json', {
      paths: [resolveRoot],
    });
    const { createTypeScriptWorkerConfig } =
      await import('src/typescript/type-script-worker-config');

    expect(
      createTypeScriptWorkerConfig(compiler, {
        resolveRoot,
      }),
    ).toEqual({
      ...configuration,
      resolveRoot,
      useNativeChecker: true,
      typescriptPath: packageJsonPath,
    });
  });

  it('prefers typescriptPath over resolveRoot', async () => {
    const resolveRoot = createResolveRoot();
    createTypeScriptPackage('7.1.0', resolveRoot);
    const packageJsonPath = createTypeScriptPackage('7.2.0');
    const { createTypeScriptWorkerConfig } =
      await import('src/typescript/type-script-worker-config');

    expect(
      createTypeScriptWorkerConfig(compiler, {
        resolveRoot,
        typescriptPath: packageJsonPath,
      }),
    ).toEqual({
      ...configuration,
      resolveRoot,
      useNativeChecker: true,
      typescriptPath: packageJsonPath,
    });
  });

  it('selects the native checker for a custom TypeScript 7 package', async () => {
    const packageJsonPath = createTypeScriptPackage('7.1.0');
    const { createTypeScriptWorkerConfig } =
      await import('src/typescript/type-script-worker-config');

    expect(
      createTypeScriptWorkerConfig(compiler, {
        typescriptPath: packageJsonPath,
      }),
    ).toEqual({
      ...configuration,
      useNativeChecker: true,
      typescriptPath: packageJsonPath,
    });
  });

  it.each([
    ['tsrs', '7.1.0', true],
    ['tsrs', '0.25.0-ts7.1.0-beta', false],
    ['another-checker', '7.1.0', false],
  ])('detects a native checker in %s %s: %s', async (name, version, useNativeChecker) => {
    const typescriptPath = createTypeScriptPackage(version, undefined, name);
    const { createTypeScriptWorkerConfig } =
      await import('src/typescript/type-script-worker-config');

    expect(createTypeScriptWorkerConfig(compiler, { typescriptPath })).toEqual({
      ...configuration,
      useNativeChecker,
      typescriptPath,
    });
  });

  it('uses a custom JavaScript entry even when resolveRoot contains TypeScript 7', async () => {
    const { createTypeScriptWorkerConfig } =
      await import('src/typescript/type-script-worker-config');
    const resolveRoot = createResolveRoot();
    createTypeScriptPackage('7.0.2', resolveRoot);
    const typescriptPath = require.resolve('typescript');

    expect(createTypeScriptWorkerConfig(compiler, { resolveRoot, typescriptPath })).toEqual({
      ...configuration,
      resolveRoot,
      typescriptPath,
    });
  });
});
