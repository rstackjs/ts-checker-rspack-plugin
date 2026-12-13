import type * as ts from 'typescript';

import { requireModule } from '../../../utils/module.js';
import { config } from './worker-config.js';

export const typescript: typeof ts = requireModule(config.typescriptPath);
