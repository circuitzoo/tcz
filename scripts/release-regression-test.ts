import assert from 'node:assert/strict';
import { initialGraphData } from '../src/lib/data/index.js';
import { authoredRelation } from '../src/lib/data/authored-relation.js';
import { applySandboxEdits, operationEditId, type SandboxEdit } from '../src/lib/data/sandbox-transforms.js';
import { propagateImplicitRelations } from '../src/lib/data/propagation/index.js';
import type { DirectedSuccinctnessRelation, GraphData, KCTranslatabilityMatrix } from '../src/lib/types.js';

const size = (data: GraphData, from: string, to: string) =>
  data.adjacencyMatrix.matrix[data.adjacencyMatrix.indexByLanguage[from]]?.[data.adjacencyMatrix.indexByLanguage[to]];
const translation = (data: GraphData, from: string, to: string) =>
  data.translatabilityMatrix?.matrix[data.adjacencyMatrix.indexByLanguage[from]]?.[data.adjacencyMatrix.indexByLanguage[to]];
const nameToId = new Map(initialGraphData.languages.map((language) => [language.name, language.id]));
const id = (name: string) => {
  const result = nameToId.get(name);
  assert.ok(result, name);
  return result;
};

for (const [from, to, status, existingComponent, newComponent] of [
  ['MODS', 'PI', 'no-poly-unknown-quasi', 'noPolyDescription', 'quasiDescription'],
  ['cSDD', 'nFBDD', 'unknown-poly-quasi', 'quasiDescription', 'noPolyDescription']
] as const) {
  const sourceId = id(from);
  const targetId = id(to);
  const baselineRelation = size(initialGraphData, sourceId, targetId);
  assert.equal(baselineRelation?.status, status);
  const edit: SandboxEdit = { kind: 'edge', sourceId, targetId, status: 'no-poly-quasi' };
  for (const proofMode of ['eager', 'lazy'] as const) {
    const result = applySandboxEdits(initialGraphData, [edit], { proofMode });
    assert.ok(result.ok, result.ok ? '' : result.error);
    const relation = size(result.graphData, sourceId, targetId);
    assert.equal(relation?.status, 'no-poly-quasi');
    assert.deepEqual(relation[existingComponent]?.refs, baselineRelation.refs);
    assert.equal(relation[newComponent]?.description, '');
    assert.deepEqual(relation[newComponent]?.refs, []);
    assert.notEqual(translation(result.graphData, sourceId, targetId)?.status, 'poly');
  }
  assert.equal(size(initialGraphData, sourceId, targetId)?.status, status);
}

// Contribution replay uses lazy propagation before projecting the authored claims back to LaTeX.
const contribution = applySandboxEdits(initialGraphData, [{
  kind: 'reference', bibtex: '@misc{ContributionRegression, title={Contribution regression}, year={2027}}'
}]);
assert.ok(contribution.ok, contribution.ok ? '' : contribution.error);
for (const [from, to] of [
  ['d-SDNNF', 'uOBDD'],
  ['d-SDNNF$_T$', 'uOBDD$_<$'],
  ['DNNF', 'nFBDD'],
  ['SDNNF', 'nOBDD'],
  ['SDNNF$_T$', 'nOBDD$_<$'],
  ['dec-DNNF', 'FBDD'],
  ['dec-SDNNF$_T$', 'nFBDD']
]) {
  const before = authoredRelation(size(initialGraphData, id(from), id(to)));
  const after = authoredRelation(size(contribution.graphData, id(from), id(to)));
  assert.ok(before?.description, `${from} → ${to} must have an authored justification`);
  assert.equal(after?.description, before.description, `${from} → ${to} must preserve the authored justification`);
  assert.deepEqual(after?.refs, before.refs);
  assert.equal(after?.status, before.status);
  assert.equal(after?.assumption, before.assumption);
}

