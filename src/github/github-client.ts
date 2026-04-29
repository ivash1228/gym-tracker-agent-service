import { Octokit } from 'octokit';
import { GitHubIssue } from '../types';
import logger from '../logger';

export class GitHubClient {
  private octokit: Octokit;
  private repo: string;
  private owner: string;

  constructor(token: string, owner: string, repo: string) {
    this.octokit = new Octokit({ auth: token });
    this.repo = repo;
    this.owner = owner;
  }

  async getIssue(issueNumber: number): Promise<GitHubIssue> {
    try {
      const { data } = await this.octokit.rest.issues.get({
        owner: this.owner,
        repo: this.repo,
        issue_number: issueNumber,
      });

      return {
        number: data.number,
        title: data.title,
        body: data.body || '',
        labels: data.labels.map((l: string | { name: string }) => (typeof l === 'string' ? l : l.name)),
        state: data.state,
        html_url: data.html_url,
      };
    } catch (error) {
      logger.error('Failed to fetch issue', { error, issueNumber });
      throw new Error(`Failed to fetch issue #${issueNumber}`);
    }
  }

  async addLabel(issueNumber: number, label: string): Promise<void> {
    try {
      await this.octokit.rest.issues.addLabels({
        owner: this.owner,
        repo: this.repo,
        issue_number: issueNumber,
        labels: [label],
      });
      logger.info('Label added to issue', { issueNumber, label });
    } catch (error) {
      logger.error('Failed to add label', { error, issueNumber, label });
    }
  }

  async createComment(issueNumber: number, body: string): Promise<{ id: number; html_url: string }> {
    try {
      const { data } = await this.octokit.rest.issues.createComment({
        owner: this.owner,
        repo: this.repo,
        issue_number: issueNumber,
        body,
      });

      logger.info('Comment created on issue', { issueNumber, commentId: data.id });
      return {
        id: data.id,
        html_url: data.html_url,
      };
    } catch (error) {
      logger.error('Failed to create comment', { error, issueNumber });
      throw new Error('Failed to create comment on GitHub issue');
    }
  }

  async searchFiles(query: string): Promise<Array<{ path: string; content: string }>> {
    try {
      const { data } = await this.octokit.rest.search.code({
        q: `${query} repo:${this.owner}/${this.repo}`,
        per_page: 5,
      });

      const results: Array<{ path: string; content: string }> = [];

      for (const item of data.items) {
        try {
          const { data: fileData } = await this.octokit.rest.repos.getContent({
            owner: this.owner,
            repo: this.repo,
            path: item.path,
          });

          if ('content' in fileData) {
            const content = Buffer.from(fileData.content, 'base64').toString('utf-8');
            results.push({
              path: item.path,
              content,
            });
          }
        } catch (err) {
          logger.warn('Failed to fetch file content', { path: item.path });
        }
      }

      return results;
    } catch (error) {
      logger.warn('Code search failed', { error, query });
      return [];
    }
  }
}

export default GitHubClient;
