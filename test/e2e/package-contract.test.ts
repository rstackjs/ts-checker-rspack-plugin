import { exec, execFile } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

import { expect, test } from 'rstack/test';

const execFileAsync = promisify(execFile);
const execAsync = promisify(exec);

interface CommandFailure extends Error {
  stderr?: string;
  stdout?: string;
}

function execPnpm(args: string[], cwd: string) {
  return execPnpmWithCli(args, cwd, process.env.npm_execpath || null);
}

function execPnpmWithCli(args: string[], cwd: string, pnpmCli: string | null) {
  if (pnpmCli && /\.[cm]?js$/i.test(pnpmCli)) {
    return execFileAsync(process.execPath, [pnpmCli, ...args], { cwd });
  }

  if (pnpmCli && (process.platform !== 'win32' || pnpmCli.endsWith('.exe'))) {
    return execFileAsync(pnpmCli, args, { cwd });
  }

  if (process.platform === 'win32') {
    const command = ['pnpm', ...args.map(quoteWindowsCommandArgument)].join(' ');
    return execAsync(command, {
      cwd,
      shell: process.env.ComSpec || 'cmd.exe',
    });
  }

  return execFileAsync('pnpm', args, { cwd });
}

function quoteWindowsCommandArgument(argument: string): string {
  if (/[\0\r\n"%!]/.test(argument)) {
    throw new Error(`Unsupported character in pnpm argument: ${JSON.stringify(argument)}`);
  }

  return `"${argument}"`;
}

test('supports ESM, CommonJS and type checking in a consumer of the packed plugin', async () => {
  const packageRoot = process.cwd();
  const temporaryDirectory = await realpath(
    await mkdtemp(join(tmpdir(), 'ts-checker package contract-')),
  );
  const packDirectory = join(temporaryDirectory, 'pack');
  const consumerDirectory = join(temporaryDirectory, 'consumer');

  await mkdir(packDirectory);
  await mkdir(consumerDirectory);

  try {
    await expect(
      execPnpmWithCli(['--dir', temporaryDirectory, '--version'], packageRoot, null),
    ).resolves.toBeDefined();

    await execPnpm(['pack', '--pack-destination', packDirectory], packageRoot);
    const tarballName = (await readdir(packDirectory)).find((file) => file.endsWith('.tgz'));
    expect(tarballName).toBeTruthy();

    await writeFile(
      join(consumerDirectory, 'package.json'),
      JSON.stringify({
        name: 'ts-checker-package-contract-consumer',
        private: true,
        type: 'module',
        dependencies: {
          '@rspack/core': '2.1.4',
          'ts-checker-rspack-plugin': `file:${join(packDirectory, tarballName!)}`,
          typescript: '6.0.3',
        },
      }),
    );
    await writeFile(
      join(consumerDirectory, 'tsconfig.json'),
      JSON.stringify({
        compilerOptions: {
          module: 'Node16',
          moduleResolution: 'Node16',
          noEmit: true,
          skipLibCheck: true,
          strict: true,
          target: 'ES2020',
        },
        include: ['rspack.config.ts'],
      }),
    );
    await writeFile(
      join(consumerDirectory, 'rspack.config.ts'),
      [
        "import type { Configuration } from '@rspack/core';",
        "import { TsCheckerRspackPlugin } from 'ts-checker-rspack-plugin';",
        '',
        'const config: Configuration = {',
        '  plugins: [',
        '    new TsCheckerRspackPlugin({',
        "      async: 'invalid',",
        '    }),',
        '  ],',
        '};',
        '',
        'export default config;',
        '',
      ].join('\n'),
    );

    await execPnpm(['install', '--prefer-offline', '--ignore-workspace'], consumerDirectory);

    await execFileAsync(
      process.execPath,
      [
        '--input-type=commonjs',
        '--eval',
        "const { TsCheckerRspackPlugin } = require('ts-checker-rspack-plugin'); new TsCheckerRspackPlugin();",
      ],
      { cwd: consumerDirectory },
    );

    await copyFile(
      join(packageRoot, 'test/e2e/fixtures/package-runtime.mjs'),
      join(consumerDirectory, 'package-runtime.mjs'),
    );
    await execFileAsync(process.execPath, ['package-runtime.mjs'], {
      cwd: consumerDirectory,
      timeout: 30_000,
    });

    let typeCheckFailure: CommandFailure | undefined;
    try {
      await execPnpm(['exec', 'tsc', '--noEmit'], consumerDirectory);
    } catch (error) {
      typeCheckFailure = error as CommandFailure;
    }

    expect(typeCheckFailure).toBeDefined();
    expect(`${typeCheckFailure?.stdout || ''}\n${typeCheckFailure?.stderr || ''}`).toContain(
      "Type 'string' is not assignable to type 'boolean | undefined'.",
    );

    await writeFile(
      join(consumerDirectory, 'rspack.config.ts'),
      [
        "import type { Configuration } from '@rspack/core';",
        "import { TsCheckerRspackPlugin } from 'ts-checker-rspack-plugin';",
        '',
        'const config: Configuration = {',
        '  plugins: [new TsCheckerRspackPlugin({ async: true })],',
        '};',
        '',
        'export default config;',
        '',
      ].join('\n'),
    );
    await expect(execPnpm(['exec', 'tsc', '--noEmit'], consumerDirectory)).resolves.toBeDefined();
  } finally {
    await rm(temporaryDirectory, { force: true, recursive: true });
  }
}, 60_000);
