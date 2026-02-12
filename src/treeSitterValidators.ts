import * as vscode from 'vscode';
import { RiskSeverity } from './riskPatterns';
import { TriggerMatch } from './hybridRules';

export interface TreeSitterValidatorContext {
  document: vscode.TextDocument;
  triggerMatches: TriggerMatch[];
  range: vscode.Range;
  tree: unknown;
}

export interface TreeSitterValidatorRule {
  id: string;
  dependsOn: string;
  description: string;
  severity: RiskSeverity;
  validate: (ctx: TreeSitterValidatorContext) => vscode.Range[];
}

export const treeSitterValidators: TreeSitterValidatorRule[] = [];
