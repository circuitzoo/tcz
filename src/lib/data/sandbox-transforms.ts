import { authoredRelation } from './authored-relation.js';
import type {
  DescriptionComponent,
  DirectedSuccinctnessRelation,
  GraphData,
  KCLanguage,
  KCOpSupport,
  NodePosition
} from '../types.js';
import { cloneDataset } from './transforms.js';
import { validateDatasetStructure } from './validation/index.js';
import { propagateImplicitRelations, type PropagationOptions } from './propagation/index.js';
import { QUERIES, TRANSFORMATIONS, displayCodeToSafeKey } from './operations.js';
import { generateLanguageId } from '../utils/language-id.js';
import { generateReferenceId } from '../utils/reference-id.js';
import { parseBibtex } from './references.js';
import { collectAssumptions } from './assumptions.js';

export type SandboxOperationType = 'query' | 'transformation';

export type SandboxEdit =
  | {
      kind: 'reference';
      bibtex: string;
    }
  | {
      kind: 'language:new';
      id?: string;
      name: string;
      fullName: string;
      definition: string;
    }
  | {
      kind: 'language:edit';
      languageId: string;
      fullName?: string;
      definition?: string;
    }
  | {
      kind: 'edge';
      sourceId: string;
      targetId: string;
      status: string | null;
      assumption?: string;
      description?: string;
      noPolyDescription?: string;
      quasiDescription?: string;
      /** Whether this positive succinctness claim includes a polynomial-time compiler. */
      translatable?: boolean;
      refs?: string[];
    }
  | {
      kind: 'operation';
      operationType: SandboxOperationType;
      languageId: string;
      operationCode: string;
      complexity: string | null;
      assumption?: string;
      description?: string;
      refs?: string[];
    }
  | {
      kind: 'graph-position';
      languageId: string;
      position: NodePosition;
    };

export interface SandboxState {
  edits: SandboxEdit[];
  active: boolean;
  updatedAt: string;
}

export interface SandboxContributionSubmissionPayload {
  submissionId: string;
  contributor: {
    name: string;
    email: string;
    github?: string;
    note?: string;
  };
  sandbox: {
    edits: SandboxEdit[];
  };
}

export type SandboxEvaluationResult =
  | {
      ok: true;
      graphData: GraphData;
      changedEdgeIds: Set<string>;
      changedOperationCellIds: Set<string>;
      directEdgeIds: Set<string>;
      directOperationCellIds: Set<string>;
    }
  | {
      ok: false;
      error: string;
      changedEdgeIds: Set<string>;
      changedOperationCellIds: Set<string>;
      directEdgeIds: Set<string>;
      directOperationCellIds: Set<string>;
    };

export interface SandboxEvaluationOptions {
  proofMode?: PropagationOptions['proofMode'];
  oldProofSource?: GraphData;
}

export function edgeEditId(sourceId: string, targetId: string): string {
  return `${sourceId}->${targetId}`;
}

export function operationEditId(
  operationType: SandboxOperationType,
  languageId: string,
  operationCode: string
): string {
  const code = operationType === 'transformation' ? displayCodeToSafeKey(operationCode) : operationCode;
  return `${operationType}:${languageId}:${code}`;
}

export function languageEditId(edit: Extract<SandboxEdit, { kind: 'language:new' | 'language:edit' }>): string {
  return edit.kind === 'language:new'
    ? edit.id ?? generateLanguageId(edit.name)
    : edit.languageId;
}

function languageNameMap(data: GraphData): Map<string, string> {
  return new Map(data.languages.map((language) => [language.id, language.name]));
}

function formatSandboxError(message: string, data: GraphData): string {
  const names = languageNameMap(data);
  return message
    .replace(/^Contradiction:\s*/i, '')
    .replace(/\blang_[a-f0-9]+\b/g, (id) => names.get(id) ?? id);
}

