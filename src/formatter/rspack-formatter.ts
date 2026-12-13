import os from 'node:os';
import path from 'node:path';
import { styleText } from 'node:util';

import { formatIssueLocation } from '../issue/index.js';
import { forwardSlash } from '../utils/path/forward-slash.js';
import { relativeToContext } from '../utils/path/relative-to-context.js';

import type { Formatter, FormatterPathType } from './formatter.js';

function createRspackFormatter(formatter: Formatter, pathType: FormatterPathType): Formatter {
  // mimics Rspack error formatter
  return function rspackFormatter(issue) {
    const color = issue.severity === 'warning' ? 'yellow' : 'red';
    const severity = styleText('bold', styleText(color, issue.severity.toUpperCase()));

    if (issue.file) {
      let location = styleText(
        'bold',
        pathType === 'absolute'
          ? forwardSlash(path.resolve(issue.file))
          : relativeToContext(issue.file, process.cwd()),
      );
      if (issue.location) {
        location += `:${styleText('bold', styleText('green', formatIssueLocation(issue.location)))}`;
      }

      return [`${severity} in ${location}`, formatter(issue), ''].join(os.EOL);
    } else {
      return [`${severity} in ` + formatter(issue), ''].join(os.EOL);
    }
  };
}

export { createRspackFormatter };
