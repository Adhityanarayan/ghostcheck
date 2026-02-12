import * as vscode from 'vscode';

interface GitExtensionExport {
  getAPI: (version: number) => any;
}

export class CommitAdvisory {
  private repoApi: any | undefined;
  private enabled = true;

  constructor(private context: vscode.ExtensionContext) {}

  init() {
    const gitExt = vscode.extensions.getExtension('vscode.git')?.exports as GitExtensionExport | undefined;
    if (!gitExt) {
      return;
    }
    this.repoApi = gitExt.getAPI(1);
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
