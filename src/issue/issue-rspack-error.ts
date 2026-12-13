import path from 'node:path';
import type { FormatterPathType } from '../formatter/index.js';
import { forwardSlash } from '../utils/path/forward-slash.js';
import { relativeToContext } from '../utils/path/relative-to-context.js';

import type { Issue } from './issue.js';
import { formatIssueLocation } from './issue-location.js';

class IssueRspackError extends Error {
  readonly hideStack = true;

  file?: string;

  constructor(
    message: string,
    pathType: FormatterPathType,
    readonly issue: Issue,
  ) {
    super(message);

    // to display issue location using `loc` property, Rspack requires `error.module` which
    // should be a NormalModule instance.
    // to avoid such a dependency, we do a workaround - error.file will contain formatted location instead
    if (issue.file) {
      this.file =
        pathType === 'absolute'
          ? forwardSlash(path.resolve(issue.file))
          : relativeToContext(issue.file, process.cwd());

      if (issue.location) {
        this.file += `:${formatIssueLocation(issue.location)}`;
      }
    }

    Error.captureStackTrace(this, this.constructor);
  }
}

export { IssueRspackError };
