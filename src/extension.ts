// The module 'vscode' contains the VS Code extensibility API
// Import the module and reference it with the alias vscode in your code below
import * as vscode from 'vscode';
import { scanTextDocument, RiskFinding } from './scanner';
import { createDecorations } from './decorations';
import { CommitAdvisory } from './gitIntegration';

// This method is called when your extension is activated
// Your extension is activated the very first time the command is executed
export function activate(context: vscode.ExtensionContext) {
	console.log('Ghostify guardrails active: advisory-only AI risk hints');

	const advisory = new CommitAdvisory(context);
	// Never block activation on Git extension activation.
	advisory.init().catch(() => undefined);

	const diagnostics = vscode.languages.createDiagnosticCollection('ghostify');
	context.subscriptions.push(diagnostics);

	const decorations = createDecorations();
	context.subscriptions.push(decorations.aiOnly, decorations.aiAndRisk, decorations.riskOnly);

	const aiTags = new Map<string, vscode.Range[]>();
	const findingsCache = new Map<string, RiskFinding[]>();
	const debounceHandles = new Map<string, NodeJS.Timeout>();
	const promptedRuleIdsByDoc = new Map<string, Set<string>>();

	function scheduleAnalysis(doc: vscode.TextDocument) {
		const key = doc.uri.toString();
		const existing = debounceHandles.get(key);
		if (existing) {
			clearTimeout(existing);
		}
		const handle = setTimeout(async () => {
			debounceHandles.delete(key);
			const aiRanges = aiTags.get(key) || [];
			const findings = aiRanges.length ? scanTextDocument(doc, aiRanges) : [];
			findingsCache.set(key, findings);
			updateDiagnostics(doc, findings);
			const editor = vscode.window.visibleTextEditors.find(e => e.document.uri.toString() === key);
			if (editor) applyDecorations(editor, findings);
			await maybePromptReview(doc, findings);
			advisory.appendAdvisoryIfNeeded(findings.length > 0);
		}, 400);
		debounceHandles.set(key, handle);
	}

	async function maybePromptReview(doc: vscode.TextDocument, findings: RiskFinding[]) {
		if (!findings.length) {
			return;
		}
		const key = doc.uri.toString();
		const prompted = promptedRuleIdsByDoc.get(key) ?? new Set<string>();
		promptedRuleIdsByDoc.set(key, prompted);

		// Subtle, targeted prompt: file upload handlers without validation
		const uploadFindings = findings.filter(f => f.pattern.id === 'UPLOAD_NO_VALIDATION');
		if (uploadFindings.length === 0) {
			return;
		}
		if (prompted.has('UPLOAD_NO_VALIDATION')) {
			return;
		}
		prompted.add('UPLOAD_NO_VALIDATION');

		const choice = await vscode.window.showWarningMessage(
			'Ghostify: File upload code detected without validation. Review recommended.',
			'Review'
		);
		if (choice !== 'Review') {
			return;
		}
		await vscode.window.showTextDocument(doc, { preview: true, preserveFocus: false });
		showFindingsQuickPick(findings);
	}

	function updateDiagnostics(doc: vscode.TextDocument, findings: RiskFinding[]) {
		const diags = findings.map(f => {
			const severity = f.pattern.severity === 'high' ? vscode.DiagnosticSeverity.Warning : vscode.DiagnosticSeverity.Hint;
			const d = new vscode.Diagnostic(f.range, `AI risk: ${f.pattern.description}`, severity);
			d.source = 'ghostify';
			return d;
		});
		diagnostics.set(doc.uri, diags);
	}

	function applyDecorations(editor: vscode.TextEditor, findings: RiskFinding[]) {
		const key = editor.document.uri.toString();
		const aiRanges = aiTags.get(key) || [];
		const riskRanges = findings.map(f => f.range);

		const aiOnly: vscode.Range[] = [];
		const aiAndRisk: vscode.Range[] = [];
		const riskOnly: vscode.Range[] = [];

		for (const r of aiRanges) {
			let intersected = false;
			for (const risk of riskRanges) {
				const inter = intersectRange(r, risk);
				if (inter) {
					aiAndRisk.push(inter);
					intersected = true;
				}
			}
			if (!intersected) {
				aiOnly.push(r);
			}
		}

		for (const risk of riskRanges) {
			let covered = false;
			for (const inter of aiAndRisk) {
				if (!risk.end.isBefore(inter.start) && !risk.start.isAfter(inter.end)) {
					covered = true;
					break;
				}
			}
			if (!covered) {
				riskOnly.push(risk);
			}
		}

		editor.setDecorations(decorations.aiOnly, aiOnly);
		editor.setDecorations(decorations.aiAndRisk, aiAndRisk);
		editor.setDecorations(decorations.riskOnly, riskOnly);
	}

	function addAiTag(doc: vscode.TextDocument, range: vscode.Range) {
		const key = doc.uri.toString();
		const arr = aiTags.get(key) || [];
		arr.push(range);
		aiTags.set(key, mergeRanges(arr));
		scheduleAnalysis(doc);
	}

	// Heuristic: multi-line or large insert likely AI-assisted
	context.subscriptions.push(vscode.workspace.onDidChangeTextDocument(e => {
		if (e.contentChanges.length === 0) return;
		const doc = e.document;
		for (const change of e.contentChanges) {
			const inserted = change.text || '';
			const isInsert = change.rangeLength === 0 && inserted.length > 0;
			const nonWhitespaceLength = inserted.replace(/\s/g, '').length;
			const newlineCount = (inserted.match(/\n/g) || []).length;
			const looksAi =
				isInsert &&
				(
					inserted.length >= 64 ||
					(newlineCount >= 2 && nonWhitespaceLength >= 20)
				);
			if (looksAi) {
				const start = change.range.start;
				const end = doc.positionAt(doc.offsetAt(start) + inserted.length);
				addAiTag(doc, new vscode.Range(start, end));
			}
		}
		scheduleAnalysis(doc);
	}));

	// Update decorations when active editor changes
	context.subscriptions.push(vscode.window.onDidChangeActiveTextEditor(editor => {
		if (editor) {
			const key = editor.document.uri.toString();
			const findings = findingsCache.get(key) || [];
			applyDecorations(editor, findings);
		}
	}));

	// Command: Mark selection as AI-assisted
	context.subscriptions.push(vscode.commands.registerCommand('ghostify.markSelectionAI', () => {
		const editor = vscode.window.activeTextEditor;
		if (!editor) return;
		const sel = editor.selection;
		if (sel.isEmpty) return;
		addAiTag(editor.document, new vscode.Range(sel.start, sel.end));
		vscode.window.showInformationMessage('Selection tagged as AI-assisted.');
	}));

	// Command: Scan document for risks now
	context.subscriptions.push(vscode.commands.registerCommand('ghostify.scanDocument', () => {
		const editor = vscode.window.activeTextEditor;
		if (!editor) return;
		const findings = scanTextDocument(editor.document);
		findingsCache.set(editor.document.uri.toString(), findings);
		updateDiagnostics(editor.document, findings);
		applyDecorations(editor, findings);
		if (findings.length === 0) {
			vscode.window.showInformationMessage('No risk patterns detected.');
		} else {
			showFindingsQuickPick(findings);
		}
	}));

	// Command: Show findings
	context.subscriptions.push(vscode.commands.registerCommand('ghostify.showFindings', () => {
		const editor = vscode.window.activeTextEditor;
		if (!editor) return;
		const findings = findingsCache.get(editor.document.uri.toString()) || scanTextDocument(editor.document);
		showFindingsQuickPick(findings);
	}));

	// Command: Toggle commit advisory note
	context.subscriptions.push(vscode.commands.registerCommand('ghostify.toggleCommitAdvisory', async () => {
		const choice = await vscode.window.showQuickPick(['Enable', 'Disable'], { title: 'Commit advisory note' });
		advisory.setEnabled(choice === 'Enable');
		vscode.window.showInformationMessage(`Commit advisory ${choice === 'Enable' ? 'enabled' : 'disabled'}.`);
	}));
}

