interface IssuePosition {
  /** 1-based line number. */
  line: number;
  /** 1-based column number. */
  column: number;
}

function compareIssuePositions(positionA?: IssuePosition, positionB?: IssuePosition) {
  if (positionA === positionB) {
    return 0;
  }

  if (!positionA) {
    return -1;
  }

  if (!positionB) {
    return 1;
  }

  return (
    Math.sign(positionA.line - positionB.line) || Math.sign(positionA.column - positionB.column)
  );
}

export { compareIssuePositions };

export type { IssuePosition };
