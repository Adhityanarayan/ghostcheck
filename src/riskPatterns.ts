export type RiskSeverity = 'info' | 'warn' | 'high';

export interface RiskPattern {
  id: string;
  description: string;
  severity: RiskSeverity;
  regex: RegExp;
}

export const riskPatterns: RiskPattern[] = [
  {
    id: 'js-eval',
    description: 'Use of eval() can be unsafe',
    severity: 'high',
    regex: /\beval\s*\(/g,
  },
  {
    id: 'js-new-function',
    description: 'Use of new Function() can be unsafe',
    severity: 'high',
    regex: /\bnew\s+Function\s*\(/g,
  },
  {
    id: 'node-child-process-exec',
    description: 'Use of child_process.exec may allow command injection',
    severity: 'high',
    regex: /\bchild_process\.(exec|execSync)\s*\(/g,
  },
  {
    id: 'node-http-no-timeout',
    description: 'HTTP request without timeout may hang (check timeouts)',
    severity: 'warn',
    regex: /\b(http|https)\.(get|request)\s*\(/g,
  },
  {
    id: 'dom-innerHTML',
    description: 'Assigning to innerHTML can lead to XSS',
    severity: 'high',
    regex: /\.innerHTML\s*=\s*/g,
  },
  {
    id: 'crypto-md5',
    description: 'Use of MD5 is insecure for cryptographic purposes',
    severity: 'warn',
    regex: /crypto\s*\.\s*createHash\s*\(\s*['"]md5['"]\s*\)/gi,
  },
  {
    id: 'weak-random',
    description: 'Use of Math.random for security-sensitive operations',
    severity: 'info',
    regex: /\bMath\.random\s*\(/g,
  },
  {
    id: 'empty-catch',
    description: 'Empty catch block hides errors',
    severity: 'info',
    regex: /catch\s*\(.*?\)\s*\{\s*\}/g,
  },
];