const withdrawn: [string, string, string | undefined][] = [
  ['dec-SDNNF', 'OBDD', 'no-poly-unknown-quasi'],
  ['dec-SDNNF', 'cSDD', undefined],
  ['dec-SDNNF', 'SDD', undefined],
  ['dec-SDNNF', 'TDD', undefined],
  ['dec-SDNNF$_T$', 'OBDD', 'no-poly-unknown-quasi'],
  ['dec-SDNNF$_T$', 'OBDD$_<$', 'no-poly-unknown-quasi'],
  ['dec-SDNNF$_T$', 'cSDD', undefined],
  ['dec-SDNNF$_T$', 'cSDD$_T$', undefined],
  ['dec-SDNNF$_T$', 'SDD', undefined],
  ['dec-SDNNF$_T$', 'SDD$_T$', undefined],
  ['dec-SDNNF$_T$', 'TDD', undefined],
  ['dec-SDNNF$_T$', 'TDD$_T$', undefined]
];
const regenerated = propagateImplicitRelations(structuredClone(initialGraphData));
for (const [from, to, expected] of withdrawn) {
  const relation = size(regenerated, id(from), id(to));
  assert.equal(relation?.status, expected, from + ' to ' + to);
  if (expected) {
    assert.equal(relation?.proof?.rule, 'negative-obstruction');
    assert.ok(relation?.refs.includes('Amarilli_2020'));
  }
}
for (const [from, to] of [
  ['SDNNF', 'nOBDD'], ['d-SDNNF', 'uOBDD'],
  ['SDNNF$_T$', 'nOBDD$_<$'], ['d-SDNNF$_T$', 'uOBDD$_<$'],
  ['dec-DNNF', 'FBDD']
]) {
  const relation = size(regenerated, id(from), id(to));
  assert.equal(relation?.status, 'no-poly-quasi');
  assert.ok(relation.quasiDescription?.refs.length, from + ' to ' + to);
}
assert.ok(regenerated.references.some(({ id }) => id === 'kahdian2027tractable'));
assert.ok(!JSON.stringify(regenerated).includes('TCZ_Forthcoming'));

const ids = ['audit_a', 'audit_b', 'audit_c', 'audit_d'];
const [a, b, c, d] = ids;
const blank = (): GraphData => ({
  languages: ids.map((id) => ({ id, name: id, fullName: id, definition: 'Test language.', properties: { queries: {}, transformations: {} } })),
  references: initialGraphData.references,
  complexities: initialGraphData.complexities,
  relationTypes: initialGraphData.relationTypes,
  adjacencyMatrix: {
    languageIds: ids,
    indexByLanguage: Object.fromEntries(ids.map((id, index) => [id, index])),
    matrix: ids.map(() => ids.map(() => null))
  }
});
const sizeOnly: SandboxEdit = { kind: 'edge', sourceId: a, targetId: b, status: 'poly', translatable: false };
const co: SandboxEdit = { kind: 'operation', languageId: c, operationType: 'query', operationCode: 'CO', complexity: 'poly' };
const cd: SandboxEdit = { kind: 'operation', languageId: c, operationType: 'transformation', operationCode: 'CD', complexity: 'poly' };
const edits: SandboxEdit[] = [
  sizeOnly,
  { kind: 'edge', sourceId: b, targetId: c, status: 'poly', translatable: true, assumption: 'P is not NP' },
  { kind: 'edge', sourceId: b, targetId: d, status: 'unknown-poly-quasi' },
  co, cd
];

