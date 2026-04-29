// Slack command types
export interface SlashCommand {
  commandName: string;
  args: string[];
  channelId: string;
  userId: string;
  responseUrl: string;
}

// Agent result wrapper
export interface AgentResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

// GitHub issue types
export interface GitHubIssue {
  number: number;
  title: string;
  body: string;
  labels: string[];
  state: string;
  html_url: string;
}

// Analysis result from Failed Run Review agent
export interface AnalysisResult {
  issueNumber: number;
  rootCause: string;
  reasoning?: string;
  classification?: 'product_bug' | 'test_bug' | 'flaky' | 'environment' | 'uncertain';
  confidence?: 'high' | 'medium' | 'low';
  affectedCode: Array<{
    file: string;
    snippet: string;
    lineNumbers: string;
  }>;
  recommendations: string[];
}
