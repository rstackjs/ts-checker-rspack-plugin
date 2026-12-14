import os from 'node:os';

import { codeFrameColumns } from '@babel/code-frame';
import fs from 'node:fs';

import { createBasicFormatter } from './basic-formatter.js';
import type { Formatter } from './formatter.js';
import type { BabelCodeFrameOptions } from './types/babel__code-frame.js';

function createCodeFrameFormatter(options?: BabelCodeFrameOptions): Formatter {
  const basicFormatter = createBasicFormatter();

  return function codeFrameFormatter(issue) {
    const source = issue.file && fs.existsSync(issue.file) && fs.readFileSync(issue.file, 'utf-8');

    let frame = '';
    if (source && issue.location) {
      const { start, end } = issue.location;
      // Babel 8 uses zero-based columns, while issue columns are one-based.
      const location = {
        start: { line: start.line, column: start.column - 1 },
        end: end && { line: end.line, column: end.column - 1 },
      };
      frame = codeFrameColumns(source, location, {
        highlightCode: true,
        ...(options || {}),
      })
        .split('\n')
        .map((line) => '  ' + line)
        .join(os.EOL);
    }

    const lines = [basicFormatter(issue)];
    if (frame) {
      lines.push(frame);
    }

    return lines.join(os.EOL);
  };
}

export { createCodeFrameFormatter };

export type { BabelCodeFrameOptions };
