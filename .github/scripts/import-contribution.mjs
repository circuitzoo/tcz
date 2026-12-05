import { readFileSync, writeFileSync } from 'node:fs';

const [, , issuePath, outputPath] = process.argv;
const issue = JSON.parse(readFileSync(issuePath, 'utf8'));
if (issue.pull_request || !Number.isSafeInteger(issue.number) || issue.number < 1) {
  throw new Error('Select a GitHub issue.');
}

const login = issue.user?.login;
if (typeof login !== 'string' || !/^[a-z0-9][a-z0-9-]{0,38}$/i.test(login)) {
  throw new Error('The issue must have a GitHub user as its author.');
}

const blocks = [...(issue.body ?? '').matchAll(/^```json[ \t]*\r?\n([\s\S]*?)^\x60\x60\x60[ \t]*(?:\r?\n|$)/gm)];
if (blocks.length !== 1) throw new Error('The issue must contain one fenced JSON block.');
const { sandbox } = JSON.parse(blocks[0][1]);
if (!Array.isArray(sandbox?.edits) || sandbox.edits.length === 0) {
  throw new Error('The contribution must contain sandbox edits.');
}

writeFileSync(outputPath, JSON.stringify({
  submissionId: 'issue-' + issue.number,
  contributor: {
    name: login,
    email: login + '@users.noreply.github.com',
    github: login,
    note: 'Submitted in issue #' + issue.number
  },
  sandbox
}, null, 2));
