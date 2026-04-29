import 'dotenv/config';
import logger from './logger';
import SlackClient from './slack/slack-client';
import GitHubClient from './github/github-client';
import QAOrchestrator from './orchestrator/orchestrator';
import MessageFormatter from './slack/message-formatter';
import { SlashCommand } from './types';

function validateEnvironment(): void {
  const requiredEnvVars = [
    'SLACK_BOT_TOKEN',
    'SLACK_SIGNING_SECRET',
    'ANTHROPIC_API_KEY',
    'GITHUB_TOKEN',
    'GITHUB_REPO',
    'GITHUB_OWNER',
  ];
  
  const missing = requiredEnvVars.filter(v => !process.env[v]?.trim());
  if (missing.length > 0) {
    logger.error('Missing required environment variables', { missing });
    process.exit(1);
  }
}

function initializeClients() {
  const slackClient = new SlackClient(
    process.env.SLACK_BOT_TOKEN!.trim(),
    process.env.SLACK_SIGNING_SECRET!.trim()
  );

  const githubClient = new GitHubClient(
    process.env.GITHUB_TOKEN!.trim(),
    process.env.GITHUB_OWNER!.trim(),
    process.env.GITHUB_REPO!.trim()
  );

  const orchestrator = new QAOrchestrator(process.env.ANTHROPIC_API_KEY!.trim(), githubClient);

  return { slackClient, orchestrator };
}

function registerAnalyzeCommand(slackClient: SlackClient, orchestrator: QAOrchestrator): void {
  slackClient.registerCommand('/analyze', async (cmd: SlashCommand) => {
    try {
      await slackClient.sendMessage(cmd.channelId, 'Analyzing test failure...');

      const result = await orchestrator.handleCommand(cmd);

      if (result.success && result.data) {
        const { text, blocks } = MessageFormatter.formatAnalysisComplete(result.data as any);
        await slackClient.sendMessage(cmd.channelId, text, blocks);
      } else {
        const { text, blocks } = MessageFormatter.formatError(result.error || 'Unknown error');
        await slackClient.sendMessage(cmd.channelId, text, blocks);
      }
    } catch (error) {
      logger.error('Error processing /analyze command', { error });
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      const { text, blocks } = MessageFormatter.formatError(errorMsg);
      await slackClient.sendMessage(cmd.channelId, text, blocks);
    }
  });
}

async function main(): Promise<void> {
  validateEnvironment();

  const { slackClient, orchestrator } = initializeClients();
  registerAnalyzeCommand(slackClient, orchestrator);

  const port = parseInt(process.env.PORT || '3000', 10);
  await slackClient.start(port);

  logger.info('QA Analyzer Service started successfully', { port });
}

main().catch(error => {
  logger.error('Fatal error', { error });
  process.exit(1);
});
