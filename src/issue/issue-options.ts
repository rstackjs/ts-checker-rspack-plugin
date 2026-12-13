import type { IssueMatch } from './issue-match.js';
import type { IssuePredicate } from './issue-predicate.js';
import type { IssueDefaultSeverity } from './issue-severity.js';

type IssuePredicateOption = IssuePredicate | IssueMatch | (IssuePredicate | IssueMatch)[];

interface IssueOptions {
  include?: IssuePredicateOption;
  exclude?: IssuePredicateOption;
  defaultSeverity?: IssueDefaultSeverity;
}

export type { IssueOptions, IssuePredicateOption };
