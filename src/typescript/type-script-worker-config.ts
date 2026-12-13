import path from 'node:path';

import type * as rspack from '@rspack/core';

import type { TypeScriptConfigOverwrite } from './type-script-config-overwrite.js';
import type { TypeScriptDiagnosticsOptions } from './type-script-diagnostics-options.js';
import { getTypeScriptGoVersion } from './type-script-go-package.js';
import type { TypeScriptWorkerOptions } from './type-script-worker-options.js';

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
  useNativeChecker: boolean;
}

type TypeScriptRuntimeConfig = Pick<TypeScriptWorkerConfig, 'typescriptPath' | 'useNativeChecker'>;

function resolveModule(request: string, resolveRoot?: string): string {
  return resolveRoot
    ? require.resolve(request, { paths: [resolveRoot] })
    : require.resolve(request);
}

function resolveTypeScriptRuntimeConfig({
  typescriptPath,
  resolveRoot,
}: TypeScriptWorkerOptions): TypeScriptRuntimeConfig {
  let packageJsonPath = typescriptPath;
  if (!packageJsonPath) {
    try {
      packageJsonPath = resolveModule('typescript/package.json', resolveRoot);
    } catch {
      // The JavaScript entry may still be resolvable.
    }
  }

  if (packageJsonPath && getTypeScriptGoVersion(packageJsonPath)) {
    return { typescriptPath: packageJsonPath, useNativeChecker: true };
  }

  return {
    typescriptPath: typescriptPath || resolveModule('typescript', resolveRoot),
    useNativeChecker: false,
  };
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
