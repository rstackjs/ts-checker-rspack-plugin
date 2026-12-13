import path from 'node:path';

import { forwardSlash } from './forward-slash.js';

function relativeToContext(file: string, context: string) {
  let fileInContext = forwardSlash(path.relative(context, file));
  if (!fileInContext.startsWith('../')) {
    fileInContext = './' + fileInContext;
  }

  return fileInContext;
}

export { relativeToContext };