function relationSignature(source: GraphData, sourceId: string, targetId: string): string {
  const { adjacencyMatrix } = source;
  const sourceIdx = adjacencyMatrix.indexByLanguage[sourceId];
  const targetIdx = adjacencyMatrix.indexByLanguage[targetId];
  if (sourceIdx === undefined || targetIdx === undefined) return 'missing-language';
  const relation = adjacencyMatrix.matrix[sourceIdx]?.[targetIdx] ?? null;
  if (!relation) return 'null';
  return JSON.stringify({
    status: relation.status ?? null,
    assumption: relation.assumption ?? null,
    translatable: source.translatabilityMatrix?.matrix[sourceIdx]?.[targetIdx]?.status === 'poly'
  });
}

function getOperationSupport(
  data: GraphData,
  operationType: SandboxOperationType,
  languageId: string,
  operationCode: string
): KCOpSupport | null {
  const language = data.languages.find((item) => item.id === languageId);
  if (!language) return null;
  const code = operationType === 'transformation' ? displayCodeToSafeKey(operationCode) : operationCode;
  const operation = operationType === 'query' ? QUERIES[code] : TRANSFORMATIONS[code];
  const map = operationType === 'query'
    ? language.properties?.queries
    : language.properties?.transformations;
  return map?.[code] ?? map?.[operation?.code ?? ''] ?? null;
}

function operationSignature(
  data: GraphData,
  operationType: SandboxOperationType,
  languageId: string,
  operationCode: string
): string {
  const support = getOperationSupport(data, operationType, languageId, operationCode);
  if (!support) return 'null';
  return JSON.stringify({
    complexity: support.complexity ?? null,
    assumption: support.assumption ?? null
  });
}

function hasOwn(object: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(object, key);
}

function cleanOptionalText(value: string | undefined): string | undefined {
  const text = value?.trim();
  return text ? text : undefined;
}

export function getChangedSuccinctnessCellIds(base: GraphData, next: GraphData): Set<string> {
  const ids = new Set([...base.adjacencyMatrix.languageIds, ...next.adjacencyMatrix.languageIds]);
  const changed = new Set<string>();
  for (const sourceId of ids) {
    for (const targetId of ids) {
      if (sourceId === targetId) continue;
      if (relationSignature(base, sourceId, targetId) !== relationSignature(next, sourceId, targetId)) {
        changed.add(edgeEditId(sourceId, targetId));
      }
    }
  }
  return changed;
}

export function getChangedOperationCellIds(base: GraphData, next: GraphData): Set<string> {
  const languageIds = new Set([
    ...base.languages.map((language) => language.id),
    ...next.languages.map((language) => language.id)
  ]);
  const queryCodes = new Set([
    ...Object.keys(QUERIES),
    ...base.languages.flatMap((language) => Object.keys(language.properties?.queries ?? {})),
    ...next.languages.flatMap((language) => Object.keys(language.properties?.queries ?? {}))
  ]);
  const transformationCodes = new Set([
    ...Object.keys(TRANSFORMATIONS),
    ...base.languages.flatMap((language) => Object.keys(language.properties?.transformations ?? {})),
    ...next.languages.flatMap((language) => Object.keys(language.properties?.transformations ?? {}))
  ]);

  const changed = new Set<string>();
  for (const languageId of languageIds) {
    for (const code of queryCodes) {
      if (operationSignature(base, 'query', languageId, code) !== operationSignature(next, 'query', languageId, code)) {
        changed.add(operationEditId('query', languageId, code));
      }
    }
    for (const code of transformationCodes) {
      if (
        operationSignature(base, 'transformation', languageId, code) !==
        operationSignature(next, 'transformation', languageId, code)
      ) {
        changed.add(operationEditId('transformation', languageId, code));
      }
    }
  }
  return changed;
}

export function getDirectSandboxEdgeIds(edits: SandboxEdit[]): Set<string> {
  return new Set(
    edits
      .filter((edit): edit is Extract<SandboxEdit, { kind: 'edge' }> => edit.kind === 'edge')
      .map((edit) => edgeEditId(edit.sourceId, edit.targetId))
  );
}