const baseline = blank();
const before = JSON.stringify(baseline);
const result = applySandboxEdits(baseline, edits, { proofMode: 'eager' });
assert.ok(result.ok, result.ok ? '' : result.error);
assert.equal(JSON.stringify(baseline), before);
assert.equal(size(result.graphData, a, c)?.status, 'poly');
assert.equal(size(result.graphData, a, c)?.assumption, 'P is not NP');
assert.equal(size(result.graphData, a, d)?.status, 'unknown-poly-quasi');
assert.equal(size(result.graphData, a, d)?.assumption, undefined);
assert.equal(size(result.graphData, c, a), null);
assert.equal(translation(result.graphData, a, b), null);
assert.equal(translation(result.graphData, a, c), null);
assert.equal(translation(result.graphData, b, c)?.assumption, 'P is not NP');
assert.equal(result.graphData.languages[1].properties.queries?.CO?.assumption, 'P is not NP');
assert.equal(result.graphData.languages[0].properties.queries?.CO?.complexity, undefined);
assert.equal(result.graphData.languages[1].properties.transformations?.CD?.complexity, undefined);

const replaced = applySandboxEdits(baseline, edits.filter((edit) => edit !== edits[1]), { proofMode: 'eager' });
assert.ok(replaced.ok);
assert.equal(size(replaced.graphData, a, c), null);
assert.equal(replaced.graphData.languages[1].properties.queries?.CO?.complexity, undefined);

const conflict = applySandboxEdits(baseline, [...edits,
  { kind: 'edge', sourceId: a, targetId: c, status: 'no-quasi' }
]);
assert.ok(!conflict.ok && /must have poly|both/i.test(conflict.error));
assert.equal(JSON.stringify(baseline), before);
assert.ok(!applySandboxEdits(baseline, [{ ...sizeOnly, sourceId: 'invalid' }]).ok);

const conditionalSandboxBase = blank();
conditionalSandboxBase.adjacencyMatrix.matrix[0][1] = {
  status: 'unknown-poly-quasi', assumption: 'H', refs: ['Amarilli_2020'], description: 'Conditional upper bound.'
};
const conditionalDraft = applySandboxEdits(conditionalSandboxBase, [{
  kind: 'edge', sourceId: a, targetId: b, status: 'no-poly-quasi', noPolyDescription: 'Unconditional lower bound.'
}]);
assert.ok(conditionalDraft.ok, conditionalDraft.ok ? '' : conditionalDraft.error);
const mixedDraft = size(conditionalDraft.graphData, a, b);
assert.equal(mixedDraft?.status, 'no-poly-quasi');
assert.equal(mixedDraft.noPolyDescription?.assumption, null);
assert.equal(mixedDraft.quasiDescription?.assumption, 'H');
assert.equal(mixedDraft.quasiDescription?.description, 'Conditional upper bound.');
assert.deepEqual(mixedDraft.quasiDescription?.refs, ['Amarilli_2020']);

const conditionalReplay = structuredClone(conditionalSandboxBase);
conditionalReplay.adjacencyMatrix.matrix[0][2] = { status: 'no-poly-unknown-quasi', refs: [] };
conditionalReplay.adjacencyMatrix.matrix[1][2] = { status: 'poly', refs: [] };
const combinedReplay = size(propagateImplicitRelations(conditionalReplay, { proofMode: 'lazy' }), a, b);
assert.equal(combinedReplay?.status, 'no-poly-quasi');
assert.equal(combinedReplay.noPolyDescription?.derived, true);
assert.equal(combinedReplay.noPolyDescription?.assumption, null);
const replayedAuthoredBound = authoredRelation(combinedReplay);
assert.equal(replayedAuthoredBound?.status, 'unknown-poly-quasi');
assert.equal(replayedAuthoredBound.assumption, 'H');
assert.equal(replayedAuthoredBound.description, 'Conditional upper bound.');
assert.deepEqual(replayedAuthoredBound.refs, ['Amarilli_2020']);

