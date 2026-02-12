type TreeSitterParser = {
  setLanguage: (lang: unknown) => void;
  parse: (code: string) => unknown;
};

type TreeSitterModule = {
  new (): TreeSitterParser;
};

const parserCache = new Map<string, TreeSitterParser>();

export function tryParseWithTreeSitter(languageId: string, code: string): unknown | null {
  const parser = getParser(languageId);
  if (!parser) {
    return null;
  }
  return parser.parse(code);
}

function getParser(languageId: string): TreeSitterParser | null {
  const key = normalizeLanguageId(languageId);
  const cached = parserCache.get(key);
  if (cached) {
    return cached;
  }

  try {
    // tree-sitter is optional. If not installed, this will throw and we fall back gracefully.
    const ParserCtor = require('tree-sitter') as TreeSitterModule;
    const parser = new ParserCtor();
    const grammar = loadGrammar(key);
    if (!grammar) {
      return null;
    }
    parser.setLanguage(grammar);
    parserCache.set(key, parser);
    return parser;
  } catch {
    return null;
  }
}

function loadGrammar(languageId: string): unknown | null {
  try {
    switch (languageId) {
      case 'javascript': {
        return require('tree-sitter-javascript');
      }
      case 'typescript': {
        const tsLang = require('tree-sitter-typescript') as { typescript: unknown };
        return tsLang.typescript;
      }
      case 'typescriptreact': {
        const tsLang = require('tree-sitter-typescript') as { tsx: unknown };
        return tsLang.tsx;
      }
      default:
        return null;
    }
  } catch {
    return null;
  }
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