export function getDirectSandboxOperationCellIds(edits: SandboxEdit[]): Set<string> {
  return new Set(
    edits
      .filter((edit): edit is Extract<SandboxEdit, { kind: 'operation' }> => edit.kind === 'operation')
      .map((edit) => operationEditId(edit.operationType, edit.languageId, edit.operationCode))
  );
}

export function isGraphPositionEdit(edit: SandboxEdit): edit is Extract<SandboxEdit, { kind: 'graph-position' }> {
  return edit.kind === 'graph-position';
}

export function isSemanticSandboxEdit(edit: SandboxEdit): boolean {
  return !isGraphPositionEdit(edit);
}

function ensureLanguageInMatrix(data: GraphData, languageId: string): void {
  const { adjacencyMatrix } = data;
  if (languageId in adjacencyMatrix.indexByLanguage) {
    return;
  }

  const newIndex = adjacencyMatrix.languageIds.length;
  adjacencyMatrix.languageIds.push(languageId);
  adjacencyMatrix.indexByLanguage[languageId] = newIndex;
  for (const row of adjacencyMatrix.matrix) {
    row.push(null);
  }
  adjacencyMatrix.matrix.push(new Array(newIndex + 1).fill(null));
  if (data.translatabilityMatrix) {
    data.translatabilityMatrix.languageIds.push(languageId);
    data.translatabilityMatrix.indexByLanguage[languageId] = newIndex;
    for (const row of data.translatabilityMatrix.matrix) row.push(null);
    data.translatabilityMatrix.matrix.push(new Array(newIndex + 1).fill(null));
  }
}

function setSandboxTranslatability(
  data: GraphData,
  edit: Extract<SandboxEdit, { kind: 'edge' }>,
  status: string | null,
  assumption?: string
): void {
  if (edit.translatable === undefined) return;
  const source = data.adjacencyMatrix.indexByLanguage[edit.sourceId];
  const target = data.adjacencyMatrix.indexByLanguage[edit.targetId];
  if (source === undefined || target === undefined || source === target) return;
  const n = data.adjacencyMatrix.languageIds.length;
  data.translatabilityMatrix ??= {
    languageIds: [...data.adjacencyMatrix.languageIds],
    indexByLanguage: { ...data.adjacencyMatrix.indexByLanguage },
    matrix: Array.from({ length: n }, () => Array(n).fill(null))
  };
  const existing = data.translatabilityMatrix.matrix[source][target];
  if (status === 'poly' && edit.translatable) {
    data.translatabilityMatrix.matrix[source][target] = {
      status: 'poly',
      refs: [...(edit.refs ?? existing?.refs ?? [])],
      ...(edit.description?.trim() && { description: edit.description.trim() }),
      ...(assumption && { assumption }),
      derived: false,
      origin: 'authored'
    };
  } else if (existing?.status === 'poly') {
    data.translatabilityMatrix.matrix[source][target] = null;
  }
}

function applyReferenceEdit(data: GraphData, edit: Extract<SandboxEdit, { kind: 'reference' }>): void {
  const bibtex = edit.bibtex.trim();
  if (!bibtex) return;

  const existingIds = new Set((data.references ?? []).map((reference) => reference.id));
  const parsed = parseBibtex(bibtex);
  const id = parsed.id && parsed.id !== 'unknown'
    ? parsed.id
    : generateReferenceId(bibtex, existingIds);

  if (existingIds.has(id)) return;

  data.references = [
    ...(data.references ?? []),
    {
      id,
      title: parsed.title,
      href: parsed.href,
      bibtex
    }
  ];
}

function applyNewLanguageEdit(data: GraphData, edit: Extract<SandboxEdit, { kind: 'language:new' }>): void {
  const name = edit.name.trim();
  const fullName = edit.fullName.trim();
  const definition = edit.definition.trim();
  if (!name || !fullName || !definition) {
    throw new Error('New language requires name, full name, and definition.');
  }

  const id = edit.id ?? generateLanguageId(name);
  if (data.languages.some((language) => language.id === id || language.name === name)) {
    throw new Error(`Language "${name}" already exists.`);
  }

  const language: KCLanguage = {
    id,
    name,
    fullName,
    definition,
    properties: {
      queries: {},
      transformations: {}
    }
  };

  data.languages.push(language);
  ensureLanguageInMatrix(data, id);
}

