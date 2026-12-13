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
      frame = codeFrameColumns(source, issue.location, {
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
