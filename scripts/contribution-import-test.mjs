import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const directory = mkdtempSync(join(tmpdir(), 'tcz-contribution-test-'));
const input = join(directory, 'input.json');
const output = join(directory, 'contribution.json');

function importContribution(value, dispatch = false) {
  writeFileSync(input, JSON.stringify(value));
  return spawnSync(process.execPath, [
    '.github/scripts/import-contribution.mjs', input, output, ...(dispatch ? ['--dispatch'] : [])
  ], { encoding: 'utf8', env: { ...process.env, GITHUB_RUN_ID: '123456' } });
}

try {
  const sandbox = { edits: [{ kind: 'language:new', name: 'Example' }] };
  const contributor = { name: ' Example author ', github: 'example-author', note: 'Sources\n```json\n{}\n```' };
  const dispatched = importContribution({ client_payload: { contributor, sandbox } }, true);
  assert.equal(dispatched.status, 0, dispatched.stderr);
  assert.deepEqual(JSON.parse(readFileSync(output, 'utf8')), {
    submissionId: 'sandbox-123456',
    contributor: { ...contributor, name: 'Example author', email: 'actions@github.com' },
    sandbox
  });

  const badHandle = importContribution({ client_payload: { contributor: { name: 'Example', github: '../bad' }, sandbox } }, true);
  assert.notEqual(badHandle.status, 0);
  assert.match(badHandle.stderr, /Invalid GitHub handle/);
  const empty = importContribution({ client_payload: { contributor, sandbox: { edits: [] } } }, true);
  assert.notEqual(empty.status, 0);
  assert.match(empty.stderr, /must contain sandbox edits/);

  const legacy = importContribution({
    number: 123,
    user: { login: 'github-actions[bot]', type: 'Bot' },
    body: 'Submitted through the Tractable Circuit Zoo sandbox.\n\n```json\n' + JSON.stringify({ sandbox }) + '\n```\n'
  });
  assert.equal(legacy.status, 0, legacy.stderr);
  const imported = JSON.parse(readFileSync(output, 'utf8'));
  assert.equal(imported.submissionId, 'issue-123');
  assert.equal(imported.contributor.name, 'Tractable Circuit Zoo Sandbox');
  assert.deepEqual(imported.sandbox, sandbox);
} finally {
  rmSync(directory, { recursive: true, force: true });
}

console.log('Direct sandbox submissions and legacy issue imports passed.');
