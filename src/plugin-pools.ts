import * as os from 'node:os';

import type { Pool } from './utils/async/pool.js';
import { createPool } from './utils/async/pool.js';

const issuesPool: Pool = createPool(Math.max(1, os.cpus().length));
const dependenciesPool: Pool = createPool(Math.max(1, os.cpus().length));

export { issuesPool, dependenciesPool };
