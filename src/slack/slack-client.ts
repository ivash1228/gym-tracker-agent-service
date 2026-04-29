import { App } from '@slack/bolt';
import { WebClient } from '@slack/web-api';
import logger from '../logger';
import { SlashCommand } from '../types';

export class SlackClient {
  private app: App;
  private web: WebClient;

  constructor(botToken: string, signingSecret: string) {
    this.app = new App({
      token: botToken,
      signingSecret: signingSecret,
      endpoints: '/slack/commands',
    });
    this.web = new WebClient(botToken);
  }

  async start(port: number = 3000): Promise<void> {
    await this.app.start(port);
    logger.info(`Slack bot listening on port ${port}`);
  }

  registerCommand(
    commandName: string,
    handler: (cmd: SlashCommand) => Promise<void>
  ): void {
    this.app.command(commandName, async ({ command, ack, respond }) => {
      await ack();

      try {
        const cmd: SlashCommand = {
          commandName: command.command,
          args: command.text.split(' ').filter(s => s.length > 0),
          channelId: command.channel_id,
          userId: command.user_id,
          responseUrl: command.response_url,
        };

        logger.info(`Slash command received: ${commandName}`, { args: cmd.args });
        await handler(cmd);
      } catch (error) {
        logger.error('Error handling slash command', { error });
        await respond(`Error processing command: ${error}`);
      }
    });
  }

  async sendMessage(channel: string, text: string, blocks?: any[]): Promise<string> {
    try {
      const response = await this.web.chat.postMessage({
        channel,
        text,
        blocks,
      });
      logger.info('Message sent to Slack', { channel, ts: response.ts });
      return response.ts || '';
    } catch (error) {
      logger.error('Failed to send Slack message', { error });
      throw error;
    }
  }

  async sendThreadMessage(
    channel: string,
    threadTs: string,
    text: string,
    blocks?: any[]
  ): Promise<string> {
    try {
      const response = await this.web.chat.postMessage({
        channel,
        thread_ts: threadTs,
        text,
        blocks,
      });
      logger.info('Thread message sent', { channel, threadTs });
      return response.ts || '';
    } catch (error) {
      logger.error('Failed to send thread message', { error });
      throw error;
    }
  }

  getWeb(): WebClient {
    return this.web;
  }
}

export default SlackClient;
