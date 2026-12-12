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
    enabled: true,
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
  };
  const tempDirs: string[] = [];

  function createResolveRoot() {
    const resolveRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ts-checker-resolve-root-'));

    tempDirs.push(resolveRoot);

    return resolveRoot;
  }

  function createTypeScriptPackage(version: string, resolveRoot?: string) {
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
        name: 'typescript',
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
    [true, configuration],
    [false, { ...configuration, enabled: false }],
    [{ enabled: false }, { ...configuration, enabled: false }],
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

  it('requires TypeScript 7 when tsgo is explicitly enabled', async () => {
    const { createTypeScriptWorkerConfig } =
      await import('src/typescript/type-script-worker-config');
    const resolveRoot = createResolveRoot();
    createTypeScriptPackage('6.0.3', resolveRoot);
    expect(() => createTypeScriptWorkerConfig(compiler, { tsgo: true, resolveRoot })).toThrowError(
      '`typescript.tsgo` requires `typescript` >= 7.0.0.',
    );
  });

  it('rejects invalid custom paths when tsgo is explicitly enabled', async () => {
    const { createTypeScriptWorkerConfig } =
      await import('src/typescript/type-script-worker-config');
    const resolveRoot = createResolveRoot();
    createTypeScriptPackage('7.0.2', resolveRoot);
    const otherPackage = createTypeScriptPackage('7.0.2');
    fs.writeFileSync(otherPackage, JSON.stringify({ name: 'other', version: '7.0.2' }));
    for (const typescriptPath of [
      'typescript/package.json',
      require.resolve('typescript'),
      path.join(resolveRoot, 'missing', 'package.json'),
      createTypeScriptPackage('6.0.3'),
      otherPackage,
    ]) {
      expect(() =>
        createTypeScriptWorkerConfig(compiler, { tsgo: true, resolveRoot, typescriptPath }),
      ).toThrowError(
        '`typescript.typescriptPath` must be an absolute path to `typescript/package.json`.',
      );
    }
  });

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
      tsgo: true,
      typescriptPath: packageJsonPath,
    });
    expect(createTypeScriptWorkerConfig(compiler, { resolveRoot, tsgo: false })).toEqual({
      ...configuration,
      resolveRoot,
      tsgo: false,
      typescriptPath: require.resolve('typescript', { paths: [resolveRoot] }),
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
      tsgo: true,
      typescriptPath: packageJsonPath,
    });
  });

  it('infers tsgo when typescriptPath points to supported TypeScript package', async () => {
    const packageJsonPath = createTypeScriptPackage('7.1.0');
    const { createTypeScriptWorkerConfig } =
      await import('src/typescript/type-script-worker-config');

    expect(
      createTypeScriptWorkerConfig(compiler, {
        typescriptPath: packageJsonPath,
      }),
    ).toEqual({
      ...configuration,
      tsgo: true,
      typescriptPath: packageJsonPath,
    });
  });

  it('uses configured TypeScript package path when tsgo is explicitly enabled', async () => {
    const packageJsonPath = createTypeScriptPackage('7.1.0');
    const { createTypeScriptWorkerConfig } =
      await import('src/typescript/type-script-worker-config');

    expect(
      createTypeScriptWorkerConfig(compiler, {
        tsgo: true,
        typescriptPath: packageJsonPath,
      }),
    ).toEqual({
      ...configuration,
      tsgo: true,
      typescriptPath: packageJsonPath,
    });
  });

  it('does not infer tsgo from configured TypeScript package path when tsgo is disabled', async () => {
    const packageJsonPath = createTypeScriptPackage('7.1.0');
    const { createTypeScriptWorkerConfig } =
      await import('src/typescript/type-script-worker-config');

    expect(
      createTypeScriptWorkerConfig(compiler, {
        tsgo: false,
        typescriptPath: packageJsonPath,
      }),
    ).toEqual({
      ...configuration,
      tsgo: false,
      typescriptPath: packageJsonPath,
    });
  });
});
