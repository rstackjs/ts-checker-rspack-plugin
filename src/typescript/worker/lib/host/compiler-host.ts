import type * as ts from 'typescript';

import { system } from '../system.js';
import { typescript } from '../typescript.js';

export function createCompilerHost(parsedConfig: ts.ParsedCommandLine): ts.CompilerHost {
  const baseCompilerHost = typescript.createCompilerHost(parsedConfig.options);

  return {
    ...baseCompilerHost,
    fileExists: system.fileExists,
    readFile: system.readFile,
    directoryExists: system.directoryExists,
    getDirectories: system.getDirectories,
    realpath: system.realpath,
  };
}
