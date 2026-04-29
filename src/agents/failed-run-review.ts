import Anthropic from '@anthropic-ai/sdk';
import { AnalysisResult, AgentResult } from '../types';
import logger from '../logger';
import GitHubClient from '../github/github-client';
import CodebaseAnalyzer from '../analysis/codebase-analyzer';

export class FailedRunReviewAgent {
  private static readonly DEFAULT_MODEL = 'claude-haiku-4-5-20251001';
  private client: Anthropic;
  private github: GitHubClient;
  private codebaseAnalyzer: CodebaseAnalyzer;
  private model: string;

  constructor(apiKey: string, github: GitHubClient) {
    this.client = new Anthropic({ apiKey });
    this.github = github;
    this.codebaseAnalyzer = new CodebaseAnalyzer(github);
    this.model = process.env.ANTHROPIC_MODEL?.trim() || FailedRunReviewAgent.DEFAULT_MODEL;
  }

  async analyzeGitHubIssue(issueNumber: number): Promise<AgentResult<AnalysisResult>> {
    try {
      logger.info('Failed Run Review Agent analyzing issue', { issueNumber });

      let issue;
      try {
        issue = await this.github.getIssue(issueNumber);
      } catch (error) {
        const errorMsg = `Issue #${issueNumber} not found in repository`;
        logger.warn(errorMsg);
        return {
          success: false,
          error: errorMsg,
        };
      }

      if (!issue.body || issue.body.trim().length === 0) {
        const errorMsg = `Issue #${issueNumber} has no description. Please provide test failure details.`;
        logger.warn(errorMsg);
        return {
          success: false,
          error: errorMsg,
        };
      }

      logger.info('Issue fetched', { issueNumber, title: issue.title });

      const { testFile, testName } = this.extractTestIdentifiers(issue.body);
      logger.debug('Test identifiers extracted', { testFile, testName });

      const codeSnippets = await this.codebaseAnalyzer.analyzeTestFailure(
        testFile,
        testName,
        issue.body
      );

      logger.info('Code snippets found', { count: codeSnippets.length });

      const analysis = await this.analyzeWithClaude(
        issue.title,
        issue.body,
        codeSnippets
      );


      const commentBody = this.generateAnalysisComment(analysis, codeSnippets);
      await this.github.createComment(issueNumber, commentBody);

      await this.github.addLabel(issueNumber, 'analyzed');
      
      if (analysis.classification) {
        await this.github.addLabel(issueNumber, analysis.classification);
      }

      const result: AnalysisResult = {
        issueNumber,
        rootCause: analysis.rootCause,
        reasoning: analysis.reasoning,
        classification: analysis.classification,
        confidence: analysis.confidence,
        affectedCode: codeSnippets.map(s => ({
          file: s.file,
          snippet: s.snippet,
          lineNumbers: s.lineNumbers,
        })),
        recommendations: analysis.recommendations,
      };

      logger.info('Analysis complete', { issueNumber });
      return { success: true, data: result };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      logger.error('Analysis failed', { error: message });
      return { success: false, error: message };
    }
  }

  private extractTestIdentifiers(body: string): {
    testFile: string;
    testName: string;
  } {
    const testMatch = body.match(/failed test (.+?)\n/i);
    
    const fullTest = testMatch ? testMatch[1] : 'test_unknown';
    const [testFile, testName] = fullTest.includes('::') 
      ? fullTest.split('::')
      : [fullTest, 'test_unknown'];

    return { testFile, testName };
  }

