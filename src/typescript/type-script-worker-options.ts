import type { TypeScriptConfigOverwrite } from './type-script-config-overwrite.js';
import type { TypeScriptDiagnosticsOptions } from './type-script-diagnostics-options.js';

type TypeScriptWorkerOptions = {
  memoryLimit?: number;
  configFile?: string;
  configOverwrite?: TypeScriptConfigOverwrite;
  context?: string;
  build?: boolean;
  mode?: 'readonly' | 'write-tsbuildinfo' | 'write-dts' | 'write-references';
  diagnosticOptions?: Partial<TypeScriptDiagnosticsOptions>;
  profile?: boolean;
  resolveRoot?: string;
  typescriptPath?: string;
};

export type { TypeScriptWorkerOptions };
