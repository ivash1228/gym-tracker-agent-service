import logger from '../logger';
import { SlashCommand, AgentResult, AnalysisResult } from '../types';
import FailedRunReviewAgent from '../agents/failed-run-review';
import GitHubClient from '../github/github-client';

export class QAOrchestrator {
  private failedRunReviewAgent: FailedRunReviewAgent;

  constructor(apiKey: string, github: GitHubClient) {
    this.failedRunReviewAgent = new FailedRunReviewAgent(apiKey, github);
  }

  async handleCommand(cmd: SlashCommand): Promise<AgentResult<AnalysisResult | string>> {
    logger.info('Orchestrator handling command', { command: cmd.commandName });

    if (!cmd.commandName || !cmd.commandName.startsWith('/')) {
      return {
        success: false,
        error: `Unknown command: ${cmd.commandName}. Available commands: /analyze`,
      };
    }

    const command = cmd.commandName.toLowerCase();

    if (command === '/analyze') {
      return this.handleAnalyzeCommand(cmd);
    }

    return {
      success: false,
      error: `Unknown command: ${command}. Available commands: /analyze`,
    };
  }

  private async handleAnalyzeCommand(cmd: SlashCommand): Promise<AgentResult<AnalysisResult>> {
    logger.info('Orchestrator handling /analyze command', { args: cmd.args });

    if (!cmd.args || cmd.args.length === 0) {
      return {
        success: false,
        error: 'Please provide issue number: /analyze #5',
      };
    }

    const issueNumber = parseInt(cmd.args[0].replace('#', ''), 10);

    if (isNaN(issueNumber)) {
      return {
        success: false,
        error: 'Invalid issue number. Use: /analyze #5',
      };
    }

    logger.info('Routing to Failed Run Review Agent', { issueNumber });
    return this.failedRunReviewAgent.analyzeGitHubIssue(issueNumber);
  }
}

export default QAOrchestrator;
