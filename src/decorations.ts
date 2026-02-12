import * as vscode from 'vscode';

export interface GhostifyDecorations {
  aiOnly: vscode.TextEditorDecorationType;
  aiAndRisk: vscode.TextEditorDecorationType;
  riskOnly: vscode.TextEditorDecorationType;
}

export function createDecorations(): GhostifyDecorations {
  const aiOnly = vscode.window.createTextEditorDecorationType({
    overviewRulerColor: new vscode.ThemeColor('editor.hoverHighlightBackground'),
    overviewRulerLane: vscode.OverviewRulerLane.Center,
    light: { border: '1px dotted #a36aff' },
    dark: { border: '1px dotted #a36aff' },
    isWholeLine: false,
    after: {
      contentText: '  AI-assisted',
      color: new vscode.ThemeColor('editorCodeLens.foreground'),
      margin: '8px',
    },
  });

  const aiAndRisk = vscode.window.createTextEditorDecorationType({
    overviewRulerColor: new vscode.ThemeColor('editorWarning.foreground'),
    overviewRulerLane: vscode.OverviewRulerLane.Center,
    border: '1px solid #ffb74d',
    isWholeLine: false,
    after: {
      contentText: '  AI-assisted (risk)',
      color: new vscode.ThemeColor('editorWarning.foreground'),
      margin: '8px',
    },
  });

  const riskOnly = vscode.window.createTextEditorDecorationType({
    overviewRulerColor: new vscode.ThemeColor('editorWarning.foreground'),
    overviewRulerLane: vscode.OverviewRulerLane.Right,
    border: '1px dashed #ffb74d',
    isWholeLine: false,
    after: {
      contentText: '  Review recommended',
      color: new vscode.ThemeColor('editorWarning.foreground'),
      margin: '8px',
    },
  });

  return { aiOnly, aiAndRisk, riskOnly };
}
