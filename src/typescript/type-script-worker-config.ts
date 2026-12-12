import path from 'node:path';

import type * as rspack from '@rspack/core';

import type { TypeScriptConfigOverwrite } from './type-script-config-overwrite';
import type { TypeScriptDiagnosticsOptions } from './type-script-diagnostics-options';
import { TYPESCRIPT_GO_REQUIREMENT } from './type-script-go-constants';
import { getTypeScriptGoVersion } from './type-script-go-package';
import type { TypeScriptWorkerOptions } from './type-script-worker-options';

interface TypeScriptWorkerConfig {
  enabled: boolean;
  memoryLimit: number;
  configFile: string;
  configOverwrite: TypeScriptConfigOverwrite;
  build: boolean;
  context: string;
  mode: 'readonly' | 'write-dts' | 'write-tsbuildinfo' | 'write-references';
  diagnosticOptions: TypeScriptDiagnosticsOptions;
  profile: boolean;
  resolveRoot?: string;
  typescriptPath: string;
  tsgo?: boolean;
}

type TypeScriptRuntimeConfig = Pick<TypeScriptWorkerConfig, 'typescriptPath' | 'tsgo'>;

function resolveModule(request: string, resolveRoot?: string): string {
  return resolveRoot
    ? require.resolve(request, { paths: [resolveRoot] })
    : require.resolve(request);
}

function resolveTypeScriptRuntimeConfig({
  typescriptPath,
  tsgo,
  resolveRoot,
}: Exclude<TypeScriptWorkerOptions, boolean>): TypeScriptRuntimeConfig {
  if (tsgo !== false) {
    let packageJsonPath = typescriptPath;
    if (!packageJsonPath) {
      try {
        packageJsonPath = resolveModule('typescript/package.json', resolveRoot);
      } catch {
        // The JavaScript entry may still be resolvable.
      }
    }

    if (packageJsonPath && getTypeScriptGoVersion(packageJsonPath)) {
      return { typescriptPath: packageJsonPath, tsgo: true };
    }

    if (tsgo) {
      const hint = typescriptPath
        ? ' `typescript.typescriptPath` must be an absolute path to `typescript/package.json`.'
        : '';
      throw new Error(TYPESCRIPT_GO_REQUIREMENT + hint);
    }
  }

  return { typescriptPath: typescriptPath || resolveModule('typescript', resolveRoot) };
}

function createTypeScriptWorkerConfig(
  compiler: rspack.Compiler,
  options: TypeScriptWorkerOptions | undefined,
): TypeScriptWorkerConfig {
  let configFile =
    typeof options === 'object' ? options.configFile || 'tsconfig.json' : 'tsconfig.json';

  // ensure that `configFile` is an absolute normalized path
  configFile = path.normalize(
    path.isAbsolute(configFile)
      ? configFile
      : path.resolve(compiler.options.context || process.cwd(), configFile),
  );

  const optionsAsObject: Exclude<TypeScriptWorkerOptions, boolean> =
    typeof options === 'object' ? options : {};
  const resolveRoot = optionsAsObject.resolveRoot
    ? path.isAbsolute(optionsAsObject.resolveRoot)
      ? optionsAsObject.resolveRoot
      : path.resolve(compiler.options.context || process.cwd(), optionsAsObject.resolveRoot)
    : undefined;
  const normalizedOptions = {
    ...optionsAsObject,
    ...(resolveRoot ? { resolveRoot } : {}),
  };
  const typescriptRuntimeConfig = resolveTypeScriptRuntimeConfig(normalizedOptions);

  return {
    enabled: Boolean(options) || options === undefined,
    memoryLimit: 8192,
    build: false,
    mode: optionsAsObject.build ? 'write-tsbuildinfo' : 'readonly',
    profile: false,
    ...normalizedOptions,
    ...typescriptRuntimeConfig,
    configFile: configFile,
    configOverwrite: normalizedOptions.configOverwrite || {},
    context: normalizedOptions.context || path.dirname(configFile),
    diagnosticOptions: {
      syntactic: false, // by default they are reported by the loader
      semantic: true,
      declaration: false,
      global: false,
      ...(normalizedOptions.diagnosticOptions || {}),
    },
  };
}

export { createTypeScriptWorkerConfig };

export type { TypeScriptWorkerConfig };
