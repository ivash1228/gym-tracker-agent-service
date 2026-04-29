import { AnalysisResult } from '../types';

export class MessageFormatter {
  static formatAnalysisStart(): { text: string; blocks: any[] } {
    return {
      text: 'Analyzing issue...',
      blocks: [
        {
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: ':hourglass_flowing_sand: Analyzing test failure and searching codebase...',
          },
        },
      ],
    };
  }

  static formatAnalysisComplete(result: AnalysisResult): { text: string; blocks: any[] } {
    const affectedFilesText = result.affectedCode
      .map(code => `\`${code.file}\` (lines ${code.lineNumbers})`)
      .join('\n');

    const recommendationsText = result.recommendations.map(r => `• ${r}`).join('\n');

    const confidenceEmoji = 
      result.confidence === 'high' ? '🟢' : 
      result.confidence === 'medium' ? '🟡' : 
      result.confidence === 'low' ? '🔴' : '';

    const classificationText = result.classification ? `*Classification:* ${result.classification}\n` : '';
    const confidenceText = result.confidence ? `*Confidence:* ${confidenceEmoji} ${result.confidence}\n` : '';
    const reasoningText = result.reasoning ? `*Reasoning:* ${result.reasoning}\n` : '';

    const text = `Analysis Complete: Issue #${result.issueNumber}`;
    const blocks = [
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `:white_check_mark: *Analysis Complete for Issue #${result.issueNumber}*`,
        },
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `*Root Cause:*\n${result.rootCause}`,
        },
      },
    ];

    if (classificationText || confidenceText || reasoningText) {
      blocks.push({
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `${classificationText}${confidenceText}${reasoningText}`.trim(),
        },
      });
    }

    blocks.push(
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `*Affected Code Files:*\n${affectedFilesText}`,
        },
      },
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: `*Recommendations:*\n${recommendationsText}`,
        },
      },
      {
        type: 'divider',
      } as any,
      {
        type: 'section',
        text: {
          type: 'mrkdwn',
          text: ':white_check_mark: Analysis complete',
        },
      }
    );

    return { text, blocks };
  }

  static formatError(error: string): { text: string; blocks: any[] } {
    return {
      text: `Error: ${error}`,
      blocks: [
        {
          type: 'section',
          text: {
            type: 'mrkdwn',
            text: `:warning: *Error*\n${error}`,
          },
        },
      ],
    };
  }
}

export default MessageFormatter;