// This method is called when your extension is deactivated
export function deactivate() {}

function mergeRanges(ranges: vscode.Range[]): vscode.Range[] {
	if (ranges.length <= 1) return ranges;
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

function intersectRange(a: vscode.Range, b: vscode.Range): vscode.Range | undefined {
	const start = a.start.isAfter(b.start) ? a.start : b.start;
	const end = a.end.isBefore(b.end) ? a.end : b.end;
	if (end.isBefore(start) || end.isEqual(start)) {
		return undefined;
	}
	return new vscode.Range(start, end);
}

function showFindingsQuickPick(findings: RiskFinding[]) {
	if (findings.length === 0) {
		vscode.window.showInformationMessage('No findings to show.');
		return;
	}
	const items = findings.map(f => ({
		label: `${labelForSeverity(f.pattern.severity)} ${f.pattern.description}`,
		detail: f.preview.trim(),
		range: f.range,
	}));
	vscode.window.showQuickPick(items, { title: 'AI risk findings', matchOnDetail: true }).then(sel => {
		if (!sel) return;
		const editor = vscode.window.activeTextEditor;
		if (!editor) return;
		editor.revealRange(sel.range, vscode.TextEditorRevealType.InCenter);
		editor.selection = new vscode.Selection(sel.range.start, sel.range.end);
	});
}

function labelForSeverity(sev: 'info' | 'warn' | 'high'): string {
	return sev === 'high' ? '⚠️' : sev === 'warn' ? '❗' : '💡';
}