const legacyOperations = blank();
legacyOperations.languages[0].properties.transformations = {
  '∨BC': { complexity: 'poly', assumption: 'H', description: 'Prior justification.', refs: ['Amarilli_2020'] }
};
const operationDraft = applySandboxEdits(legacyOperations, [{
  kind: 'operation', operationType: 'transformation', languageId: a, operationCode: '∨BC',
  complexity: 'poly', assumption: 'Stronger hypothesis'
}]);
assert.ok(operationDraft.ok, operationDraft.ok ? '' : operationDraft.error);
const updatedTransformations = operationDraft.graphData.languages[0].properties.transformations;
assert.equal(updatedTransformations?.['∨BC'], undefined);
assert.equal(updatedTransformations?.OR_BC?.assumption, 'Stronger hypothesis');
assert.equal(updatedTransformations?.OR_BC?.description, 'Prior justification.');
assert.deepEqual(updatedTransformations?.OR_BC?.refs, ['Amarilli_2020']);
assert.deepEqual([...operationDraft.directOperationCellIds], [operationEditId('transformation', a, 'OR_BC')]);

const split = blank();
const put = (from: number, to: number, status: string, assumption?: string) => {
  split.adjacencyMatrix.matrix[from][to] = { status, assumption, refs: [] };
};
put(0, 1, 'no-poly-unknown-quasi');
put(0, 2, 'unknown-poly-quasi', 'P is not NP');
put(2, 1, 'poly');
const first = propagateImplicitRelations(split);
assert.equal(size(first, a, b)?.noPolyDescription?.assumption, null);
assert.equal(size(first, a, b)?.quasiDescription?.assumption, 'P is not NP');
const second = propagateImplicitRelations(first);
assert.equal(size(second, a, b)?.noPolyDescription?.assumption, null);
const withoutConditionalSource = structuredClone(second);
withoutConditionalSource.adjacencyMatrix.matrix[0][2] = null;
const remaining = size(propagateImplicitRelations(withoutConditionalSource), a, b) as DirectedSuccinctnessRelation;
assert.equal(remaining.status, 'no-poly-unknown-quasi');
assert.equal(remaining.assumption, undefined);

// A query obstruction is unconditional here, while the only size obstruction is conditional.
const independentBounds = blank();
independentBounds.adjacencyMatrix.matrix[2][0] = { status: 'poly', assumption: 'H', refs: [] };
independentBounds.adjacencyMatrix.matrix[2][3] = { status: 'no-poly-unknown-quasi', refs: [] };
independentBounds.languages[0].properties.queries = { CO: { complexity: 'no-poly-unknown-quasi', refs: [] } };
independentBounds.languages[3].properties.queries = { CO: { complexity: 'poly', refs: [] } };
const separated = propagateImplicitRelations(independentBounds);
assert.equal(size(separated, a, d)?.assumption, 'H');
assert.equal(size(separated, a, d)?.proof?.rule, 'negative-obstruction');
assert.equal(translation(separated, a, d)?.assumption, undefined);
assert.equal(translation(separated, a, d)?.proof?.rule, 'translation-separation');

// Translation-only facts imply size bounds and translate query results. Translation
// obstructions can compose even without either a query or a size obstruction.
const translationsOnly = blank();
const emptyTranslationMatrix = (): KCTranslatabilityMatrix => ({
  languageIds: ids,
  indexByLanguage: baseline.adjacencyMatrix.indexByLanguage,
  matrix: ids.map(() => ids.map(() => null))
});
translationsOnly.translatabilityMatrix = emptyTranslationMatrix();
const trans = translationsOnly.translatabilityMatrix.matrix;
trans[0][1] = { status: 'poly', refs: [] };
trans[1][2] = { status: 'poly', assumption: 'H', refs: [] };
trans[0][3] = { status: 'no-poly', refs: [] };
translationsOnly.languages[2].properties.queries = { CT: { complexity: 'poly', refs: [] } };
// Use SE for negative transfer to avoid CT implying CO at A.
translationsOnly.languages[0].properties.queries = { SE: { complexity: 'no-poly-unknown-quasi', refs: [] } };
const translated = propagateImplicitRelations(translationsOnly);
assert.equal(size(translated, a, b)?.status, 'poly');
assert.equal(size(translated, a, c)?.assumption, 'H');
assert.equal(size(translated, b, d), null);
assert.equal(translation(translated, b, d)?.proof?.rule, 'negative-obstruction');
assert.equal(translated.languages[0].properties.queries?.CT?.assumption, 'H');
assert.equal(translated.languages[1].properties.queries?.SE?.complexity, 'no-poly-unknown-quasi');
assert.equal(translated.languages[2].properties.queries?.SE?.assumption, 'H');

