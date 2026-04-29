import logger from '../logger';
import GitHubClient from '../github/github-client';

export interface CodeSnippet {
  file: string;
  snippet: string;
  lineNumbers: string;
  relevance: number;
}

export class CodebaseAnalyzer {
  private github: GitHubClient;

  constructor(github: GitHubClient) {
    this.github = github;
  }

  async analyzeTestFailure(
    testFilePath: string,
    testName: string,
    errorMessage: string
  ): Promise<CodeSnippet[]> {
    logger.info('Analyzing test failure', { testFilePath, testName });

    const snippets: CodeSnippet[] = [];

    const searchTerms = this.extractSearchTerms(testName, errorMessage);
    logger.debug('Search terms extracted', { searchTerms });

    for (const term of searchTerms) {
      const results = await this.github.searchFiles(term);

      for (const result of results) {
        if (!result.path.includes('test') && !result.path.includes('spec')) {
          const snippet = this.extractRelevantSnippet(result.content, term);
          if (snippet) {
            snippets.push({
              file: result.path,
              snippet,
              lineNumbers: this.estimateLineNumbers(result.content, snippet),
              relevance: 1,
            });
          }
        }
      }
    }

    return snippets;
  }

  private extractSearchTerms(testName: string, errorMessage: string): string[] {
    const terms: Set<string> = new Set();

    // Extract endpoint name from test (e.g., "test_post_clients" → "POST /clients")
    const postMatch = testName.match(/test_post_(\w+)/i);
    if (postMatch) {
      terms.add(`POST /${postMatch[1]}`);
      terms.add(`/clients`);
      terms.add('firstName');
    }

    const getMatch = testName.match(/test_get_(\w+)/i);
    if (getMatch) {
      terms.add(`GET /${getMatch[1]}`);
    }

    if (errorMessage.includes('firstName')) {
      terms.add('firstName');
    }
    if (errorMessage.includes('validation')) {
      terms.add('validation');
    }
    if (errorMessage.includes('type')) {
      terms.add('type mismatch');
    }

    return Array.from(terms);
  }

  private extractRelevantSnippet(content: string, searchTerm: string): string | null {
    const lines = content.split('\n');
    let relevantLines: string[] = [];

    for (let i = 0; i < lines.length; i++) {
      // Look for lines matching the search term
      if (lines[i].toLowerCase().includes(searchTerm.toLowerCase())) {
        // Get context: 5 lines before and after
        const start = Math.max(0, i - 5);
        const end = Math.min(lines.length, i + 10);
        relevantLines = lines.slice(start, end);
        break;
      }
    }

    if (relevantLines.length === 0) {
      // Fallback: return first meaningful chunk
      const meaningfulLine = lines.findIndex(
        l => l.trim().length > 10 && !l.trim().startsWith('*') && !l.trim().startsWith('//')
      );
      if (meaningfulLine >= 0) {
        const start = Math.max(0, meaningfulLine - 2);
        const end = Math.min(lines.length, meaningfulLine + 15);
        relevantLines = lines.slice(start, end);
      }
    }

    return relevantLines.length > 0 ? relevantLines.join('\n') : null;
  }

  private estimateLineNumbers(content: string, snippet: string): string {
    const startIndex = content.indexOf(snippet);
    if (startIndex === -1) {
      return 'unknown';
    }

    const lineNumber = content.substring(0, startIndex).split('\n').length;
    const endLineNumber = lineNumber + snippet.split('\n').length;

    return `${lineNumber}-${endLineNumber}`;
  }
}

export default CodebaseAnalyzer;