  private async analyzeWithClaude(
    issueTitle: string,
    issueBody: string,
    codeSnippets: Array<{ file: string; snippet: string; lineNumbers: string }>
  ): Promise<{
    rootCause: string;
    reasoning?: string;
    classification?: 'product_bug' | 'test_bug' | 'flaky' | 'environment' | 'uncertain';
    confidence?: 'high' | 'medium' | 'low';
    recommendations: string[];
  }> {
    const codeContext = codeSnippets
      .map(s => `File: ${s.file} (lines ${s.lineNumbers})\n\`\`\`\n${s.snippet}\n\`\`\``)
      .join('\n\n');

      const prompt = `You are a senior QA failure triage expert.

      Your job is to analyze a failing test using ONLY the provided evidence.
      
      Be precise and do not guess. If the evidence is weak or incomplete, say that clearly.
      
      Test Issue: ${issueTitle}
      
      Full Test Failure Output:
      \`\`\`
      ${issueBody}
      \`\`\`
      
      Relevant Code Found:
      ${codeContext || 'No specific code found. Analyze based only on the test output.'}
      
      Instructions:
      1. Extract and understand the assertion or error from the test output.
      2. Identify the single most likely root cause of the failure.
      3. Explain briefly why the observed behavior differs from what the test expects.
      4. Base your answer ONLY on:
         - the test output provided
         - the provided code snippets
      5. Do NOT invent missing implementation details.
      6. If evidence is insufficient, mark the result as uncertain.
      7. Prefer referring to specific code patterns or snippets when possible.
      8. Keep rootCause and reasoning concise.
      
      Return STRICT JSON ONLY in this exact shape:
      {
        "rootCause": "string",
        "reasoning": "string",
        "classification": "product_bug | test_bug | flaky | environment | uncertain",
        "confidence": "high | medium | low",
        "recommendations": ["string", "string"]
      }
      
      Rules for output:
      - rootCause: 1-2 sentences
      - reasoning: 1-2 sentences
      - recommendations: 2-3 concrete actions
      - No markdown
      - No prose outside JSON`;

    let response;
    try {
      response = await this.client.messages.create({
        model: this.model,
        max_tokens: 1500,
        messages: [{ role: 'user', content: prompt }],
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : String(error);
      if (
        this.model !== FailedRunReviewAgent.DEFAULT_MODEL &&
        errorMessage.includes('not_found_error')
      ) {
        logger.warn('Configured model not found, retrying with default model', {
          configuredModel: this.model,
          fallbackModel: FailedRunReviewAgent.DEFAULT_MODEL,
        });
        this.model = FailedRunReviewAgent.DEFAULT_MODEL;
        response = await this.client.messages.create({
          model: this.model,
          max_tokens: 1500,
          messages: [{ role: 'user', content: prompt }],
        });
      } else {
        throw error;
      }
    }

    const content = response.content[0];
    if (content.type !== 'text') {
      throw new Error('Unexpected response type');
    }

    return this.parseClaudeResponse(content.text);
  }

  private parseClaudeResponse(response: string): {
    rootCause: string;
    reasoning?: string;
    classification?: 'product_bug' | 'test_bug' | 'flaky' | 'environment' | 'uncertain';
    confidence?: 'high' | 'medium' | 'low';
    recommendations: string[];
  } {
    try {
      const jsonMatch = response.match(/\{[\s\S]*\}/);
      if (!jsonMatch) {
        throw new Error('No JSON found in response');
      }

      const parsed = JSON.parse(jsonMatch[0]);
      return {
        rootCause: parsed.rootCause || 'Unable to determine root cause',
        reasoning: parsed.reasoning,
        classification: parsed.classification,
        confidence: parsed.confidence,
        recommendations: Array.isArray(parsed.recommendations)
          ? parsed.recommendations
          : [parsed.recommendations || 'Review the code changes'],
      };
    } catch (error) {
      logger.warn('Failed to parse Claude response, using fallback', { error });
      return {
        rootCause: 'Unable to confidently determine root cause from available evidence.',
        reasoning: 'Insufficient evidence provided or parsing error occurred.',
        classification: 'uncertain',
        confidence: 'low',
        recommendations: [
          'Review the error message and test code manually',
          'Provide more context or logs for better analysis',
          'Check the codebase for similar patterns',
        ],
      };
    }
  }

  private generateAnalysisComment(
    analysis: {
      rootCause: string;
      reasoning?: string;
      classification?: string;
      confidence?: string;
      recommendations: string[];
    },
    codeSnippets: Array<{ file: string; snippet: string; lineNumbers: string }>
  ): string {
    const recommendations = analysis.recommendations.map(r => `- ${r}`).join('\n');
    const affectedFiles = codeSnippets.map(s => `- \`${s.file}\` (lines ${s.lineNumbers})`).join('\n');

    return `## Analysis Results

### Root Cause
${analysis.rootCause}

${analysis.reasoning ? `### Reasoning\n${analysis.reasoning}\n` : ''}
${analysis.classification ? `### Classification\n\`${analysis.classification}\`` : ''}${analysis.confidence ? ` (Confidence: ${analysis.confidence})` : ''}${analysis.classification ? '\n' : ''}
### Affected Code Files
${affectedFiles}

### Recommendations
${recommendations}

---
*Analysis completed by QA Analyzer Agent*`;
  }
}

export default FailedRunReviewAgent;
