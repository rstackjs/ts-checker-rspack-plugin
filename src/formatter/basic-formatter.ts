import { styleText } from 'node:util';

import type { Formatter } from './formatter.js';

function createBasicFormatter(): Formatter {
  return function basicFormatter(issue) {
    return styleText('gray', issue.code + ': ') + issue.message;
  };
}

export { createBasicFormatter };
