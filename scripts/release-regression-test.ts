import assert from 'node:assert/strict';
import { initialGraphData } from '../src/lib/data/index.js';
import { applySandboxEdits, type SandboxEdit } from '../src/lib/data/sandbox-transforms.js';
import { propagateImplicitRelations } from '../src/lib/data/propagation/index.js';
import type { DirectedSuccinctnessRelation, GraphData } from '../src/lib/types.js';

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
console.log('Release propagation and sandbox regressions passed.');
