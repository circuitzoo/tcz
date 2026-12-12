import { readFileSync, writeFileSync } from 'node:fs';

const [, , inputPath, outputPath, mode] = process.argv;
const input = JSON.parse(readFileSync(inputPath, 'utf8'));
const imported = mode === '--dispatch' ? fromDispatch(input) : fromIssue(input);
writeFileSync(outputPath, JSON.stringify(imported, null, 2));

function fromDispatch(event) {
  const payload = event?.client_payload;
  const name = typeof payload?.contributor?.name === 'string' ? payload.contributor.name.trim() : '';
  const github = payload?.contributor?.github;
  const note = typeof payload?.contributor?.note === 'string' ? payload.contributor.note.trim() : '';
  const runId = process.env.GITHUB_RUN_ID;
  if (!runId || !/^\d+$/.test(runId)) throw new Error('A GitHub Actions run ID is required.');
  if (!name || name.length > 100 || /[\r\n]/.test(name) || note.length > 4000) {
    throw new Error('Provide a contributor name and a summary of at most 4000 characters.');
  }
  if (github !== undefined && !isGithubLogin(github)) throw new Error('Invalid GitHub handle.');

  return {
    submissionId: 'sandbox-' + runId,
    contributor: { name, email: 'actions@github.com', ...(github ? { github } : {}), ...(note ? { note } : {}) },
    sandbox: validateSandbox(payload.sandbox)
  };
}

function isGithubLogin(login) {
  return typeof login === 'string' && /^[a-z0-9][a-z0-9-]{0,38}$/i.test(login);
}

function validateSandbox(sandbox) {
  if (!Array.isArray(sandbox?.edits) || sandbox.edits.length === 0) {
    throw new Error('The contribution must contain sandbox edits.');
  }
  return { edits: sandbox.edits };
}

function fromIssue(issue) {
  if (issue.pull_request || !Number.isSafeInteger(issue.number) || issue.number < 1) {
    throw new Error('Select a GitHub issue.');
  }

  const login = issue.user?.login;
  const sandboxBotIssue = login === 'github-actions[bot]' && issue.user.type === 'Bot' &&
    issue.body?.startsWith('Submitted through the Tractable Circuit Zoo sandbox.\n');
  if (!sandboxBotIssue && !isGithubLogin(login)) {
    throw new Error('The issue must have a GitHub user or the Zoo contribution workflow as its author.');
  }

  const blocks = [...(issue.body ?? '').matchAll(/^```json[ \t]*\r?\n([\s\S]*?)^\x60\x60\x60[ \t]*(?:\r?\n|$)/gm)];
  if (blocks.length !== 1) throw new Error('The issue must contain one fenced JSON block.');
  const { sandbox } = JSON.parse(blocks[0][1]);

  return {
    submissionId: 'issue-' + issue.number,
    contributor: sandboxBotIssue ? {
      name: 'Tractable Circuit Zoo Sandbox',
      email: 'actions@github.com',
      note: 'Submitted in issue #' + issue.number
    } : {
      name: login,
      email: login + '@users.noreply.github.com',
      github: login,
      note: 'Submitted in issue #' + issue.number
    },
    sandbox: validateSandbox(sandbox)
  };
}
