import * as vscode from 'vscode';
import { RiskSeverity } from './riskPatterns';
import { nodeRange } from './ruleEngine';

type TypeScriptModule = typeof import('typescript');

function tryGetTypeScript(): TypeScriptModule | null {
  try {
    // Optional runtime dependency.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('typescript') as TypeScriptModule;
  } catch {
    return null;
  }
}

export interface TriggerRule {
  id: string;
  languages?: string[];
  patterns: Array<string | RegExp>;
}

export interface TriggerMatch {
  ruleId: string;
  range: vscode.Range;
}

export interface AstValidatorContext {
  document: vscode.TextDocument;
  sourceFile: import('typescript').SourceFile | null;
  triggerMatches: TriggerMatch[];
  ranges?: vscode.Range[];
}

export interface AstValidatorRule {
  id: string;
  dependsOn: string;
  description: string;
  severity: RiskSeverity;
  validate: (ctx: AstValidatorContext) => vscode.Range[];
}

export const triggerRules: TriggerRule[] = [
  {
    id: 'EVAL_TRIGGER',
    languages: ['js', 'ts', 'javascript', 'typescript', 'javascriptreact', 'typescriptreact'],
    patterns: ['eval('],
  },
  {
    id: 'NEW_FUNCTION_TRIGGER',
    languages: ['js', 'ts', 'javascript', 'typescript', 'javascriptreact', 'typescriptreact'],
    patterns: ['new Function'],
  },
  {
    id: 'CHILD_PROCESS_EXEC_TRIGGER',
    languages: ['js', 'ts', 'javascript', 'typescript', 'javascriptreact', 'typescriptreact'],
    patterns: ['child_process.exec', 'child_process.execSync'],
  },
  {
    id: 'INNER_HTML_TRIGGER',
    languages: ['js', 'ts', 'javascript', 'typescript', 'javascriptreact', 'typescriptreact'],
    patterns: ['.innerHTML'],
  },
  {
    id: 'UPLOAD_TRIGGER',
    languages: ['js', 'ts', 'javascript', 'typescript', 'javascriptreact', 'typescriptreact'],
    patterns: ['upload.single', 'upload.array', 'upload.any', 'upload.fields', 'multer(', 'req.file', 'req.files'],
  },
];

