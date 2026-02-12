import * as vscode from 'vscode';
import * as ts from 'typescript';
import { RiskSeverity } from './riskPatterns';

export interface AstRiskRule {
  id: string;
  description: string;
  severity: RiskSeverity;
  /**
   * Return true if this node should be flagged and optionally
   * a narrower range than the whole node.
   */
  match(node: ts.Node, document: vscode.TextDocument): { range?: vscode.Range } | null;
}

export function getTsAst(document: vscode.TextDocument): ts.SourceFile | null {
  const languageId = document.languageId;
  if (languageId !== 'javascript' && languageId !== 'typescript' && languageId !== 'javascriptreact' && languageId !== 'typescriptreact') {
    return null;
  }
  const sourceText = document.getText();
  return ts.createSourceFile(document.fileName, sourceText, ts.ScriptTarget.Latest, true);
}

export function nodeRange(node: ts.Node, document: vscode.TextDocument): vscode.Range {
  const start = document.positionAt(node.getStart());
  const end = document.positionAt(node.getEnd());
  return new vscode.Range(start, end);
}

export const astRules: AstRiskRule[] = [
  {
    id: 'ts-eval-call',
    description: 'Use of eval() can be unsafe',
    severity: 'high',
    match(node, document) {
      if (!ts.isCallExpression(node)) {
        return null;
      }
      const expr = node.expression;
      if (ts.isIdentifier(expr) && expr.text === 'eval') {
        return { range: nodeRange(expr, document) };
      }
      return null;
    },
  },
  {
    id: 'ts-new-function',
    description: 'Use of new Function() can be unsafe',
    severity: 'high',
    match(node, document) {
      if (!ts.isNewExpression(node)) {
        return null;
      }
      const expr = node.expression;
      if (ts.isIdentifier(expr) && expr.text === 'Function') {
        return { range: nodeRange(expr, document) };
      }
      return null;
    },
  },
  {
    id: 'ts-child-process-exec',
    description: 'Use of child_process.exec may allow command injection',
    severity: 'high',
    match(node, document) {
      if (!ts.isCallExpression(node)) {
        return null;
      }
      const expr = node.expression;
      if (ts.isPropertyAccessExpression(expr)) {
        const obj = expr.expression;
        const name = expr.name.text;
        if (ts.isIdentifier(obj) && obj.text === 'child_process' && (name === 'exec' || name === 'execSync')) {
          return { range: nodeRange(expr.name, document) };
        }
      }
      return null;
    },
  },
  {
    id: 'ts-inner-html',
    description: 'Assigning to innerHTML can lead to XSS',
    severity: 'high',
    match(node, document) {
      if (!ts.isBinaryExpression(node)) {
        return null;
      }
      if (node.operatorToken.kind !== ts.SyntaxKind.EqualsToken) {
        return null;
      }
      const left = node.left;
      if (ts.isPropertyAccessExpression(left) && left.name.text === 'innerHTML') {
        return { range: nodeRange(left.name, document) };
      }
      return null;
    },
  },
];
