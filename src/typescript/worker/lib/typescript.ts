import type * as ts from 'typescript';

import { config } from './worker-config.js';

// eslint-disable-next-line
export const typescript: typeof ts = require(config.typescriptPath);