export const astValidators: AstValidatorRule[] = [
  {
    id: 'EVAL_UNSAFE',
    dependsOn: 'EVAL_TRIGGER',
    description: 'Use of eval() can be unsafe',
    severity: 'high',
    validate(ctx) {
      const ts = tryGetTypeScript();
      if (!ts || !ctx.sourceFile) {
        return [];
      }
      const triggerRanges = getTriggerRanges(ctx, 'EVAL_TRIGGER');
      return findCallExpressionRanges(ctx.sourceFile, ctx.document, triggerRanges, (expr) => {
        return ts.isIdentifier(expr) && expr.text === 'eval';
      });
    },
  },
  {
    id: 'NEW_FUNCTION_UNSAFE',
    dependsOn: 'NEW_FUNCTION_TRIGGER',
    description: 'Use of new Function() can be unsafe',
    severity: 'high',
    validate(ctx) {
      const ts = tryGetTypeScript();
      if (!ts || !ctx.sourceFile) {
        return [];
      }
      const triggerRanges = getTriggerRanges(ctx, 'NEW_FUNCTION_TRIGGER');
      const ranges: vscode.Range[] = [];
	  const visit = (node: import('typescript').Node) => {
        if (!intersectsAnyRange(nodeRange(node, ctx.document), triggerRanges)) {
          ts.forEachChild(node, visit);
          return;
        }
        if (ts.isNewExpression(node)) {
          const expr = node.expression;
          if (ts.isIdentifier(expr) && expr.text === 'Function') {
            ranges.push(nodeRange(expr, ctx.document));
          }
        }
        ts.forEachChild(node, visit);
      };
      visit(ctx.sourceFile);
      return ranges;
    },
  },
  {
    id: 'CHILD_PROCESS_EXEC_UNSAFE',
    dependsOn: 'CHILD_PROCESS_EXEC_TRIGGER',
    description: 'Use of child_process.exec may allow command injection',
    severity: 'high',
    validate(ctx) {
      const ts = tryGetTypeScript();
      if (!ts || !ctx.sourceFile) {
        return [];
      }
      const triggerRanges = getTriggerRanges(ctx, 'CHILD_PROCESS_EXEC_TRIGGER');
      return findCallExpressionRanges(ctx.sourceFile, ctx.document, triggerRanges, (expr) => {
        if (!ts.isPropertyAccessExpression(expr)) {
          return false;
        }
        const obj = expr.expression;
        const name = expr.name.text;
        return ts.isIdentifier(obj) && obj.text === 'child_process' && (name === 'exec' || name === 'execSync');
      });
    },
  },
  {
    id: 'INNER_HTML_UNSAFE',
    dependsOn: 'INNER_HTML_TRIGGER',
    description: 'Assigning to innerHTML can lead to XSS',
    severity: 'high',
    validate(ctx) {
      const ts = tryGetTypeScript();
      if (!ts || !ctx.sourceFile) {
        return [];
      }
      const triggerRanges = getTriggerRanges(ctx, 'INNER_HTML_TRIGGER');
      const ranges: vscode.Range[] = [];
	  const visit = (node: import('typescript').Node) => {
        if (!intersectsAnyRange(nodeRange(node, ctx.document), triggerRanges)) {
          ts.forEachChild(node, visit);
          return;
        }
        if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
          const left = node.left;
          if (ts.isPropertyAccessExpression(left) && left.name.text === 'innerHTML') {
            ranges.push(nodeRange(left.name, ctx.document));
          }
        }
        ts.forEachChild(node, visit);
      };
      visit(ctx.sourceFile);
      return ranges;
    },
  },
  {
    id: 'UPLOAD_NO_VALIDATION',
    dependsOn: 'UPLOAD_TRIGGER',
    description: 'File upload handler missing input validation',
    severity: 'warn',
    validate(ctx) {
      const ts = tryGetTypeScript();
      if (!ts || !ctx.sourceFile) {
        return [];
      }
      const triggerRanges = getTriggerRanges(ctx, 'UPLOAD_TRIGGER');
      const findings: vscode.Range[] = [];

	  const hasGlobalMulterGuards = sourceFileHasMulterGuards(ctx.sourceFile);

      const visit = (node: import('typescript').Node) => {
        if (!intersectsAnyRange(nodeRange(node, ctx.document), triggerRanges)) {
          ts.forEachChild(node, visit);
          return;
        }
        if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
          const expr = node.expression;
          if (expr.name.text === 'single' || expr.name.text === 'array' || expr.name.text === 'any' || expr.name.text === 'fields') {
            const enclosing = getEnclosingFunction(node);
            const hasSizeCheck = enclosing ? hasReqUploadProperty(enclosing, ['size']) : false;
            const hasMimeCheck = enclosing ? hasReqUploadProperty(enclosing, ['mimetype', 'type']) : false;
            const hasNameCheck = enclosing ? hasReqUploadProperty(enclosing, ['originalname', 'name', 'filename']) : false;
            const hasAnyLocalGuard = hasSizeCheck || hasMimeCheck || hasNameCheck;
            if (!hasGlobalMulterGuards && !hasAnyLocalGuard) {
              findings.push(nodeRange(expr.name, ctx.document));
            }
          }
        }
        ts.forEachChild(node, visit);
      };
      visit(ctx.sourceFile);
      return findings;
    },
  },
];

function getTriggerRanges(ctx: AstValidatorContext, triggerId: string): vscode.Range[] {
  const ranges = ctx.triggerMatches.filter(m => m.ruleId === triggerId).map(m => m.range);
  return normalizeRanges(ranges) ?? [];
}

