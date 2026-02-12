import * as vscode from 'vscode';
import { RiskPattern } from './riskPatterns';
import { getTsAst } from './ruleEngine';
import { astValidators, TriggerMatch, triggerRules } from './hybridRules';
import { tryParseWithTreeSitter } from './treeSitter';
import { treeSitterValidators } from './treeSitterValidators';

export interface RiskFinding {
  pattern: RiskPattern;
  range: vscode.Range;
  preview: string;
}

function makePreview(doc: vscode.TextDocument, range: vscode.Range): string {
  const line = doc.lineAt(range.start.line);
  return line.text.trim();
}

export function scanTextDocument(doc: vscode.TextDocument, ranges?: vscode.Range[]): RiskFinding[] {
  const allFindings: RiskFinding[] = [];
  const normalizedRanges = normalizeRanges(ranges);

  // 1) Pattern-based trigger scan (fast gatekeeper)
  const triggerMatches = runTriggerScan(doc, normalizedRanges);
  if (triggerMatches.length === 0) {
    return allFindings;
  }

  // 2) AST-based validation (selective)
  const sourceFile = getTsAst(doc);
  const ctx = { document: doc, sourceFile, triggerMatches, ranges: normalizedRanges };

  for (const validator of astValidators) {
    if (!triggerMatches.some(m => m.ruleId === validator.dependsOn)) {
      continue;
    }
    const rangesForRule = validator.validate(ctx);
    for (const r of rangesForRule) {
      const pattern: RiskPattern = {
        id: validator.id,
        description: validator.description,
        severity: validator.severity,
        regex: /./, // unused for AST validators
      };
      allFindings.push({ pattern, range: r, preview: makePreview(doc, r) });
    }
  }

  // 3) Tree-sitter validation for non-TS languages (optional)
  if (!sourceFile && treeSitterValidators.length > 0) {
    const uniqueRanges = normalizeRanges(triggerMatches.map(m => m.range)) ?? [];
    for (const range of uniqueRanges) {
      const segment = doc.getText(range);
      const tree = tryParseWithTreeSitter(doc.languageId, segment);
      if (!tree) {
        continue;
      }

      for (const validator of treeSitterValidators) {
        if (!triggerMatches.some(m => m.ruleId === validator.dependsOn)) {
          continue;
        }
        const rangesForRule = validator.validate({ document: doc, triggerMatches, range, tree });
        for (const r of rangesForRule) {
          const pattern: RiskPattern = {
            id: validator.id,
            description: validator.description,
            severity: validator.severity,
            regex: /./,
          };
          allFindings.push({ pattern, range: r, preview: makePreview(doc, r) });
        }
      }
    }
  }

  return allFindings;
}

function normalizeRanges(ranges?: vscode.Range[]): vscode.Range[] | undefined {
  if (!ranges || ranges.length === 0) {
    return undefined;
  }
  const sorted = [...ranges].sort((a, b) => a.start.compareTo(b.start));
  const merged: vscode.Range[] = [];
  let current = sorted[0];
  for (let i = 1; i < sorted.length; i++) {
    const next = sorted[i];
    const noOverlap = current.end.isBefore(next.start) || current.end.isEqual(next.start);
    if (noOverlap) {
      merged.push(current);
      current = next;
    } else {
      const end = current.end.isAfter(next.end) ? current.end : next.end;
      current = new vscode.Range(current.start, end);
    }
  }
  merged.push(current);
  return merged;
}

function runTriggerScan(doc: vscode.TextDocument, ranges?: vscode.Range[]): TriggerMatch[] {
  const matches: TriggerMatch[] = [];
  const scanRanges = ranges ?? [new vscode.Range(doc.positionAt(0), doc.positionAt(doc.getText().length))];
  const languageId = doc.languageId;
  const rules = triggerRules.filter(rule => isRuleApplicable(rule, languageId));
  if (rules.length === 0) {
    return matches;
  }

  for (const scanRange of scanRanges) {
    const text = doc.getText(scanRange);
    const offsetStart = doc.offsetAt(scanRange.start);

    for (const rule of rules) {
      for (const pattern of rule.patterns) {
        if (typeof pattern === 'string') {
          let index = text.indexOf(pattern);
          while (index !== -1) {
            const start = doc.positionAt(offsetStart + index);
            const end = doc.positionAt(offsetStart + index + pattern.length);
            matches.push({ ruleId: rule.id, range: new vscode.Range(start, end) });
            index = text.indexOf(pattern, index + pattern.length);
          }
        } else {
          pattern.lastIndex = 0;
          let match: RegExpExecArray | null;
          while ((match = pattern.exec(text))) {
            const start = doc.positionAt(offsetStart + match.index);
            const end = doc.positionAt(offsetStart + match[0].length + match.index);
            matches.push({ ruleId: rule.id, range: new vscode.Range(start, end) });
          }
        }
      }
    }
  }

  return matches;
}

function isRuleApplicable(rule: { languages?: string[] }, languageId: string): boolean {
  if (!rule.languages || rule.languages.length === 0) {
    return true;
  }
  const normalized = normalizeLanguageId(languageId);
  return rule.languages.some(lang => normalizeLanguageId(lang) === normalized);
}

function normalizeLanguageId(languageId: string): string {
  const id = languageId.toLowerCase();
  if (id === 'js') {
    return 'javascript';
  }
  if (id === 'ts') {
    return 'typescript';
  }
  if (id === 'jsx') {
    return 'javascriptreact';
  }
  if (id === 'tsx') {
    return 'typescriptreact';
  }
  return id;
}
