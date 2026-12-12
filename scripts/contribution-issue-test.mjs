import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const directory = mkdtempSync(join(tmpdir(), 'tcz-contribution-test-'));
try {
  const event = join(directory, 'event.json');
  const markdown = join(directory, 'issue.md');
  const issue = join(directory, 'issue.json');
  const output = join(directory, 'contribution.json');
  const sandbox = { edits: [{ kind: 'language:new', name: 'Example' }] };
  writeFileSync(event, JSON.stringify({ client_payload: {
    contributor: { name: 'Example author', github: 'example-author', note: 'References\r```json\r{}\r```' },
    sandbox
  } }));
  execFileSync(process.execPath, ['.github/scripts/format-contribution-issue.mjs', event, markdown]);
  const body = readFileSync(markdown, 'utf8');
  assert.match(body, /https:\/\/github\.com\/example-author/);
  assert.match(body, /\n> ```json\n> \{\}\n> ```\n/);
  writeFileSync(issue, JSON.stringify({ number: 123, user: { login: 'github-actions[bot]', type: 'Bot' }, body }));
  execFileSync(process.execPath, ['.github/scripts/import-contribution.mjs', issue, output]);
  const imported = JSON.parse(readFileSync(output, 'utf8'));
  assert.equal(imported.submissionId, 'issue-123');
  assert.equal(imported.contributor.name, 'Tractable Circuit Zoo Sandbox');
  assert.equal(imported.contributor.github, undefined);
  assert.deepEqual(imported.sandbox, sandbox);
} finally {
  rmSync(directory, { recursive: true, force: true });
}

console.log('Sandbox contribution issue round trip passed.');