function normalizeRanges(ranges: vscode.Range[]): vscode.Range[] | undefined {
  if (!ranges.length) {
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

function intersectsAnyRange(range: vscode.Range, ranges: vscode.Range[]): boolean {
  if (!ranges.length) {
    return true;
  }
  for (const r of ranges) {
    if (r.end.isBefore(range.start) || r.start.isAfter(range.end)) {
      continue;
    }
    return true;
  }
  return false;
}

function findCallExpressionRanges(
  sourceFile: import('typescript').SourceFile,
  document: vscode.TextDocument,
  triggerRanges: vscode.Range[],
  predicate: (expr: import('typescript').Expression) => boolean,
): vscode.Range[] {
  const ranges: vscode.Range[] = [];
	const ts = tryGetTypeScript();
	if (!ts) {
		return ranges;
	}
  const visit = (node: import('typescript').Node) => {
    if (!intersectsAnyRange(nodeRange(node, document), triggerRanges)) {
      ts.forEachChild(node, visit);
      return;
    }
    if (ts.isCallExpression(node) && predicate(node.expression)) {
      const expr = node.expression;
      ranges.push(nodeRange(expr, document));
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return ranges;
}

function getEnclosingFunction(node: import('typescript').Node): import('typescript').FunctionLikeDeclaration | null {
  let current: import('typescript').Node | undefined = node;
  while (current) {
    if (isFunctionLikeDeclaration(current)) {
      return current;
    }
    current = current.parent;
  }
  return null;
}


function hasReqUploadProperty(functionNode: import('typescript').FunctionLikeDeclaration, propertyNames: string[]): boolean {
  const ts = tryGetTypeScript();
  if (!ts) {
    return false;
  }
  let found = false;
  const visit = (node: import('typescript').Node) => {
    if (found) {
      return;
    }
    if (ts.isPropertyAccessExpression(node) || ts.isPropertyAccessChain(node)) {
      const chain = extractPropertyChain(node);
      if (chain && chain.length >= 3) {
        const [first, second, third] = chain;
        if (first === 'req' && (second === 'file' || second === 'files') && propertyNames.includes(third)) {
          found = true;
          return;
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  if (functionNode.body) {
    ts.forEachChild(functionNode.body, visit);
  }
  return found;
}

function sourceFileHasMulterGuards(sourceFile: import('typescript').SourceFile): boolean {
  const ts = tryGetTypeScript();
  if (!ts) {
    return false;
  }
  let found = false;
  const visit = (node: import('typescript').Node) => {
    if (found) {
      return;
    }
    // Detect: multer({ limits: { fileSize: ... }, fileFilter: ... })
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'multer') {
      const firstArg = node.arguments[0];
      if (firstArg && ts.isObjectLiteralExpression(firstArg)) {
        for (const prop of firstArg.properties) {
          if (!ts.isPropertyAssignment(prop) || !ts.isIdentifier(prop.name)) {
            continue;
          }
          const name = prop.name.text;
          if (name === 'fileFilter') {
            found = true;
            return;
          }
          if (name === 'limits' && ts.isObjectLiteralExpression(prop.initializer)) {
            for (const lim of prop.initializer.properties) {
              if (ts.isPropertyAssignment(lim) && ts.isIdentifier(lim.name) && lim.name.text === 'fileSize') {
                found = true;
                return;
              }
            }
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return found;
}

function extractPropertyChain(node: import('typescript').Node): string[] | null {
  const ts = tryGetTypeScript();
  if (!ts) {
    return null;
  }
  const parts: string[] = [];
  let current: import('typescript').Node | undefined = node;
  while (current) {
    if (ts.isPropertyAccessExpression(current) || ts.isPropertyAccessChain(current)) {
      parts.unshift(current.name.text);
      current = current.expression;
      continue;
    }
    if (ts.isIdentifier(current)) {
      parts.unshift(current.text);
      break;
    }
    return null;
  }
  return parts.length ? parts : null;
}

function isFunctionLikeDeclaration(node: import('typescript').Node): node is import('typescript').FunctionLikeDeclaration {
  const ts = tryGetTypeScript();
  if (!ts) {
    return false;
  }
  return (
    ts.isFunctionDeclaration(node) ||
    ts.isFunctionExpression(node) ||
    ts.isArrowFunction(node) ||
    ts.isMethodDeclaration(node) ||
    ts.isGetAccessorDeclaration(node) ||
    ts.isSetAccessorDeclaration(node) ||
    ts.isConstructorDeclaration(node)
  );
}
