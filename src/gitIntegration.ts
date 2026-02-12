import * as vscode from 'vscode';

interface GitExtensionExport {
  getAPI: (version: number) => any;
}

export class CommitAdvisory {
  private repoApi: any | undefined;
  private enabled = true;

  constructor(private context: vscode.ExtensionContext) {}

  async init() {
    const gitExt = vscode.extensions.getExtension<GitExtensionExport>('vscode.git');
    if (!gitExt) {
      return;
    }
    try {
      const exports = gitExt.isActive ? gitExt.exports : await gitExt.activate();
      if (!exports || typeof exports.getAPI !== 'function') {
        return;
      }
      this.repoApi = exports.getAPI(1);
    } catch {
      return;
    }
  }

  setEnabled(value: boolean) {
    this.enabled = value;
  }

  appendAdvisoryIfNeeded(hasFindings: boolean) {
    if (!this.enabled || !hasFindings || !this.repoApi) return;
    const repos = this.repoApi.repositories as any[];
    if (!repos || repos.length === 0) return;

    for (const repo of repos) {
      const inputBox = repo.inputBox;
      const note = 'AI-generated code detected — please review flagged changes.';
      const current = inputBox.value as string;
      if (!current.includes(note)) {
        inputBox.value = current.length ? `${current}\n\n${note}` : note;
      }
    }
  }
}