function applyLanguageMetadataEdit(data: GraphData, edit: Extract<SandboxEdit, { kind: 'language:edit' }>): void {
  const language = data.languages.find((item) => item.id === edit.languageId);
  if (!language) {
    throw new Error(`Cannot edit unknown language "${edit.languageId}".`);
  }

  if (edit.fullName !== undefined) language.fullName = edit.fullName;
  if (edit.definition !== undefined) language.definition = edit.definition;
}

function applyEdgeEdit(data: GraphData, edit: Extract<SandboxEdit, { kind: 'edge' }>): void {
  const sourceIdx = data.adjacencyMatrix.indexByLanguage[edit.sourceId];
  const targetIdx = data.adjacencyMatrix.indexByLanguage[edit.targetId];
  if (sourceIdx === undefined || targetIdx === undefined || sourceIdx === targetIdx) {
    throw new Error(`Invalid sandbox relation endpoints: ${edit.sourceId} → ${edit.targetId}`);
  }

  const existing = data.adjacencyMatrix.matrix[sourceIdx][targetIdx] ?? null;
  const status = normalizeSandboxEdgeStatus(edit.status, authoredRelation(existing));
  if (!status) {
    data.adjacencyMatrix.matrix[sourceIdx][targetIdx] = null;
    setSandboxTranslatability(data, edit, null);
    return;
  }

  const descriptionText = edgeDescriptionForEdit(edit, existing, status);
  let assumptionText = hasOwn(edit, 'assumption')
    ? cleanOptionalText(edit.assumption)
    : existing?.status === status ? existing.assumption : undefined;
  const relation: DirectedSuccinctnessRelation = {
    status,
    refs: [...(edit.refs ?? (existing?.status === status ? existing.refs : []))],
    ...(descriptionText ? { description: descriptionText } : {}),
    derived: false
  };
  if (status === 'no-poly-quasi') {
    // An empty justification still represents a declared bound. Keeping both
    // components prevents authoredRelation from projecting the edit to one bound.
    const lower = sandboxEdgeComponent(edit, existing, 'noPolyDescription', 'no-poly-unknown-quasi');
    const upper = sandboxEdgeComponent(edit, existing, 'quasiDescription', 'unknown-poly-quasi');
    relation.noPolyDescription = lower;
    relation.quasiDescription = upper;
    relation.refs = [...new Set([...lower.refs, ...upper.refs])];
    const assumptions = new Set([lower.assumption, upper.assumption].filter(Boolean));
    assumptionText = [...assumptions].join(' AND ') || undefined;
  }
  if (assumptionText) {
    relation.assumption = assumptionText;
  }

  data.adjacencyMatrix.matrix[sourceIdx][targetIdx] = relation;
  setSandboxTranslatability(data, edit, status, assumptionText);
}

function sandboxEdgeComponent(
  edit: Extract<SandboxEdit, { kind: 'edge' }>,
  existing: DirectedSuccinctnessRelation | null,
  field: 'noPolyDescription' | 'quasiDescription',
  standaloneStatus: 'no-poly-unknown-quasi' | 'unknown-poly-quasi'
): DescriptionComponent {
  const prior = existing?.status === standaloneStatus ? existing : existing?.[field];
  // A missing assumption on an existing component inherits its parent's.
  // A new component has no such assumption, and null marks an unconditional bound.
  const priorAssumption = prior?.assumption === undefined && prior ? existing?.assumption : prior?.assumption;
  const assumption = hasOwn(edit, 'assumption') ? cleanOptionalText(edit.assumption)
    : priorAssumption;
  const description = field === 'noPolyDescription'
    ? edgeNoPolyDescriptionForEdit(edit, existing)
    : edgeQuasiDescriptionForEdit(edit, existing);
  return {
    description: description ?? '',
    refs: [...(edit.refs ?? prior?.refs ?? [])],
    assumption: assumption ?? null,
    derived: false
  };
}

