# Ghostify — Advisory Guardrails for AI-Generated Code

Ghostify is a non-blocking VS Code extension that surfaces advisory guardrails around AI-generated code. It detects likely AI-assisted inserts, scans them for common risk patterns, and provides soft, in-editor nudges and optional commit message notes — informing without enforcing.

## How It Works
- Trace: Heuristically tags multi-line or large inserts as AI-assisted. Manual tagging is also available.
- Scan: Checks tagged text against a risk rule set using a hybrid engine (regex + AST). Optional full-document scans are available via command.
- Signal: Adds subtle decorations, diagnostics (Hint/Warning), and a quick picker of findings. Optionally appends an advisory line to Git commit messages.

## Hybrid Approach (Pattern + AST + Tree-sitter)
Ghostify is designed as a hybrid engine so it is fast, accurate, and extensible:

1) Pattern-based (fast, broad)
- What: Regex rules catch obvious risky strings across any language.
- How: [src/riskPatterns.ts](https://github.com/Adhityanarayan/ghostcheck/blob/HEAD/src/riskPatterns.ts) defines patterns and severities. Scanner applies them per range.

2) AST-based (deep, precise)
- What: Syntax-aware rules detect risky API usage with lower false positives.
- How: [src/ruleEngine.ts](https://github.com/Adhityanarayan/ghostcheck/blob/HEAD/src/ruleEngine.ts) uses the TypeScript compiler API to parse JS/TS and match nodes.

3) Tree-sitter (multi-language depth)
- What: AST-like rules for other languages (Python, Go, Java, etc.).
- How: Add an optional tree-sitter layer in the scanner to parse non-TS languages and run equivalent AST rules.
	This complements regex rules without slowing down JS/TS parsing.

4) Hybrid routing (best UX + performance)
- What: Combine heuristic AI-tagging with language-aware scanning in a single pipeline.
- How: The extension auto-tags likely AI inserts, then scans only those ranges by default, keeping feedback focused and non-intrusive.
	A manual full-document scan is available when needed.

## Hybrid Pipeline (Implemented)
1) Trigger scan runs on AI-tagged ranges only (pattern-based, cheap).
2) If triggers hit, AST validators confirm risk before any warnings appear.
3) Tree-sitter hooks are available for non-TS languages (optional, lazy-loaded).

## Features
- AI Tagging: Automatic tagging of likely Copilot inserts; command to tag selection.
- Risk Detection: Regex + AST rules for JS/TS security pitfalls, with an easy path to add tree-sitter for other languages.
- Soft Alerts: Dotted highlights, advisory diagnostics, and a findings quick pick.
- Commit Context (Optional): Appends “AI-generated code detected — please review flagged changes.” to commit input.

## Commands
- Ghostify: Mark Selection as AI-Generated (`ghostify.markSelectionAI`)
- Ghostify: Scan Document for Risks (`ghostify.scanDocument`)
- Ghostify: Show Risk Findings (`ghostify.showFindings`)
- Ghostify: Toggle Commit Advisory (`ghostify.toggleCommitAdvisory`)

## Demo
1) Open any TS/JS file and accept a multi-line suggestion or paste a block.
2) Notice subtle “AI-assisted” decoration on inserted text.
3) Risky patterns inside tagged ranges are highlighted and listed in the Problems panel.
4) Run “Ghostify: Scan Document for Risks” to scan the whole file.
5) Run “Ghostify: Show Risk Findings” to jump to flagged areas.
6) If enabled, the commit message includes an advisory note when findings exist.

## Limitations
- AI detection is heuristic and advisory only — it does not identify exact origins.
- Risk rules are intentionally minimal for prototype purposes.
- No enforcement or merge blocking; signals are soft and developer-controlled.

## Development
- Build: `npm run compile`
- Watch: `npm run watch`
- Test: `npm test`

## Privacy
Ghostify runs locally and does not transmit code or findings externally.