const alternative = blank();
alternative.translatabilityMatrix = emptyTranslationMatrix();
alternative.translatabilityMatrix.matrix[0][1] = { status: 'poly', assumption: 'H', refs: [] };
alternative.translatabilityMatrix.matrix[0][2] = { status: 'poly', refs: [] };
for (const i of [1, 2]) alternative.languages[i].properties.queries = { CT: { complexity: 'poly', refs: [] } };
const preferred = propagateImplicitRelations(alternative);
const preferredCT = preferred.languages[0].properties.queries?.CT;
assert.equal(preferredCT?.complexity, 'poly');
assert.equal(preferredCT?.assumption, undefined);
assert.deepEqual(preferredCT?.proof?.premises[0], { kind: 'transP', sourceId: a, targetId: c });

const old = structuredClone(preferred);
old.languages[0].properties.queries!.CT = {
  complexity: 'poly', derived: true, origin: 'derived', refs: [], description: 'Obsolete size-only query proof.',
  proof: { rule: 'query-transfer', premises: [
    { kind: 'leP', sourceId: a, targetId: c },
    { kind: 'supportsP', languageId: c, op: 'CT' }
  ] }
};
const refreshed = propagateImplicitRelations(preferred, { oldProofSource: old });
assert.deepEqual(refreshed.languages[0].properties.queries?.CT?.proof, preferredCT?.proof);
assert.doesNotMatch(refreshed.languages[0].properties.queries?.CT?.description ?? '', /Obsolete/);

const batchAlternatives = blank();
batchAlternatives.adjacencyMatrix.matrix[0][1] = { status: 'poly', assumption: 'H', refs: [] };
batchAlternatives.adjacencyMatrix.matrix[0][2] = { status: 'poly', refs: [] };
batchAlternatives.batchClaims = [b, c].map((target, index) => ({
  id: `batch-option-${index}`, opType: 'transformations', op: 'SFO', status: 'poly', refs: [],
  claimTemplate: '', descriptionTemplate: `Witness ${index}`,
  selector: { kind: 'allOf', selectors: [
    { kind: 'list', languageIds: [a] },
    { kind: 'edge', source: { kind: 'current' }, target: { kind: 'language', id: target }, level: 'poly' }
  ] }
}));
const batch = propagateImplicitRelations(batchAlternatives).languages[0].properties.transformations?.SFO;
assert.equal(batch?.assumption, undefined);
assert.equal(batch?.batchId, 'batch-option-1');
assert.deepEqual(batch?.proof, { rule: 'batch', premises: [{ kind: 'leP', sourceId: a, targetId: c }] });

const fixed = regenerated.languages.find((language) => language.id === id('d-SDNNF$_T$'))!;
assert.equal(fixed.properties.queries?.SE?.assumption, undefined);
assert.equal(fixed.properties.queries?.CT?.assumption, undefined);
assert.equal(fixed.properties.transformations?.AND_BC?.origin, 'authored');
assert.deepEqual(fixed.properties.queries?.SE?.proof, {
  rule: 'lemma-forward', premises: ['CT', 'AND_BC'].map((op) => ({ kind: 'supportsP', languageId: fixed.id, op }))
});
assert.equal(fixed.properties.queries?.CT?.proof?.rule, 'query-transfer');
assert.deepEqual(fixed.properties.queries?.CT?.proof?.premises.at(-1), {
  kind: 'supportsP', languageId: id('d-DNNF'), op: 'CT'
});
console.log('Release propagation and sandbox regressions passed.');
