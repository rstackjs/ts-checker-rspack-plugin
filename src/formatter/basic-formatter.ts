import pc from 'picocolors';

import type { Formatter } from './formatter.js';

function createBasicFormatter(): Formatter {
  return function basicFormatter(issue) {
    return pc.gray(issue.code + ': ') + issue.message;
  };
}

export { createBasicFormatter };
