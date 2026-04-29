# QA Analyzer MVP

AI-powered root cause analysis for test failures. Slack `/analyze #5` → searches codebase → identifies issue → posts results and tags original issue.

## Setup

```bash
npm install
cp .env.example .env
npm run dev
```

In another terminal:
```bash
ngrok http 3000
```

Add slash command in [Slack app](https://api.slack.com/apps):
- Command: `/analyze`
- URL: `https://your-ngrok-url.ngrok.io/slack/commands`

## Usage

```
/analyze #5
```

## Environment

```
SLACK_BOT_TOKEN
SLACK_SIGNING_SECRET
ANTHROPIC_API_KEY
GITHUB_TOKEN
GITHUB_REPO
GITHUB_OWNER
```

## Commands

```bash
npm run build
npm run dev
LOG_LEVEL=debug npm run dev
```