function normalizeSandboxEdgeStatus(
  status: string | null | undefined,
  existing: DirectedSuccinctnessRelation | null
): string | null {
  if (!status || status === 'unknown-to-us' || status === 'unknown-both' || status === 'unknown') return null;
  if (status === 'not-poly' || status === 'no-poly-unknown-quasi') {
    if (existing?.status === 'unknown-poly-quasi' || existing?.status === 'no-poly-quasi') return 'no-poly-quasi';
    if (existing?.status === 'no-quasi') return 'no-quasi';
    return 'no-poly-unknown-quasi';
  }
  return status;
}

function edgeDescriptionForEdit(
  edit: Extract<SandboxEdit, { kind: 'edge' }>,
  existing: DirectedSuccinctnessRelation | null,
  status: string
): string | undefined {
  if (hasOwn(edit, 'description')) return cleanOptionalText(edit.description);
  if (existing?.status !== status) return undefined;
  return existing.description;
}

function edgeNoPolyDescriptionForEdit(
  edit: Extract<SandboxEdit, { kind: 'edge' }>,
  existing: DirectedSuccinctnessRelation | null
): string | undefined {
  if (hasOwn(edit, 'noPolyDescription')) {
    const text = cleanOptionalText(edit.noPolyDescription);
    const quasiText = hasOwn(edit, 'quasiDescription') ? cleanOptionalText(edit.quasiDescription) : undefined;
    if (existing?.status === 'unknown-poly-quasi' && text === existing.description && !quasiText) {
      return undefined;
    }
    return text;
  }
  if (existing?.status === 'no-poly-quasi') return existing.noPolyDescription?.description;
  if (existing?.status === 'no-poly-unknown-quasi') return existing.description;
  return undefined;
}

function edgeQuasiDescriptionForEdit(
  edit: Extract<SandboxEdit, { kind: 'edge' }>,
  existing: DirectedSuccinctnessRelation | null
): string | undefined {
  if (hasOwn(edit, 'quasiDescription')) {
    const text = cleanOptionalText(edit.quasiDescription);
    if (text) return text;
    const noPolyText = hasOwn(edit, 'noPolyDescription') ? cleanOptionalText(edit.noPolyDescription) : undefined;
    if (existing?.status === 'unknown-poly-quasi' && noPolyText === existing.description) {
      return existing.description;
    }
    return undefined;
  }
  if (existing?.status === 'no-poly-quasi') return existing.quasiDescription?.description;
  if (existing?.status === 'unknown-poly-quasi') return existing.description;
  return undefined;
}

function applyOperationEdit(data: GraphData, edit: Extract<SandboxEdit, { kind: 'operation' }>): void {
  const language = data.languages.find((item) => item.id === edit.languageId);
  if (!language) throw new Error(`Cannot edit an operation on unknown language "${edit.languageId}".`);

  language.properties ??= {};
  const supportMap = edit.operationType === 'query'
    ? (language.properties.queries ??= {})
    : (language.properties.transformations ??= {});
  const operationCode = edit.operationType === 'transformation' ? displayCodeToSafeKey(edit.operationCode) : edit.operationCode;
  const operation = edit.operationType === 'query' ? QUERIES[operationCode] : TRANSFORMATIONS[operationCode];
  if (!operation) throw new Error(`Unknown ${edit.operationType} "${edit.operationCode}".`);
  const displayCode = operation.code;
  const existing = supportMap[operationCode] ?? (displayCode ? supportMap[displayCode] : undefined);

  const complexity = normalizeSandboxOperationComplexity(edit.complexity);
  if (!complexity) {
    delete supportMap[operationCode];
    if (displayCode) delete supportMap[displayCode];
    return;
  }

  if (displayCode && displayCode !== operationCode) {
    delete supportMap[displayCode];
  }

  const refs = edit.refs !== undefined ? [...edit.refs] : [...(existing?.refs ?? [])];
  const description = hasOwn(edit, 'description')
    ? cleanOptionalText(edit.description)
    : existing?.complexity === complexity
      ? existing?.description
      : undefined;
  const assumption = hasOwn(edit, 'assumption')
    ? cleanOptionalText(edit.assumption)
    : existing?.assumption;

  supportMap[operationCode] = {
    ...(description ? { description } : {}),
    complexity,
    refs,
    derived: false,
    ...(assumption ? { assumption } : {})
  };
}

