import assert from 'node:assert/strict';
import { canonicalDataset } from '../src/lib/data/canonical.js';
import database from '../src/lib/data/database.json';
import { validateDatasetStructure } from '../src/lib/data/validation/index.js';
import type { ProofAtom, PropagationProof } from '../src/lib/types.js';

const result = validateDatasetStructure(canonicalDataset);
assert.ok(result.ok, result.errors?.join('; '));

const conditioningLemma = (database.operationLemmas ?? []).find((lemma) => lemma.id === 'and-bc-fo-cd');
assert.deepEqual(
  conditioningLemma?.antecedent,
  ['AND_BC', 'FO'],
  'conditioning requires full forgetting after bounded conjunction, not singleton forgetting'
);

const { adjacencyMatrix: sizes, translatabilityMatrix: translations } = canonicalDataset;
const languages = new Map(canonicalDataset.languages.map((language) => [language.id, language]));
assert.ok(translations, 'Expected a separate translatability matrix');

function premiseClaim(atom: ProofAtom) {
  if ('languageId' in atom) {
    const properties = languages.get(atom.languageId)?.properties;
    const claim = properties?.queries?.[atom.op] ?? properties?.transformations?.[atom.op];
    const status = atom.kind === 'supportsP' ? 'poly' : 'no-poly-unknown-quasi';
    if (claim?.complexity === status) return claim;
  } else if (atom.kind === 'transP' || atom.kind === 'notTransP') {
    const claim = translations!.matrix[translations!.indexByLanguage[atom.sourceId]]?.[translations!.indexByLanguage[atom.targetId]];
    if (claim?.status === (atom.kind === 'transP' ? 'poly' : 'no-poly')) return claim;
  } else {
    const claim = sizes.matrix[sizes.indexByLanguage[atom.sourceId]]?.[sizes.indexByLanguage[atom.targetId]];
    if (atom.kind === 'leP' && claim?.status === 'poly') return claim;
    if (atom.kind === 'leQ' && claim && ['poly', 'no-poly-quasi', 'unknown-poly-quasi'].includes(claim.status)) return claim.quasiDescription ?? claim;
    if (atom.kind === 'notLeQ' && claim?.status === 'no-quasi') return claim;
    if (atom.kind === 'notLeP' && claim && ['no-quasi', 'no-poly-quasi', 'no-poly-unknown-quasi'].includes(claim.status)) return claim.noPolyDescription ?? claim;
  }
  assert.fail('Unresolved proof premise: ' + JSON.stringify(atom));
}

type StoredClaim = { assumption?: string | null; proof?: PropagationProof };
const visited = new Set<StoredClaim>();
const visiting = new Set<StoredClaim>();
const assumptions = (claim: StoredClaim) => (claim.assumption ?? '').split(/\s+AND\s+/).filter(Boolean);
function checkCertificate(claim: StoredClaim | null | undefined) {
  if (!claim || visited.has(claim)) return;
  assert.ok(!visiting.has(claim), 'Cycle in published proof premises');
  visiting.add(claim);
  const available = new Set(assumptions(claim));
  for (const premise of claim.proof?.premises ?? []) {
    const dependency = premiseClaim(premise);
    for (const assumption of assumptions(dependency)) {
      assert.ok(available.has(assumption), 'Assumption omitted for premise ' + JSON.stringify(premise));
    }
    checkCertificate(dependency);
  }
  visiting.delete(claim);
  visited.add(claim);
}

for (const claim of sizes.matrix.flat()) {
  checkCertificate(claim?.noPolyDescription);
  checkCertificate(claim?.quasiDescription);
  checkCertificate(claim);
}
translations.matrix.flat().forEach(checkCertificate);
for (const { properties } of languages.values()) {
  Object.values(properties.queries ?? {}).forEach(checkCertificate);
  Object.values(properties.transformations ?? {}).forEach(checkCertificate);
}

console.log('Canonical dataset validation passed.');
