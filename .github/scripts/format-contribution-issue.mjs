import { readFileSync, writeFileSync } from 'node:fs';

const [, , eventPath, outputPath] = process.argv;
const { client_payload: payload } = JSON.parse(readFileSync(eventPath, 'utf8'));
const edits = payload?.sandbox?.edits;
const name = typeof payload?.contributor?.name === 'string' ? payload.contributor.name.trim() : '';
const github = payload?.contributor?.github;
const note = typeof payload?.contributor?.note === 'string' ? payload.contributor.note.trim() : '';

if (!Array.isArray(edits) || edits.length === 0 || !name || name.length > 100 || note.length > 4000) {
  throw new Error('Expected a contributor name and at least one sandbox edit.');
}
if (github !== undefined && (typeof github !== 'string' || !/^[a-z0-9][a-z0-9-]{0,38}$/i.test(github))) {
  throw new Error('Invalid GitHub handle.');
}

const quote = (text) => text.split(/\r\n?|\n/).map((line) => '> ' + line);
const body = [
  'Submitted through the Tractable Circuit Zoo sandbox.',
  '',
  `Contributor${github ? ` ([GitHub profile](https://github.com/${github}))` : ''}`,
  ...quote(name),
  '',
  ...(note ? ['Summary and sources', ...quote(note), ''] : []),
  '```json',
  JSON.stringify({ sandbox: { edits } }, null, 2),
  '```',
  ''
].join('\n');

if (body.length > 65536) throw new Error('The contribution is too large for a GitHub issue.');
writeFileSync(outputPath, body);
