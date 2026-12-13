import { getRpcWorkerData } from '../../../rpc/index.js';
import type { TypeScriptWorkerConfig } from '../../type-script-worker-config.js';

export const config = getRpcWorkerData() as TypeScriptWorkerConfig;
