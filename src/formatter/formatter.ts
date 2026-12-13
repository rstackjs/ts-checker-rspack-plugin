import type { Issue } from '../issue/index.js';

type Formatter = (issue: Issue) => string;
type FormatterPathType = 'relative' | 'absolute';

export type { Formatter, FormatterPathType };
