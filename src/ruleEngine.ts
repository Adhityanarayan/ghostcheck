import * as vscode from 'vscode';
import { RiskSeverity } from './riskPatterns';

type TypeScriptModule = typeof import('typescript');

function tryGetTypeScript(): TypeScriptModule | null {
  try {
    // Optional runtime dependency. If it's not bundled in the VSIX, fall back gracefully.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('typescript') as TypeScriptModule;
  } catch {
    return null;
  }
}

export interface AstRiskRule {
  id: string;
  description: string;
  severity: RiskSeverity;
  /**
   * Return true if this node should be flagged and optionally
   * a narrower range than the whole node.
   */
  match(node: import('typescript').Node, document: vscode.TextDocument): { range?: vscode.Range } | null;
}

export function getTsAst(document: vscode.TextDocument): import('typescript').SourceFile | null {
  const languageId = document.languageId;
  if (languageId !== 'javascript' && languageId !== 'typescript' && languageId !== 'javascriptreact' && languageId !== 'typescriptreact') {
    return null;
  }
	const ts = tryGetTypeScript();
	if (!ts) {
		return null;
	}
  const sourceText = document.getText();
  return ts.createSourceFile(document.fileName, sourceText, ts.ScriptTarget.Latest, true);
}

export function nodeRange(node: import('typescript').Node, document: vscode.TextDocument): vscode.Range {
  const start = document.positionAt(node.getStart());
  const end = document.positionAt(node.getEnd());
  return new vscode.Range(start, end);
}

export const astRules: AstRiskRule[] = [];