function normalizeSandboxOperationComplexity(complexity: string | null | undefined): string | null {
  if (!complexity || complexity === 'unknown-to-us' || complexity === 'unknown-both' || complexity === 'unknown') return null;
  if (complexity === 'not-poly') return 'no-poly-unknown-quasi';
  return complexity;
}

function applyGraphPositionEdit(data: GraphData, edit: Extract<SandboxEdit, { kind: 'graph-position' }>): void {
  const language = data.languages.find((item) => item.id === edit.languageId);
  if (!language) {
    throw new Error(`Cannot position unknown language "${edit.languageId}".`);
  }
  const { x, y } = edit.position;
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    throw new Error(`Invalid graph position for "${language.name}".`);
  }

  data.defaultNodePositionsByLanguageName ??= {};
  data.defaultNodePositionsByLanguageName[language.name] = { x, y };
}

export function applySandboxGraphPositionEdits(
  base: GraphData,
  edits: Array<Extract<SandboxEdit, { kind: 'graph-position' }>>
): GraphData {
  if (edits.length === 0) return base;
  const merged = cloneDataset(base);
  for (const edit of edits) {
    applyGraphPositionEdit(merged, edit);
  }
  return merged;
}

export function applySandboxEdits(
  base: GraphData,
  edits: SandboxEdit[],
  options: SandboxEvaluationOptions = {}
): SandboxEvaluationResult {
  const directEdgeIds = getDirectSandboxEdgeIds(edits);
  const directOperationCellIds = getDirectSandboxOperationCellIds(edits);

  let merged = base;
  try {
    merged = cloneDataset(base);

    for (const edit of edits) {
      if (edit.kind === 'reference') applyReferenceEdit(merged, edit);
    }
    for (const edit of edits) {
      if (edit.kind === 'language:new') applyNewLanguageEdit(merged, edit);
    }
    for (const edit of edits) {
      if (edit.kind === 'language:edit') applyLanguageMetadataEdit(merged, edit);
    }
    for (const edit of edits) {
      if (edit.kind === 'edge') applyEdgeEdit(merged, edit);
      if (edit.kind === 'operation') applyOperationEdit(merged, edit);
    }
    for (const edit of edits) {
      if (edit.kind === 'graph-position') applyGraphPositionEdit(merged, edit);
    }
    merged.assumptions = collectAssumptions(merged, { includeCanonical: false });

    const validation = validateDatasetStructure(merged);
    if (!validation.ok) {
      const detail = validation.errors?.join('; ') ?? 'unknown structural error';
      throw new Error(`Sandbox edits produced an invalid dataset: ${detail}`);
    }

    const graphData = propagateImplicitRelations(merged, {
      proofMode: options.proofMode ?? 'lazy',
      oldProofSource: options.oldProofSource
    });
    graphData.assumptions = collectAssumptions(graphData, { includeCanonical: false });
    if ((options.proofMode ?? 'lazy') !== 'lazy') {
      const propagatedValidation = validateDatasetStructure(graphData);
      if (!propagatedValidation.ok) {
        const detail = propagatedValidation.errors?.join('; ') ?? 'unknown propagated structural error';
        throw new Error(`Sandbox edits produced an invalid propagated dataset: ${detail}`);
      }
    }

    return {
      ok: true,
      graphData,
      changedEdgeIds: getChangedSuccinctnessCellIds(base, graphData),
      changedOperationCellIds: getChangedOperationCellIds(base, graphData),
      directEdgeIds,
      directOperationCellIds
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      error: formatSandboxError(message, merged),
      changedEdgeIds: new Set(),
      changedOperationCellIds: new Set(),
      directEdgeIds,
      directOperationCellIds
    };
  }
}
