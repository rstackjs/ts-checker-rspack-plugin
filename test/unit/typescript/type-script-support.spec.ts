import os from 'node:os';
import fs from 'node:fs';
import path from 'node:path';
import type { TypeScriptWorkerConfig } from 'src/typescript/type-script-worker-config';

describe('typescript/type-script-support', () => {
  let configuration: TypeScriptWorkerConfig;
  const tempDirs: string[] = [];
  const tsgoRequirementMessage = '`typescript.tsgo` requires `typescript` >= 7.0.0.';

  function createTypeScriptPackage(version: string) {
    const packagePath = fs.mkdtempSync(path.join(os.tmpdir(), 'ts-checker-typescript-support-'));
    const libDir = path.join(packagePath, 'lib');
    const nativeTscPath = path.join(libDir, 'tsc');

    tempDirs.push(packagePath);
    fs.mkdirSync(libDir, { recursive: true });
    fs.writeFileSync(
      path.join(packagePath, 'package.json'),
      JSON.stringify({
        name: 'typescript',
        version,
        bin: {
          tsc: 'bin/tsc',
        },
      }),
    );
    fs.writeFileSync(
      path.join(libDir, 'getExePath.js'),
      "module.exports = function getExePath() { return require('./nativeTscPath.json'); };\n",
    );
    fs.writeFileSync(path.join(libDir, 'nativeTscPath.json'), JSON.stringify(nativeTscPath));
    fs.writeFileSync(nativeTscPath, '#!/usr/bin/env node\n');
    fs.chmodSync(nativeTscPath, 0o755);

    return path.join(packagePath, 'package.json');
  }

  beforeEach(() => {
    rs.resetModules();

    configuration = {
      configFile: './tsconfig.json',
      configOverwrite: {},
      context: '.',
      build: false,
      mode: 'readonly',
      diagnosticOptions: {
        declaration: false,
        global: true,
        semantic: true,
        syntactic: false,
      },
      enabled: true,
      memoryLimit: 8192,
      profile: false,
      typescriptPath: require.resolve('typescript'),
    };
  });

  afterEach(() => {
    for (const tempDir of tempDirs.splice(0)) {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('throws error if typescript is not installed', async () => {
    const { assertTypeScriptSupport } = await import('src/typescript/type-script-support');

    expect(() =>
      assertTypeScriptSupport({
        ...configuration,
        typescriptPath: 'typescript-404',
      }),
    ).toThrowError(
      'When you use TsCheckerRspackPlugin with typescript reporter enabled, you must install `typescript` package.',
    );
  });

  it('throws error if there is no tsconfig.json file', async () => {
    rs.mock('typescript', () => ({ version: '5.8.2' }));

    const existsSyncSpy = rs.spyOn(fs, 'existsSync').mockImplementation(() => false);

    const { assertTypeScriptSupport } = await import('src/typescript/type-script-support');

    try {
      expect(() => assertTypeScriptSupport(configuration)).toThrowError(
        [
          `Cannot find the "./tsconfig.json" file.`,
          `Please check Rspack and TsCheckerRspackPlugin configuration.`,
          `Possible errors:`,
          '  - wrong `context` directory in Rspack configuration (if `configFile` is not set or is a relative path in the fork plugin configuration)',
          '  - wrong `typescript.configFile` path in the plugin configuration (should be a relative or absolute path)',
        ].join(os.EOL),
      );
    } finally {
      existsSyncSpy.mockRestore();
    }
  });

  it('supports TypeScript package with native executable for tsgo', async () => {
    const packageJsonPath = createTypeScriptPackage('7.1.0');
    const { assertTypeScriptGoExecutable, assertTypeScriptSupport } =
      await import('src/typescript/type-script-support');
    const config = {
      ...configuration,
      typescriptPath: packageJsonPath,
      tsgo: true,
    };

    expect(() => assertTypeScriptSupport(config)).not.toThrow();
    await expect(assertTypeScriptGoExecutable(config)).resolves.toBeUndefined();
  });

  it('throws error if a package.json path is used without tsgo', async () => {
    const packageJsonPath = createTypeScriptPackage('7.1.0');
    const { assertTypeScriptSupport } = await import('src/typescript/type-script-support');

    expect(() =>
      assertTypeScriptSupport({
        ...configuration,
        typescriptPath: packageJsonPath,
        tsgo: false,
      }),
    ).toThrowError(
      "When you use TsCheckerRspackPlugin without `typescript.tsgo`, `typescript.typescriptPath` should point to a path like `require.resolve('typescript')`.",
    );
  });

  it('reports a missing executable resolver for a TypeScript 7 package', async () => {
    const typescriptPath = createTypeScriptPackage('7.0.2');
    fs.unlinkSync(path.join(path.dirname(typescriptPath), 'lib/getExePath.js'));
    const { assertTypeScriptSupport } = await import('src/typescript/type-script-support');

    expect(() =>
      assertTypeScriptSupport({ ...configuration, typescriptPath, tsgo: true }),
    ).toThrowError(tsgoRequirementMessage);
  });

  it('reports a missing native TypeScript executable', async () => {
    const typescriptPath = createTypeScriptPackage('7.0.2');
    fs.unlinkSync(path.join(path.dirname(typescriptPath), 'lib/tsc'));
    const { assertTypeScriptGoExecutable } = await import('src/typescript/type-script-support');

    await expect(
      assertTypeScriptGoExecutable({ ...configuration, typescriptPath, tsgo: true }),
    ).rejects.toThrowError(
      [
        tsgoRequirementMessage,
        'Failed to resolve the native TypeScript executable: Executable not found',
      ].join(os.EOL),
    );
  });
});
