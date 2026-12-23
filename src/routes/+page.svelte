<script lang="ts">
  import KCGraph from '$lib/components/KCGraph.svelte';
  import MatrixView from '$lib/components/MatrixView.svelte';
  import OperationsMatrixView from '$lib/components/OperationsMatrixView.svelte';
  import LanguageInfo from '$lib/components/LanguageInfo.svelte';
  import EdgeInfo from '$lib/components/EdgeInfo.svelte';
  import OperationInfo from '$lib/components/OperationInfo.svelte';
  import FilterDrawer from '$lib/components/FilterDrawer.svelte';
  import MathText from '$lib/components/MathText.svelte';

  import { initialGraphData, getAllLanguageFilters, getAllEdgeFilters } from '$lib/data/index.js';
  import { applyFiltersWithParams, computeEffectiveFilterState, extractDeltasFromState, getVisibleFiltersForView, updateDelta, type FilterDeltas } from '$lib/filter-utils.js';
  import type { KCLanguage, LanguageFilter, EdgeFilter, FilterParamValue, FilterStateMap, SelectedEdge, SelectedOperation, SelectedOperationCell, GraphData, ViewMode, NodePosition } from '$lib/types.js';
  import { onMount } from 'svelte';
  import { browser } from '$app/environment';
  import { QUERIES, TRANSFORMATIONS, displayCodeToSafeKey } from '$lib/data/operations.js';
  import { parseBibtex } from '$lib/data/references.js';
  import { generateLanguageId } from '$lib/utils/language-id.js';
  import { createLatexExport } from '$lib/utils/latex-export.js';
  import { loadSandboxState, saveSandboxState, clearSandboxState } from '$lib/sandbox-storage.js';
  import {
    applySandboxEdits,
    applySandboxGraphPositionEdits,
    getDirectSandboxEdgeIds,
    getDirectSandboxOperationCellIds,
    isGraphPositionEdit,
    isSemanticSandboxEdit,
    operationEditId,
    type SandboxEdit,
    type SandboxEvaluationResult,
    type SandboxOperationType
  } from '$lib/data/sandbox-transforms.js';

  const languageFilters = getAllLanguageFilters();
  const edgeFilters = getAllEdgeFilters();
  const FILTER_STORAGE_KEY = 'kcm_filter_deltas_v2';
  const contributionToken = import.meta.env.VITE_GITHUB_CONTRIBUTION_PAT;
  type SandboxWorkerResponse = { id: number; result: SandboxEvaluationResult };

  let selectedNode = $state<KCLanguage | null>(null);
  let selectedEdge = $state<SelectedEdge | null>(null);
  let selectedOperation = $state<SelectedOperation | null>(null);
  let selectedOperationCell = $state<SelectedOperationCell | null>(null);
  let graphNodePositions = $state<Record<string, NodePosition>>({});
  const VIEW_MODES: Array<{ id: ViewMode; label: string }> = [
    { id: 'graph', label: 'Graph' },
    { id: 'succinctness', label: 'Succinctness' },
    { id: 'queries', label: 'Queries' },
    { id: 'transforms', label: 'Transforms' }
  ];
  let viewMode = $state<ViewMode>('graph');
  
  /** Once true, succinctness MatrixView stays in DOM (keep-alive) */
  let succinctnessMounted = $state(false);
  
  // Filter deltas: only user changes from defaults (view-mode-agnostic)
  let filterDeltas = $state<FilterDeltas>(new Map());
  // Effective filter state: defaults for current view + deltas applied on top
  let filterStates = $state<FilterStateMap>(computeEffectiveFilterState(languageFilters, edgeFilters, 'graph', new Map()));
  let filterPersistenceReady = $state(false);
  let showSandboxSubmitModal = $state(false);
  let sandboxEdits = $state<SandboxEdit[]>([]);
  let contributorName = $state('');
  let contributorGithub = $state('');
  let contributionNote = $state('');
  let submittingContribution = $state(false);
  let contributionSubmitted = $state(false);
  let sandboxSubmitError = $state<string | null>(null);
  let isSandboxMode = $state(false);
  let sandboxError = $state<string | null>(null);
  let hydratedSemanticSandboxKey = $state('');
  let hydratedSemanticSandboxEvaluation = $state<SandboxEvaluationResult | null>(null);
  let pendingHydrationKey = '';
  let sandboxHydrationWorker: Worker | null = null;
  let sandboxWorkerRequestId = 0;
  let sandboxPersistenceReady = $state(false);
  let showNewLanguageModal = $state(false);
  let newLanguageKind = $state<'language' | 'class'>('language');
  let newLanguageName = $state('');
  let newLanguageFamilyBase = $state('');
  let newLanguageFamilyParameter = $state('');
  let newLanguageFullName = $state('');
  let newLanguageDefinition = $state('');
  let newLanguageError = $state<string | null>(null);
  let pendingLanguageRemovalId = $state<string | null>(null);
  let sandboxSelection = $state<
    | { kind: 'edge'; sourceId: string; targetId: string }
    | { kind: 'operation'; operationType: SandboxOperationType; languageId: string; operationCode: string }
    | null
  >(null);

  onMount(() => {
    if (!browser) {
      filterPersistenceReady = true;
      return;
    }

    let storedViewMode: string | null = null;
    try { storedViewMode = localStorage.getItem('kcm_view_mode'); } catch { /* storage is optional */ }
    if (storedViewMode === 'graph' || storedViewMode === 'succinctness' || storedViewMode === 'queries' || storedViewMode === 'transforms') {
      viewMode = storedViewMode;
    }
    $effect(() => {
      if (browser) {
        try { localStorage.setItem('kcm_view_mode', viewMode); } catch { /* storage is optional */ }
        if (viewMode === 'succinctness') succinctnessMounted = true;
      }
    });

    // Handle hash-based entity navigation
    function onHashChange() {
      const hash = window.location.hash.replace(/^#/, '');
      if (hash) navigateToHash(hash);
    }
    window.addEventListener('hashchange', onHashChange);
    // Process initial hash on page load
    const initialHash = window.location.hash.replace(/^#/, '');
    if (initialHash) {
      // Defer so data is fully loaded
      queueMicrotask(() => navigateToHash(initialHash));
    }

    const storedSandbox = loadSandboxState();
    if (storedSandbox) {
      const evaluation = applySandboxEdits(initialGraphData, storedSandbox.edits);
      if (evaluation.ok) {
        sandboxEdits = storedSandbox.edits;
        isSandboxMode = storedSandbox.active;
      } else {
        sandboxError = `Stored sandbox edits could not be restored: ${evaluation.error}`;
        clearSandboxState();
      }
    }
    sandboxPersistenceReady = true;

    try {
      const stored = localStorage.getItem(FILTER_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          filterDeltas = new Map(parsed);
          // Recompute effective state for current view mode with restored deltas
          filterStates = computeEffectiveFilterState(languageFilters, edgeFilters, viewMode, filterDeltas);
        }
      } else {
        // Try migrating from old storage format (v1)
        const oldStored = localStorage.getItem('kcm_filter_state_v1');
        if (oldStored) {
          const parsed = JSON.parse(oldStored);
          if (Array.isArray(parsed)) {
            const oldStates: FilterStateMap = new Map(parsed);
            // The legacy format stored every default value. Its false value for
            // poly-display was the former default, not an explicit request to
            // hide quasipolynomial distinctions, so let the new default apply.
            if (oldStates.get('poly-display') === false) {
              oldStates.delete('poly-display');
            }
            filterDeltas = extractDeltasFromState(oldStates, languageFilters, edgeFilters);
            filterStates = computeEffectiveFilterState(languageFilters, edgeFilters, viewMode, filterDeltas);
            // Clean up old key
            localStorage.removeItem('kcm_filter_state_v1');
          }
        }
      }
    } catch (error) {
      console.warn('Failed to restore filter state from storage', error);
    } finally {
      // Always recompute effective state for the (possibly restored) view mode,
      // even when there are no stored deltas / no migration happened.
      filterStates = computeEffectiveFilterState(languageFilters, edgeFilters, viewMode, filterDeltas);
      filterPersistenceReady = true;
    }

    return () => {
      window.removeEventListener('hashchange', onHashChange);
      sandboxHydrationWorker?.terminate();
    };
  });

  function manageModalFocus(panel: HTMLElement) {
    const previous = document.activeElement;
    const controls = () => [...panel.querySelectorAll<HTMLElement>(
      'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea, a[href]'
    )].filter((element) => element.getClientRects().length > 0);
    controls()[0]?.focus();
    function wrapFocus(event: KeyboardEvent) {
      if (event.key !== 'Tab') return;
      const focusable = controls();
      const first = focusable[0];
      const last = focusable.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
    panel.addEventListener('keydown', wrapFocus);
    return {
      destroy() {
        panel.removeEventListener('keydown', wrapFocus);
        if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
      }
    };
  }

  function openSandboxSubmitModal() {
    if (!isSandboxMode || sandboxEdits.length === 0 || sandboxPending || !sandboxEvaluation?.ok) return;
    sandboxSubmitError = null;
    contributionSubmitted = false;
    showSandboxSubmitModal = true;
  }

  function closeSandboxSubmitModal() {
    if (submittingContribution) return;
    showSandboxSubmitModal = false;
    sandboxSubmitError = null;
  }

  async function submitContribution() {
    if (submittingContribution || contributionSubmitted || !sandboxEvaluation?.ok || sandboxPending || !sandboxEdits.length) return;
    if (!contributionToken) {
      sandboxSubmitError = 'GitHub submission is unavailable on this build.';
      return;
    }
    const name = contributorName.trim();
    const github = contributorGithub.trim().replace(/^@/, '');
    const note = contributionNote.trim();
    if (!name || (github && !/^[a-z0-9][a-z0-9-]{0,38}$/i.test(github))) {
      sandboxSubmitError = 'Enter your name and a valid GitHub handle if you include one.';
      return;
    }

    sandboxSubmitError = null;
    submittingContribution = true;
    try {
      const response = await fetch('https://api.github.com/repos/circuitzoo/tcz/dispatches', {
        method: 'POST',
        headers: {
          Accept: 'application/vnd.github+json',
          Authorization: `Bearer ${contributionToken}`,
          'Content-Type': 'application/json',
          'X-GitHub-Api-Version': '2022-11-28'
        },
        body: JSON.stringify({
          event_type: 'data-contribution',
          client_payload: {
            contributor: { name, ...(github ? { github } : {}), note },
            sandbox: { edits: sandboxEdits }
          }
        })
      });
      if (!response.ok) throw new Error(`GitHub rejected the submission (${response.status}). Your draft is saved.`);
      contributionSubmitted = true;
      contributionNote = '';
    } catch (error) {
      sandboxSubmitError = error instanceof Error ? error.message : 'Could not reach GitHub. Your draft is saved.';
    } finally {
      submittingContribution = false;
    }
  }

  const allFilters = $derived([...languageFilters, ...edgeFilters]);

  function requestSandboxHydration(edits: SandboxEdit[]): void {
    if (edits.length === 0) return;
    const key = JSON.stringify(edits);
    if (key === pendingHydrationKey || key === hydratedSemanticSandboxKey) return;
    const id = ++sandboxWorkerRequestId;
    pendingHydrationKey = key;
    try {
      const worker = sandboxHydrationWorker ?? createSandboxHydrationWorker();
      sandboxHydrationWorker = worker;
      worker.postMessage({ id, base: cloneForWorker(initialGraphData), edits: cloneForWorker(edits) });
    } catch {
      failSandboxHydration();
    }
  }

  function createSandboxHydrationWorker(): Worker {
    const worker = new Worker(new URL('$lib/workers/sandbox-hydration.worker.ts', import.meta.url), {
      type: 'module'
    });
    worker.onmessage = (event: MessageEvent<SandboxWorkerResponse>) => {
      const { id, result } = event.data;
      if (id !== sandboxWorkerRequestId) return;
      const key = pendingHydrationKey;
      pendingHydrationKey = '';
      if (key !== JSON.stringify(sandboxEdits.filter(isSemanticSandboxEdit))) return;
      hydratedSemanticSandboxKey = key;
      hydratedSemanticSandboxEvaluation = result;
      if (!isSandboxMode) return;
      if (result.ok) refreshSelectedClaimFromGraph(result.graphData);
      else sandboxError = result.error;
    };
    worker.onerror = worker.onmessageerror = () => {
      if (sandboxHydrationWorker === worker) failSandboxHydration();
    };
    return worker;
  }

  function failSandboxHydration(): void {
    sandboxHydrationWorker?.terminate();
    sandboxHydrationWorker = null;
    sandboxWorkerRequestId += 1;
    pendingHydrationKey = '';
    if (isSandboxMode) sandboxError = 'The sandbox could not finish recomputing. Toggle sandbox mode to retry.';
  }

  function cloneForWorker<T>(value: T): T {
    return JSON.parse(JSON.stringify(value)) as T;
  }

  function evaluateSandboxEditsForDisplay(edits: SandboxEdit[]): SandboxEvaluationResult | null {
    if (edits.length === 0) return null;

    const semanticEdits = edits.filter(isSemanticSandboxEdit);
    const positionEdits = edits.filter(isGraphPositionEdit);
    const semanticEvaluation = JSON.stringify(semanticEdits) === hydratedSemanticSandboxKey
      ? hydratedSemanticSandboxEvaluation
      : null;
    if (semanticEdits.length > 0 && !semanticEvaluation) return null;
    const directEdgeIds = getDirectSandboxEdgeIds(edits);
    const directOperationCellIds = getDirectSandboxOperationCellIds(edits);

    if (semanticEvaluation && !semanticEvaluation.ok) {
      return {
        ...semanticEvaluation,
        directEdgeIds,
        directOperationCellIds
      };
    }

    try {
      const semanticGraphData = semanticEvaluation?.ok ? semanticEvaluation.graphData : initialGraphData;
      const graphData = applySandboxGraphPositionEdits(semanticGraphData, positionEdits);

      return {
        ok: true,
        graphData,
        changedEdgeIds: semanticEvaluation?.ok ? semanticEvaluation.changedEdgeIds : new Set<string>(),
        changedOperationCellIds: semanticEvaluation?.ok
          ? semanticEvaluation.changedOperationCellIds
          : new Set<string>(),
        directEdgeIds,
        directOperationCellIds
      };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : String(error),
        changedEdgeIds: semanticEvaluation?.ok ? semanticEvaluation.changedEdgeIds : new Set<string>(),
        changedOperationCellIds: semanticEvaluation?.ok
          ? semanticEvaluation.changedOperationCellIds
          : new Set<string>(),
        directEdgeIds,
        directOperationCellIds
      };
    }
  }

  const sandboxEvaluation = $derived<SandboxEvaluationResult | null>(
    evaluateSandboxEditsForDisplay(sandboxEdits)
  );
  const sandboxEditSummaries = $derived(
    sandboxEdits.map((edit, index) => ({ edit, index, summary: summarizeSandboxEdit(edit) }))
  );
  const activeSandboxGraphData = $derived(
    isSandboxMode && sandboxEvaluation?.ok ? sandboxEvaluation.graphData : null
  );

  // Compute filtered graph data reactively
  const baseGraphData = $derived(activeSandboxGraphData || initialGraphData);
  const filteredGraphData = $derived(applyFiltersWithParams(baseGraphData, languageFilters, edgeFilters, filterStates, viewMode));
  const graphFilterStates = $derived(computeEffectiveFilterState(languageFilters, edgeFilters, 'graph', filterDeltas));
  const sandboxSidebarEditingEnabled = $derived(isSandboxMode && viewMode !== 'graph');
  const displayedBaseGraphData = $derived(baseGraphData);
  const displayedFilteredGraphData = $derived(
    viewMode === 'graph'
      ? applyFiltersWithParams(baseGraphData, languageFilters, edgeFilters, graphFilterStates, 'graph')
      : filteredGraphData
  );
  const showQuasipolynomialSandboxOptions = $derived(filterStates.get('poly-display') === true);
  function handleGraphNodePositionsChange(positions: Record<string, NodePosition>) {
    graphNodePositions = positions;
  }

  function downloadCurrentLatexExport() {
    if (!browser) return;
    const data = viewMode === 'graph' ? displayedFilteredGraphData : filteredGraphData;
    const latexExport = createLatexExport(viewMode, data, {
      nodePositions: viewMode === 'graph' ? graphNodePositions : undefined
    });
    const blob = new Blob([latexExport.content], { type: 'text/x-tex;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = latexExport.filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  }

  function hasBaseEdge(sourceId: string, targetId: string) {
    const { adjacencyMatrix } = displayedBaseGraphData;
    const sourceIdx = adjacencyMatrix.indexByLanguage[sourceId];
    const targetIdx = adjacencyMatrix.indexByLanguage[targetId];
    if (sourceIdx === undefined || targetIdx === undefined) return false;
    return Boolean(adjacencyMatrix.matrix[sourceIdx]?.[targetIdx] || adjacencyMatrix.matrix[targetIdx]?.[sourceIdx]);
  }

  const currentSemanticSandboxKey = $derived(JSON.stringify(sandboxEdits.filter(isSemanticSandboxEdit)));
  const currentSandboxIsHydrated = $derived(
    hydratedSemanticSandboxKey === currentSemanticSandboxKey
    && hydratedSemanticSandboxEvaluation?.ok === true
  );
  const sandboxPending = $derived(
    isSandboxMode && currentSemanticSandboxKey !== '[]' && hydratedSemanticSandboxKey !== currentSemanticSandboxKey
  );
  const sandboxChangedSuccinctnessCellIds = $derived(
    isSandboxMode && currentSandboxIsHydrated && sandboxEvaluation?.ok
      ? sandboxEvaluation.changedEdgeIds
      : new Set<string>()
  );
  const sandboxChangedOperationCellIds = $derived(
    isSandboxMode && currentSandboxIsHydrated && sandboxEvaluation?.ok
      ? sandboxEvaluation.changedOperationCellIds
      : new Set<string>()
  );
  const directSandboxEdgeIds = $derived(
    isSandboxMode && sandboxEvaluation?.ok ? sandboxEvaluation.directEdgeIds : new Set<string>()
  );
  const directSandboxOperationCellIds = $derived(
    isSandboxMode && sandboxEvaluation?.ok ? sandboxEvaluation.directOperationCellIds : new Set<string>()
  );
  // Purple preview highlighting is reserved for inferred consequences. Direct
  // contributor edits use the blue sandbox-direct treatment instead.
  const highlightedSuccinctnessCellIds = $derived.by(() => new Set(
    [...sandboxChangedSuccinctnessCellIds].filter((id) => !directSandboxEdgeIds.has(id))
  ));

  $effect(() => {
    if (!isSandboxMode) return;
    const semanticEdits = sandboxEdits.filter(isSemanticSandboxEdit);
    requestSandboxHydration(semanticEdits);
  });

  function clearSelectedCells() {
    selectedEdge = null;
    selectedOperation = null;
    selectedOperationCell = null;
  }

  function handleSetSandboxMode(enabled: boolean) {
    if (isSandboxMode === enabled) return;
    isSandboxMode = enabled;
    selectedNode = null;
    clearSelectedCells();
    closeSandboxSubmitModal();
    sandboxSelection = null;
    sandboxError = null;
    if (enabled && hydratedSemanticSandboxEvaluation?.ok === false) hydratedSemanticSandboxKey = '';
  }

  function handleResetSandbox() {
    sandboxEdits = [];
    sandboxSelection = null;
    sandboxError = null;
    clearSandboxState();
    clearSelectedCells();
  }

  function handleRemoveSandboxEdit(index: number) {
    const nextEdits = sandboxEdits.filter((_, editIndex) => editIndex !== index);
    const applied = commitSandboxEdits(nextEdits);
    if (!applied) return;

    if (nextEdits.length === 0) {
      showSandboxSubmitModal = false;
    }
    sandboxSubmitError = null;
    clearSelectedCells();
  }

  function isDraftLanguageEdit(edit: SandboxEdit, languageId: string): boolean {
    return edit.kind === 'language:new' && (edit.id ?? generateLanguageId(edit.name)) === languageId;
  }

  function handleRemoveSandboxLanguage(languageId: string) {
    if (!sandboxEdits.some((edit) => isDraftLanguageEdit(edit, languageId))) return;
    pendingLanguageRemovalId = languageId;
  }

  function cancelRemoveSandboxLanguage() {
    pendingLanguageRemovalId = null;
  }

  function confirmRemoveSandboxLanguage() {
    const languageId = pendingLanguageRemovalId;
    if (!languageId) return;
    pendingLanguageRemovalId = null;

    const nextEdits = sandboxEdits.filter((edit) => {
      if (isDraftLanguageEdit(edit, languageId)) return false;
      if (edit.kind === 'language:edit') return edit.languageId !== languageId;
      if (edit.kind === 'edge') return edit.sourceId !== languageId && edit.targetId !== languageId;
      if (edit.kind === 'operation') return edit.languageId !== languageId;
      if (edit.kind === 'graph-position') return edit.languageId !== languageId;
      return true;
    });

    const applied = commitSandboxEdits(nextEdits);
    if (!applied) return;

    if (selectedNode?.id === languageId) selectedNode = null;
    if (selectedEdge?.source === languageId || selectedEdge?.target === languageId) selectedEdge = null;
    if (selectedOperationCell?.language.id === languageId) selectedOperationCell = null;
    if (
      sandboxSelection?.kind === 'edge' &&
      (sandboxSelection.sourceId === languageId || sandboxSelection.targetId === languageId)
    ) {
      sandboxSelection = null;
    }
    if (sandboxSelection?.kind === 'operation' && sandboxSelection.languageId === languageId) {
      sandboxSelection = null;
    }
  }

  const pendingLanguageRemovalName = $derived(
    pendingLanguageRemovalId ? sandboxLanguageName(pendingLanguageRemovalId) : ''
  );

  function sandboxLanguageName(languageId: string): string {
    const draftLanguage = sandboxEdits.find(
      (edit): edit is Extract<SandboxEdit, { kind: 'language:new' }> =>
        edit.kind === 'language:new' && edit.id === languageId
    );
    return draftLanguage?.name ?? initialGraphData.languages.find((language) => language.id === languageId)?.name ?? languageId;
  }

  function operationDisplayName(operationType: SandboxOperationType, operationCode: string): string {
    const catalog = operationType === 'query' ? QUERIES : TRANSFORMATIONS;
    const operation = catalog[operationCode] ?? Object.values(catalog).find((candidate) => candidate.code === operationCode);
    return operation ? `${operation.code} (${operation.label})` : operationCode;
  }

  function operationCatalogEntry(operationType: SandboxOperationType, operationCode: string) {
    const catalog = operationType === 'query' ? QUERIES : TRANSFORMATIONS;
    const entry = catalog[operationCode] ?? Object.values(catalog).find((candidate) => candidate.code === operationCode);
    const safeKey = Object.entries(catalog).find(([, candidate]) => candidate.code === operationCode)?.[0] ?? operationCode;
    return entry ? { entry, safeKey } : null;
  }

  function refreshSelectedOperationCell(
    graphData: GraphData,
    operationType: SandboxOperationType,
    languageId: string,
    operationCode: string
  ): void {
    if (
      selectedOperationCell?.operationType !== operationType ||
      selectedOperationCell.language.id !== languageId
    ) {
      return;
    }
    const catalogEntry = operationCatalogEntry(operationType, operationCode);
    if (!catalogEntry) return;
    if (
      selectedOperationCell.operationCode !== operationCode &&
      selectedOperationCell.operationCode !== catalogEntry.entry.code &&
      selectedOperationCell.operationCode !== catalogEntry.safeKey
    ) {
      return;
    }
    const language = graphData.languages.find((item) => item.id === languageId);
    if (!language) return;
    const supportMap = operationType === 'query'
      ? language.properties?.queries
      : language.properties?.transformations;
    const support = supportMap?.[catalogEntry.safeKey] ?? supportMap?.[catalogEntry.entry.code];
    selectedOperationCell = {
      ...selectedOperationCell,
      language,
      operationCode: catalogEntry.entry.code,
      operationLabel: catalogEntry.entry.label,
      support: support
        ? {
            code: catalogEntry.entry.code,
            label: catalogEntry.entry.label,
            ...support
          }
        : {
            code: catalogEntry.entry.code,
            label: catalogEntry.entry.label,
            complexity: 'unknown-to-us',
            refs: []
          }
    };
  }

  function refreshSelectedEdge(graphData: GraphData, sourceId: string, targetId: string): void {
    if (selectedEdge?.source !== sourceId || selectedEdge.target !== targetId) return;
    const sourceIdx = graphData.adjacencyMatrix.indexByLanguage[sourceId];
    const targetIdx = graphData.adjacencyMatrix.indexByLanguage[targetId];
    if (sourceIdx === undefined || targetIdx === undefined) return;
    const sourceLang = graphData.languages.find((language) => language.id === sourceId);
    const targetLang = graphData.languages.find((language) => language.id === targetId);
    if (!sourceLang || !targetLang) return;

    const forward = graphData.adjacencyMatrix.matrix[sourceIdx]?.[targetIdx] ?? null;
    const backward = graphData.adjacencyMatrix.matrix[targetIdx]?.[sourceIdx] ?? null;
    selectedEdge = {
      ...selectedEdge,
      sourceName: sourceLang.name,
      targetName: targetLang.name,
      forward,
      backward,
      refs: [
        ...(forward?.refs ?? []),
        ...(backward?.refs ?? [])
      ]
    };
  }

  function refreshSelectedClaimFromGraph(graphData: GraphData): void {
    if (selectedNode) selectedNode = graphData.languages.find((language) => language.id === selectedNode?.id) ?? null;
    if (selectedEdge) {
      refreshSelectedEdge(graphData, selectedEdge.source, selectedEdge.target);
    }
    if (selectedOperationCell) {
      refreshSelectedOperationCell(
        graphData,
        selectedOperationCell.operationType,
        selectedOperationCell.language.id,
        selectedOperationCell.operationCode
      );
    }
  }

  function summarizeSandboxEdit(edit: SandboxEdit): string {
    if (edit.kind === 'language:new') {
      return `New language: ${edit.name}`;
    }
    if (edit.kind === 'language:edit') {
      const parts = [
        edit.fullName ? 'full name updated' : '',
        edit.definition ? 'definition updated' : ''
      ].filter(Boolean);
      return `Language: ${sandboxLanguageName(edit.languageId)}${parts.length ? ` (${parts.join(', ')})` : ''}`;
    }
    if (edit.kind === 'edge') {
      return `Relationship: ${sandboxLanguageName(edit.sourceId)} to ${sandboxLanguageName(edit.targetId)}`;
    }
    if (edit.kind === 'operation') {
      return `Operation: ${operationDisplayName(edit.operationType, edit.operationCode)} on ${sandboxLanguageName(edit.languageId)}`;
    }
    if (edit.kind === 'graph-position') {
      return `Graph position: ${sandboxLanguageName(edit.languageId)}`;
    }

    const parsed = parseBibtex(edit.bibtex);
    return `Reference: ${parsed.id && parsed.id !== 'unknown' ? parsed.id : 'new BibTeX entry'}`;
  }

  function isSameSandboxTarget(a: SandboxEdit, b: SandboxEdit): boolean {
    if (a.kind !== b.kind) return false;
    if (a.kind === 'reference' && b.kind === 'reference') {
      return a.bibtex === b.bibtex;
    }
    if (a.kind === 'language:new' && b.kind === 'language:new') {
      return (a.id ?? generateLanguageId(a.name)) === (b.id ?? generateLanguageId(b.name));
    }
    if (a.kind === 'language:edit' && b.kind === 'language:edit') {
      return a.languageId === b.languageId;
    }
    if (a.kind === 'edge' && b.kind === 'edge') {
      return a.sourceId === b.sourceId && a.targetId === b.targetId;
    }
    if (a.kind === 'operation' && b.kind === 'operation') {
      return operationEditId(a.operationType, a.languageId, a.operationCode)
        === operationEditId(b.operationType, b.languageId, b.operationCode);
    }
    if (a.kind === 'graph-position' && b.kind === 'graph-position') {
      return a.languageId === b.languageId;
    }
    return false;
  }

  function resetNewLanguageForm() {
    newLanguageKind = 'language';
    newLanguageName = '';
    newLanguageFamilyBase = '';
    newLanguageFamilyParameter = '';
    newLanguageFullName = '';
    newLanguageDefinition = '';
    newLanguageError = null;
  }

  function closeNewLanguageModal() {
    showNewLanguageModal = false;
    resetNewLanguageForm();
  }

  function getNewLanguageDisplayName(): string {
    if (newLanguageKind === 'class') {
      const base = newLanguageFamilyBase.trim();
      const parameter = newLanguageFamilyParameter.trim();
      return base && parameter ? `${base}$_${parameter}$` : '';
    }
    return newLanguageName.trim();
  }

  const newLanguageNamePlaceholder = $derived('DNNF');
  const newLanguageFullNamePlaceholder = $derived(
    newLanguageKind === 'class'
        ? 'Ordered Binary Decision Diagram (wrt a fixed variable order)'
        : 'Decomposable Negation Normal Form'
  );
  const newLanguageDefinitionPlaceholder = $derived(
    newLanguageKind === 'class'
      ? 'For each fixed variable order $<$, binary decision diagrams such that each root-to-sink path tests each variable at most once and the variables appear in the order $<$.\n\nExample LaTeX: $x_1 < x_2 < \\cdots < x_n$'
      : 'Boolean circuits with AND and OR gates, literals as inputs, and whose AND gates are \\emph{decomposable} (children mention disjoint sets of variables).\n\nExample LaTeX: $f = g \\land h$'
  );

  function handleAddLanguageSubmit() {
    const name = getNewLanguageDisplayName();
    const fullName = newLanguageFullName.trim();
    const definition = newLanguageDefinition.trim();

    if (!name || !fullName || !definition) {
      newLanguageError = 'Name, full name, and definition are required.';
      return;
    }

    const id = generateLanguageId(name);
    const edit: SandboxEdit = {
      kind: 'language:new',
      id,
      name,
      fullName,
      definition
    };

    const applied = commitSandboxEdits(nextSandboxEditsFor(edit));
    if (!applied) {
      newLanguageError = sandboxError ?? 'Unable to add language.';
      return;
    }

    closeNewLanguageModal();
  }

  function commitSandboxEdits(nextEdits: SandboxEdit[], { referenceOnly = false } = {}): boolean {
    if (nextEdits.length === 0) {
      sandboxEdits = [];
      sandboxError = null;
      refreshSelectedClaimFromGraph(initialGraphData);
      return true;
    }

    const evaluation = applySandboxEdits(initialGraphData, nextEdits);
    if (!evaluation.ok) {
      sandboxError = evaluation.error;
      return false;
    }

    if (referenceOnly) {
      const cache = currentSandboxIsHydrated ? hydratedSemanticSandboxEvaluation : null;
      const previousGraph = cache?.ok ? cache.graphData
        : !sandboxEdits.some(isSemanticSandboxEdit) ? initialGraphData : null;
      if (previousGraph) {
        // Adding a reference leaves proofs intact. Keep the editor mounted with the updated catalog.
        hydratedSemanticSandboxEvaluation = {
          ...evaluation,
          graphData: { ...previousGraph, references: evaluation.graphData.references }
        };
        hydratedSemanticSandboxKey = JSON.stringify(nextEdits.filter(isSemanticSandboxEdit));
      }
    }
    sandboxEdits = nextEdits;
    sandboxError = null;
    if (!nextEdits.some(isSemanticSandboxEdit)) refreshSelectedClaimFromGraph(initialGraphData);
    return true;
  }

  function nextSandboxEditsFor(edit: SandboxEdit): SandboxEdit[] {
    const retainedEdits = sandboxEdits.filter((existing) => !isSameSandboxTarget(existing, edit));
    if (
      (edit.kind === 'edge' && !edit.status) ||
      (edit.kind === 'operation' && !edit.complexity)
    ) {
      return retainedEdits;
    }
    return [...retainedEdits, edit];
  }

  function canonicalGraphPosition(languageId: string): NodePosition | null {
    const language = initialGraphData.languages.find((item) => item.id === languageId);
    if (!language) return null;
    const position = initialGraphData.defaultNodePositionsByLanguageName?.[language.name];
    return position ? { x: position.x, y: position.y } : null;
  }

  function isSameGraphPosition(a: NodePosition | null, b: NodePosition): boolean {
    if (!a) return false;
    return Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5;
  }

  function commitSandboxPositionEdits(nextEdits: SandboxEdit[]): boolean {
    const invalidPosition = nextEdits.find(
      (edit) =>
        edit.kind === 'graph-position' &&
        (!edit.languageId ||
          !Number.isFinite(edit.position.x) ||
          !Number.isFinite(edit.position.y))
    );
    if (invalidPosition) {
      sandboxError = 'Invalid graph position edit.';
      return false;
    }

    sandboxEdits = nextEdits;
    sandboxError = null;
    return true;
  }

  function handleSandboxNodePositionsChange(
    updates: Array<{ languageId: string; position: NodePosition }>
  ) {
    if (!isSandboxMode) return;
    const normalized = updates.filter(({ languageId, position }) =>
      languageId &&
      Number.isFinite(position.x) &&
      Number.isFinite(position.y)
    );
    if (normalized.length === 0) return;

    const updatedLanguageIds = new Set(normalized.map((update) => update.languageId));
    const retained = sandboxEdits.filter((edit) =>
      !(edit.kind === 'graph-position' && updatedLanguageIds.has(edit.languageId))
    );
    const positionEdits: SandboxEdit[] = normalized
      .filter(({ languageId, position }) => !isSameGraphPosition(canonicalGraphPosition(languageId), position))
      .map(({ languageId, position }) => ({
        kind: 'graph-position',
        languageId,
        position: {
          x: Math.round(position.x),
          y: Math.round(position.y)
        }
      }));

    commitSandboxPositionEdits([...retained, ...positionEdits]);
  }

  function handleSandboxNodePositionsReset(languageIds: string[]) {
    if (!isSandboxMode || languageIds.length === 0) return;
    const resetIds = new Set(languageIds);
    commitSandboxPositionEdits(
      sandboxEdits.filter((edit) => !(edit.kind === 'graph-position' && resetIds.has(edit.languageId)))
    );
  }

  function handleSandboxApply(edit: SandboxEdit): boolean {
    const nextEdits = nextSandboxEditsFor(edit);
    return commitSandboxEdits(nextEdits);
  }

  function handleSandboxEdgeStatusChange(sourceId: string, targetId: string, status: string | null): boolean {
    const existing = sandboxEdits.find(
      (edit): edit is Extract<SandboxEdit, { kind: 'edge' }> =>
        edit.kind === 'edge' && edit.sourceId === sourceId && edit.targetId === targetId
    );
    const translations = initialGraphData.translatabilityMatrix;
    const sourceIndex = translations?.indexByLanguage[sourceId];
    const targetIndex = translations?.indexByLanguage[targetId];
    const baselineTranslator = sourceIndex !== undefined && targetIndex !== undefined
      && translations?.matrix[sourceIndex]?.[targetIndex]?.status === 'poly';
    const noPolyDescription = existing?.status === 'no-poly-unknown-quasi'
      ? existing.description : existing?.noPolyDescription;
    const quasiDescription = existing?.status === 'unknown-poly-quasi'
      ? existing.description : existing?.quasiDescription;
    const description = status === existing?.status ? existing?.description
      : status === 'no-poly-unknown-quasi' ? noPolyDescription
      : status === 'unknown-poly-quasi' ? quasiDescription
      : undefined;
    const edit: Extract<SandboxEdit, { kind: 'edge' }> = {
      kind: 'edge',
      sourceId,
      targetId,
      status,
      ...(existing?.assumption !== undefined ? { assumption: existing.assumption } : {}),
      ...(description !== undefined ? { description } : {}),
      ...(status === 'no-poly-quasi' && noPolyDescription !== undefined ? { noPolyDescription } : {}),
      ...(status === 'no-poly-quasi' && quasiDescription !== undefined ? { quasiDescription } : {}),
      ...(status === 'poly'
        ? { translatable: existing?.translatable ?? baselineTranslator }
        : existing?.translatable !== undefined ? { translatable: existing.translatable } : {}),
      ...(existing?.refs !== undefined ? { refs: existing.refs } : {})
    };
    const applied = commitSandboxEdits(nextSandboxEditsFor(edit));
    if (applied) sandboxSelection = null;
    return applied;
  }

  function handleSandboxEdgeMetadataEdit(
    sourceId: string,
    targetId: string,
    edit: {
      status: string | null;
      assumption?: string;
      description?: string;
      noPolyDescription?: string;
      quasiDescription?: string;
      translatable?: boolean;
    }
  ) {
    const previous = sandboxEdits.find(
      (entry): entry is Extract<SandboxEdit, { kind: 'edge' }> =>
        entry.kind === 'edge' && entry.sourceId === sourceId && entry.targetId === targetId
    );
    return handleSandboxApply({
      ...previous,
      kind: 'edge',
      sourceId,
      targetId,
      ...edit
    });
  }

  function handleSandboxOperationStatusChange(
    operationType: SandboxOperationType,
    languageId: string,
    operationCode: string,
    complexity: string | null
  ): boolean {
    const editOperationCode = operationType === 'transformation' ? displayCodeToSafeKey(operationCode) : operationCode;
    const target = operationEditId(operationType, languageId, operationCode);
    const existing = sandboxEdits.find(
      (edit): edit is Extract<SandboxEdit, { kind: 'operation' }> =>
        edit.kind === 'operation' &&
        operationEditId(edit.operationType, edit.languageId, edit.operationCode) === target
    );
    const edit: Extract<SandboxEdit, { kind: 'operation' }> = {
      kind: 'operation',
      operationType,
      languageId,
      operationCode: editOperationCode,
      complexity,
      ...(existing?.assumption !== undefined ? { assumption: existing.assumption } : {}),
      ...(existing?.description !== undefined ? { description: existing.description } : {}),
      ...(existing?.refs !== undefined ? { refs: existing.refs } : {})
    };
    const nextEdits = nextSandboxEditsFor(edit);
    const applied = commitSandboxEdits(nextEdits);
    if (applied) sandboxSelection = null;
    return applied;
  }

  function handleSandboxOperationMetadataEdit(
    operationType: SandboxOperationType,
    languageId: string,
    operationCode: string,
    edit: { complexity: string | null; assumption?: string; description?: string }
  ) {
    const editOperationCode = operationType === 'transformation'
      ? displayCodeToSafeKey(operationCode)
      : operationCode;
    const applied = handleSandboxApply({
      kind: 'operation',
      operationType,
      languageId,
      operationCode: editOperationCode,
      ...edit
    });
    if (
      applied &&
      selectedOperationCell?.language.id === languageId &&
      (selectedOperationCell.operationCode === operationCode ||
        selectedOperationCell.operationCode === editOperationCode)
    ) {
      selectedOperationCell = {
        ...selectedOperationCell,
        support: {
          ...selectedOperationCell.support,
          complexity: edit.complexity ?? 'unknown-to-us',
          assumption: edit.assumption,
          description: edit.description
        }
      };
    }
  }

  function handleSandboxEdgeReset(sourceId: string, targetId: string) {
    commitSandboxEdits(
      sandboxEdits.filter((edit) =>
        !(edit.kind === 'edge' && edit.sourceId === sourceId && edit.targetId === targetId)
      )
    );
  }

  function handleSandboxOperationReset(
    operationType: SandboxOperationType,
    languageId: string,
    operationCode: string
  ) {
    const target = operationEditId(operationType, languageId, operationCode);
    commitSandboxEdits(
      sandboxEdits.filter((edit) =>
        !(
          edit.kind === 'operation' &&
          operationEditId(edit.operationType, edit.languageId, edit.operationCode) === target
        )
      )
    );
  }

  function handleSandboxLanguageReset(languageId: string) {
    const applied = commitSandboxEdits(
      sandboxEdits.filter((edit) => !(edit.kind === 'language:edit' && edit.languageId === languageId))
    );
    if (applied && selectedNode?.id === languageId) {
      selectedNode = initialGraphData.languages.find((language) => language.id === languageId) ?? selectedNode;
    }
  }

  function handleSandboxLanguageEdit(languageId: string, fields: { name?: string; fullName?: string; definition?: string }) {
    const draftIndex = sandboxEdits.findIndex((edit) => isDraftLanguageEdit(edit, languageId));
    if (draftIndex >= 0) {
      const draftLanguage = sandboxEdits[draftIndex] as Extract<SandboxEdit, { kind: 'language:new' }>;
      const updatedDraft: Extract<SandboxEdit, { kind: 'language:new' }> = {
        ...draftLanguage,
        id: draftLanguage.id ?? languageId,
        name: fields.name ?? draftLanguage.name,
        fullName: fields.fullName ?? draftLanguage.fullName,
        definition: fields.definition ?? draftLanguage.definition
      };
      const nextEdits = [
        ...sandboxEdits.slice(0, draftIndex),
        updatedDraft,
        ...sandboxEdits.slice(draftIndex + 1)
      ];
      const applied = commitSandboxEdits(nextEdits);
      if (applied && selectedNode?.id === languageId) {
        selectedNode = {
          ...selectedNode,
          name: updatedDraft.name,
          fullName: updatedDraft.fullName,
          definition: updatedDraft.definition
        };
      }
      return;
    }

    const { name: _ignoredName, ...metadataFields } = fields;
    const applied = handleSandboxApply({
      kind: 'language:edit',
      languageId,
      ...metadataFields
    });
    if (applied && selectedNode?.id === languageId) {
      selectedNode = {
        ...selectedNode,
        ...metadataFields
      };
    }
  }

  function handleSandboxReferenceAdd(bibtex: string): string | null {
    const parsed = parseBibtex(bibtex);
    if (!parsed.id || parsed.id === 'unknown') return null;
    const applied = commitSandboxEdits(nextSandboxEditsFor({
      kind: 'reference',
      bibtex
    }), { referenceOnly: true });
    return applied ? parsed.id : null;
  }

  function handleSandboxEdgeEdit(sourceId: string, targetId: string) {
    if (!isSandboxMode) return;
    selectedNode = null;
    if (
      sandboxSelection?.kind === 'edge' &&
      sandboxSelection.sourceId === sourceId &&
      sandboxSelection.targetId === targetId
    ) {
      sandboxSelection = null;
      return;
    }
    sandboxSelection = { kind: 'edge', sourceId, targetId };
  }

  function handleSandboxOperationEdit(
    operationType: SandboxOperationType,
    languageId: string,
    operationCode: string
  ) {
    if (!isSandboxMode) return;
    selectedNode = null;
    if (
      sandboxSelection?.kind === 'operation' &&
      sandboxSelection.operationType === operationType &&
      sandboxSelection.languageId === languageId &&
      sandboxSelection.operationCode === operationCode
    ) {
      sandboxSelection = null;
      return;
    }
    sandboxSelection = { kind: 'operation', operationType, languageId, operationCode };
  }

  function handleLanguageOperationCellSelect(cell: SelectedOperationCell) {
    selectedNode = null;
    selectedOperation = null;
    selectedEdge = null;
    selectedOperationCell = cell;
    viewMode = cell.operationType === 'query' ? 'queries' : 'transforms';
    filterStates = computeEffectiveFilterState(languageFilters, edgeFilters, viewMode, filterDeltas);
    if (isSandboxMode) {
      sandboxSelection = {
        kind: 'operation',
        operationType: cell.operationType,
        languageId: cell.language.id,
        operationCode: cell.operationType === 'query'
          ? cell.operationCode
          : displayCodeToSafeKey(cell.operationCode)
      };
    }
  }

  const sandboxSelectedEdgeId = $derived(
    isSandboxMode && sandboxSelection?.kind === 'edge'
      ? `${sandboxSelection.sourceId}->${sandboxSelection.targetId}`
      : null
  );
  const sandboxSelectedOperationCellId = $derived(
    isSandboxMode && sandboxSelection?.kind === 'operation'
      ? `${sandboxSelection.operationType}:${sandboxSelection.languageId}:${sandboxSelection.operationCode}`
      : null
  );

  function hasSandboxEdgeEdit(sourceId: string, targetId: string): boolean {
    return sandboxEdits.some((edit) => edit.kind === 'edge' && edit.sourceId === sourceId && edit.targetId === targetId);
  }

  function hasSandboxOperationEdit(
    operationType: SandboxOperationType,
    languageId: string,
    operationCode: string
  ): boolean {
    const target = operationEditId(operationType, languageId, operationCode);
    return sandboxEdits.some((edit) =>
      edit.kind === 'operation' &&
      operationEditId(edit.operationType, edit.languageId, edit.operationCode) === target
    );
  }

  function hasSandboxLanguageEdit(languageId: string): boolean {
    return sandboxEdits.some((edit) => edit.kind === 'language:edit' && edit.languageId === languageId);
  }

  function isSandboxDraftLanguage(language: KCLanguage | null): boolean {
    return Boolean(language && sandboxEdits.some((edit) => isDraftLanguageEdit(edit, language.id)));
  }

  function switchViewMode(newMode: ViewMode) {
    if (viewMode === newMode) return;
    clearSelectedCells();
    sandboxSelection = null;
    viewMode = newMode;
    filterStates = computeEffectiveFilterState(languageFilters, edgeFilters, newMode, filterDeltas);
  }

  // =========================================================================
  // Hash-based navigation for entity links (lang, edge, op)
  // =========================================================================
  function navigateToHash(hash: string) {
    const data = displayedBaseGraphData;
    const parts = hash.split('/');
    const type = parts[0];

    if (type === 'lang' && parts[1]) {
      const langId = parts[1];
      const lang = data.languages.find(l => l.id === langId);
      if (lang) {
        selectedEdge = null;
        selectedOperation = null;
        selectedOperationCell = null;
        selectedNode = lang;
      }
    } else if (type === 'edge' && parts[1] && parts[2]) {
      const srcId = parts[1];
      const tgtId = parts[2];
      const { adjacencyMatrix } = data;
      const srcIdx = adjacencyMatrix.indexByLanguage[srcId];
      const tgtIdx = adjacencyMatrix.indexByLanguage[tgtId];
      if (srcIdx !== undefined && tgtIdx !== undefined) {
        const srcLang = data.languages.find(l => l.id === srcId);
        const tgtLang = data.languages.find(l => l.id === tgtId);
        if (srcLang && tgtLang) {
          selectedNode = null;
          selectedOperation = null;
          selectedOperationCell = null;
          selectedEdge = {
            id: `${srcId}-${tgtId}`,
            source: srcId,
            target: tgtId,
            sourceName: srcLang.name,
            targetName: tgtLang.name,
            forward: adjacencyMatrix.matrix[srcIdx]?.[tgtIdx] ?? null,
            backward: adjacencyMatrix.matrix[tgtIdx]?.[srcIdx] ?? null,
            refs: [
              ...(adjacencyMatrix.matrix[srcIdx]?.[tgtIdx]?.refs ?? []),
              ...(adjacencyMatrix.matrix[tgtIdx]?.[srcIdx]?.refs ?? [])
            ]
          };
          // Switch to the succinctness matrix if an edge link is opened from an operations view.
          if (viewMode === 'queries' || viewMode === 'transforms') {
            viewMode = 'succinctness';
            filterStates = computeEffectiveFilterState(languageFilters, edgeFilters, viewMode, filterDeltas);
          }
        }
      }
    } else if (type === 'op' && parts[1] && parts[2]) {
      const langId = parts[1];
      const opCode = parts[2];
      const lang = data.languages.find(l => l.id === langId);
      if (lang) {
        const opDef = QUERIES[opCode] ?? TRANSFORMATIONS[opCode];
        const opType: 'query' | 'transformation' = opCode in QUERIES ? 'query' : 'transformation';
        const supportMap = opType === 'query' ? lang.properties?.queries : lang.properties?.transformations;
        const support = supportMap?.[opCode];
        if (support) {
          const opLabel = opDef?.label ?? opCode;
          switchViewMode(opType === 'query' ? 'queries' : 'transforms');
          selectedNode = null;
          selectedEdge = null;
          selectedOperation = null;
          selectedOperationCell = {
            language: lang,
            operationCode: opCode,
            operationLabel: opLabel,
            operationType: opType,
            support: { ...support, code: opCode, label: opLabel }
          };
        }
      }
    }
    // Clear hash after navigation so it doesn't interfere with subsequent navigations
    if (browser) history.replaceState(null, '', window.location.pathname + window.location.search);
  }

  // Handler for individual filter changes from the filter drawer
  function handleFilterChange(filter: LanguageFilter | EdgeFilter, value: FilterParamValue) {
    filterDeltas = updateDelta(filterDeltas, filter.id, value, filter, viewMode);
    filterStates = computeEffectiveFilterState(languageFilters, edgeFilters, viewMode, filterDeltas);
  }

  function handleFilterReset(currentViewMode: ViewMode) {
    const visibleFilters = getVisibleFiltersForView(allFilters, currentViewMode);
    const nextDeltas = new Map(filterDeltas);
    for (const filter of visibleFilters) {
      nextDeltas.delete(filter.id);
    }
    filterDeltas = nextDeltas;
    filterStates = computeEffectiveFilterState(languageFilters, edgeFilters, currentViewMode, filterDeltas);
  }

  $effect(() => {
    if (filterPersistenceReady && browser) {
      try {
        const entries = Array.from(filterDeltas.entries());
        if (entries.length === 0) {
          localStorage.removeItem(FILTER_STORAGE_KEY);
        } else {
          localStorage.setItem(FILTER_STORAGE_KEY, JSON.stringify(entries));
        }
      } catch (error) {
        console.warn('Failed to persist filter deltas', error);
      }
    }
  });

  $effect(() => {
    if (sandboxPersistenceReady && browser) {
      saveSandboxState(sandboxEdits, isSandboxMode);
    }
  });
  
  // Reset selected node if it's no longer visible after filtering
  $effect(() => {
    if (sandboxPending) return;
    if (selectedNode) {
      const isVisible = displayedFilteredGraphData.visibleLanguageIds.has(selectedNode.id);
      if (!isVisible) {
        selectedNode = null;
      }
    }
  });
  
  // Blank matrix cells are editable relationships in Sandbox.
  $effect(() => {
    if (sandboxPending) return;
    if (selectedEdge) {
      const edgeId = `${selectedEdge.source}->${selectedEdge.target}`;
      const reverseEdgeId = `${selectedEdge.target}->${selectedEdge.source}`;
      const isVisible = displayedFilteredGraphData.visibleEdgeIds.has(edgeId) || displayedFilteredGraphData.visibleEdgeIds.has(reverseEdgeId);
      const editablePair = sandboxSidebarEditingEnabled
        && displayedFilteredGraphData.visibleLanguageIds.has(selectedEdge.source)
        && displayedFilteredGraphData.visibleLanguageIds.has(selectedEdge.target);
      if (!isVisible && !editablePair && !hasBaseEdge(selectedEdge.source, selectedEdge.target)) {
        selectedEdge = null;
      }
    }
  });
</script>

<svelte:head>
  <title>Tractable Circuit Zoo</title>
  <meta name="description" content="Interactive visualization of tractable circuit and knowledge compilation languages and their relationships" />
</svelte:head>

<div class="app-shell">
  <!-- Header -->
  <header class="app-header" class:sandbox-mode={isSandboxMode}>
    <div class="header-content">
      <div class="header-left">
        <h1 class="title">Tractable Circuit Zoo</h1>
      </div>
      <div class="header-controls">
        <a href="/about" class="about-link">
          About
        </a>
        {#if isSandboxMode}
          <button type="button" class="sandbox-reset" disabled={sandboxEdits.length === 0} onclick={handleResetSandbox}>
            Reset
          </button>
          <button
            type="button"
            class="sandbox-submit"
            disabled={sandboxEdits.length === 0 || sandboxPending || !sandboxEvaluation?.ok}
            onclick={openSandboxSubmitModal}
          >
            Review
          </button>
        {/if}
        <button
          type="button"
          class={`sandbox-toggle ${isSandboxMode ? 'is-active' : ''}`}
          aria-pressed={isSandboxMode}
          onclick={() => handleSetSandboxMode(!isSandboxMode)}
        >
          <span>Sandbox</span>
          {#if sandboxEdits.length > 0}
            <strong>{sandboxEdits.length}</strong>
          {/if}
        </button>
        <div class="view-toggle" role="group" aria-label="Visualization mode">
          {#each VIEW_MODES as mode}
            <button
              type="button"
              class={`toggle-btn ${viewMode === mode.id ? 'is-active' : ''}`}
              aria-pressed={viewMode === mode.id}
              onclick={() => {
                switchViewMode(mode.id);
              }}
            >
              {mode.label}
            </button>
          {/each}
        </div>
        <FilterDrawer 
          filters={allFilters}
          languages={displayedBaseGraphData.languages}
          {filterStates}
          {viewMode}
          onFilterChange={handleFilterChange}
          onReset={handleFilterReset}
        />
      </div>
    </div>
  </header>

  <main class="app-main">
    <section class="visual-panel" data-view={viewMode}>
      {#if viewMode === 'graph'}
        <KCGraph
          graphData={displayedFilteredGraphData}
          bind:selectedNode
          bind:selectedEdge
          sandboxMode={isSandboxMode}
          onSandboxNodePositionsChange={handleSandboxNodePositionsChange}
          onSandboxNodePositionsReset={handleSandboxNodePositionsReset}
          onGraphNodePositionsChange={handleGraphNodePositionsChange}
        />
      {/if}
      {#if succinctnessMounted}
        <div class="keep-alive-wrapper" class:is-active={viewMode === 'succinctness'}>
          <MatrixView
            graphData={filteredGraphData}
            bind:selectedNode
            bind:selectedEdge
            highlightedEdgeIds={highlightedSuccinctnessCellIds}
            directEditedEdgeIds={directSandboxEdgeIds}
            sandboxMode={isSandboxMode}
            showQuasipolynomialSandboxOptions={showQuasipolynomialSandboxOptions}
            sandboxSelectedEdgeId={sandboxSelectedEdgeId}
            sandboxBaselineGraphData={initialGraphData}
            onAddLanguage={() => { showNewLanguageModal = true; }}
            onRemoveSandboxLanguage={handleRemoveSandboxLanguage}
            onSandboxEdgeEdit={handleSandboxEdgeEdit}
            onSandboxEdgeStatusChange={handleSandboxEdgeStatusChange}
          />
        </div>
      {/if}
      {#if viewMode === 'queries'}
        <OperationsMatrixView 
          graphData={filteredGraphData} 
          operationType="queries"
          bind:selectedNode 
          bind:selectedOperation
          bind:selectedOperationCell
          highlightedOperationCellIds={sandboxChangedOperationCellIds}
          directEditedOperationCellIds={directSandboxOperationCellIds}
          sandboxMode={isSandboxMode}
          sandboxSelectedOperationCellId={sandboxSelectedOperationCellId}
          sandboxBaselineGraphData={initialGraphData}
          onAddLanguage={() => { showNewLanguageModal = true; }}
          onRemoveSandboxLanguage={handleRemoveSandboxLanguage}
          onSandboxOperationEdit={handleSandboxOperationEdit}
          onSandboxOperationStatusChange={handleSandboxOperationStatusChange}
        />
      {:else if viewMode === 'transforms'}
        <OperationsMatrixView 
          graphData={filteredGraphData} 
          operationType="transformations"
          bind:selectedNode 
          bind:selectedOperation
          bind:selectedOperationCell
          highlightedOperationCellIds={sandboxChangedOperationCellIds}
          directEditedOperationCellIds={directSandboxOperationCellIds}
          sandboxMode={isSandboxMode}
          sandboxSelectedOperationCellId={sandboxSelectedOperationCellId}
          sandboxBaselineGraphData={initialGraphData}
          onAddLanguage={() => { showNewLanguageModal = true; }}
          onRemoveSandboxLanguage={handleRemoveSandboxLanguage}
          onSandboxOperationEdit={handleSandboxOperationEdit}
          onSandboxOperationStatusChange={handleSandboxOperationStatusChange}
        />
      {/if}
    </section>

    <aside class="side-panel">
      {#if sandboxPending && !sandboxError}
        <p class="sandbox-update" role="status">Recomputing sandbox results…</p>
      {/if}
      {#if sandboxError}
        <div class="sandbox-error" role="alert">
          <strong>Sandbox error</strong>
          <div class="sandbox-error-message">
            <MathText text={sandboxError} />
          </div>
        </div>
      {/if}
      {#if sandboxPending}
        <!-- Details appear with the certified preview. -->
      {:else if viewMode === 'queries' || viewMode === 'transforms'}
        <!-- Operations matrix sidebar -->
        {#if selectedOperationCell}
          <OperationInfo 
            {selectedOperation}
            {selectedOperationCell}
            graphData={displayedBaseGraphData}
            filteredGraphData={displayedFilteredGraphData}
            sandboxBaselineGraphData={initialGraphData}
            {viewMode}
            sandboxMode={sandboxSidebarEditingEnabled}
            sandboxEdited={hasSandboxOperationEdit(
              selectedOperationCell.operationType,
              selectedOperationCell.language.id,
              selectedOperationCell.operationCode
            )}
            onSandboxOperationEdit={handleSandboxOperationMetadataEdit}
            onSandboxOperationReset={handleSandboxOperationReset}
            onSandboxReferenceAdd={handleSandboxReferenceAdd}
            onLanguageSelect={(lang) => {
              selectedOperation = null;
              selectedOperationCell = null;
              selectedNode = lang;
            }}
            onOperationSelect={(op) => {
              selectedOperationCell = null;
              selectedOperation = op;
            }}
            onExport={downloadCurrentLatexExport}
          />
        {:else if selectedOperation}
          <OperationInfo 
            {selectedOperation}
            {selectedOperationCell}
            graphData={displayedBaseGraphData}
            filteredGraphData={displayedFilteredGraphData}
            sandboxBaselineGraphData={initialGraphData}
            {viewMode}
            sandboxMode={sandboxSidebarEditingEnabled}
            onSandboxOperationEdit={handleSandboxOperationMetadataEdit}
            onSandboxOperationReset={handleSandboxOperationReset}
            onSandboxReferenceAdd={handleSandboxReferenceAdd}
            onLanguageSelect={(lang) => {
              selectedOperation = null;
              selectedOperationCell = null;
              selectedNode = lang;
            }}
            onOperationSelect={(op) => {
              selectedOperationCell = null;
              selectedOperation = op;
            }}
            onExport={downloadCurrentLatexExport}
          />
        {:else if selectedNode}
          <LanguageInfo 
            selectedLanguage={selectedNode} 
            graphData={displayedBaseGraphData}
            filteredGraphData={displayedFilteredGraphData}
            onOperationCellSelect={handleLanguageOperationCellSelect}
            sandboxMode={sandboxSidebarEditingEnabled}
            sandboxEdited={hasSandboxLanguageEdit(selectedNode.id)}
            nameEditable={isSandboxMode && isSandboxDraftLanguage(selectedNode)}
            onSandboxLanguageEdit={handleSandboxLanguageEdit}
            onSandboxLanguageReset={handleSandboxLanguageReset}
            onSandboxReferenceAdd={handleSandboxReferenceAdd}
            viewMode={viewMode}
            onExport={downloadCurrentLatexExport}
          />
        {:else}
          <OperationInfo 
            selectedOperation={null}
            selectedOperationCell={null}
            graphData={displayedBaseGraphData}
            filteredGraphData={displayedFilteredGraphData}
            sandboxBaselineGraphData={initialGraphData}
            {viewMode}
            sandboxMode={sandboxSidebarEditingEnabled}
            onSandboxOperationEdit={handleSandboxOperationMetadataEdit}
            onSandboxOperationReset={handleSandboxOperationReset}
            onSandboxReferenceAdd={handleSandboxReferenceAdd}
            onExport={downloadCurrentLatexExport}
          />
        {/if}
      {:else if selectedEdge}
        <EdgeInfo
          selectedEdge={selectedEdge}
          graphData={displayedBaseGraphData}
          filteredGraphData={displayedFilteredGraphData}
          sandboxBaselineGraphData={initialGraphData}
          sandboxMode={sandboxSidebarEditingEnabled}
          sandboxEdited={hasSandboxEdgeEdit(selectedEdge.source, selectedEdge.target)}
          showQuasipolynomialSandboxOptions={showQuasipolynomialSandboxOptions}
          onSandboxEdgeEdit={handleSandboxEdgeMetadataEdit}
          onSandboxEdgeStatusChange={handleSandboxEdgeStatusChange}
          onSandboxEdgeReset={handleSandboxEdgeReset}
          onSandboxReferenceAdd={handleSandboxReferenceAdd}
          viewMode={viewMode}
          onExport={downloadCurrentLatexExport}
        />
      {:else if selectedNode}
        <LanguageInfo 
          selectedLanguage={selectedNode} 
          graphData={displayedBaseGraphData}
          filteredGraphData={displayedFilteredGraphData}
          onOperationCellSelect={handleLanguageOperationCellSelect}
          sandboxMode={sandboxSidebarEditingEnabled}
          sandboxEdited={hasSandboxLanguageEdit(selectedNode.id)}
          nameEditable={isSandboxMode && isSandboxDraftLanguage(selectedNode)}
          onSandboxLanguageEdit={handleSandboxLanguageEdit}
          onSandboxLanguageReset={handleSandboxLanguageReset}
          onSandboxReferenceAdd={handleSandboxReferenceAdd}
          viewMode={viewMode}
          onExport={downloadCurrentLatexExport}
        />
      {:else}
        <LanguageInfo 
          selectedLanguage={null} 
          graphData={displayedBaseGraphData}
          filteredGraphData={displayedFilteredGraphData}
          onOperationCellSelect={handleLanguageOperationCellSelect}
          sandboxMode={sandboxSidebarEditingEnabled}
          nameEditable={false}
          onSandboxLanguageEdit={handleSandboxLanguageEdit}
          onSandboxLanguageReset={handleSandboxLanguageReset}
          onSandboxReferenceAdd={handleSandboxReferenceAdd}
          viewMode={viewMode}
          onExport={downloadCurrentLatexExport}
        />
      {/if}
    </aside>
  </main>
</div>

{#if showNewLanguageModal}
  <div class="modal-backdrop" role="presentation" onclick={closeNewLanguageModal}>
    <div
      class="new-language-modal"
      use:manageModalFocus
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-language-title"
      tabindex="-1"
      onclick={(event) => event.stopPropagation()}
      onkeydown={(event) => {
        if (event.key === 'Escape') closeNewLanguageModal();
      }}
    >
      <header class="modal-header">
        <h2 id="new-language-title">New Language</h2>
      </header>

      <div class="modal-body">
        {#if newLanguageError}
          <div class="modal-error" role="alert">{newLanguageError}</div>
        {/if}

        <label class="field-label" for="new-language-kind">Kind</label>
        <select id="new-language-kind" bind:value={newLanguageKind} class="field-control">
          <option value="language">Language</option>
          <option value="class">Class</option>
        </select>

        {#if newLanguageKind === 'class'}
          <div class="field-grid">
            <div>
              <label class="field-label" for="new-language-family-base">Class Base</label>
              <input
                id="new-language-family-base"
                class="field-control"
                bind:value={newLanguageFamilyBase}
                placeholder="OBDD"
              />
            </div>
            <div>
              <label class="field-label" for="new-language-family-parameter">Class Parameter</label>
              <input
                id="new-language-family-parameter"
                class="field-control"
                bind:value={newLanguageFamilyParameter}
                placeholder="<"
              />
            </div>
          </div>
        {:else}
          <label class="field-label" for="new-language-name">Display Name</label>
          <input
            id="new-language-name"
            class="field-control"
            bind:value={newLanguageName}
            placeholder={newLanguageNamePlaceholder}
          />
        {/if}

        <label class="field-label" for="new-language-full-name">Full Name</label>
        <input
          id="new-language-full-name"
          class="field-control"
          bind:value={newLanguageFullName}
          placeholder={newLanguageFullNamePlaceholder}
        />

        <label class="field-label" for="new-language-definition">Definition</label>
        <textarea
          id="new-language-definition"
          class="field-control textarea-control"
          bind:value={newLanguageDefinition}
          rows="5"
          placeholder={newLanguageDefinitionPlaceholder}
        ></textarea>
      </div>

      <footer class="modal-actions">
        <button type="button" class="modal-button secondary" onclick={closeNewLanguageModal}>Cancel</button>
        <button type="button" class="modal-button primary" onclick={handleAddLanguageSubmit}>Add Language</button>
      </footer>
    </div>
  </div>
{/if}

{#if pendingLanguageRemovalId}
  <div class="modal-backdrop" role="presentation" onclick={cancelRemoveSandboxLanguage}>
    <div
      class="new-language-modal"
      use:manageModalFocus
      role="dialog"
      aria-modal="true"
      aria-labelledby="remove-language-title"
      tabindex="-1"
      onclick={(event) => event.stopPropagation()}
      onkeydown={(event) => {
        if (event.key === 'Escape') cancelRemoveSandboxLanguage();
      }}
    >
      <header class="modal-header">
        <h2 id="remove-language-title">Remove Draft Language?</h2>
      </header>

      <div class="modal-body">
        <p class="modal-copy">
          Remove <strong>{pendingLanguageRemovalName}</strong> and all draft changes that depend on it?
        </p>
      </div>

      <footer class="modal-actions">
        <button type="button" class="modal-button secondary" onclick={cancelRemoveSandboxLanguage}>Cancel</button>
        <button type="button" class="modal-button danger" onclick={confirmRemoveSandboxLanguage}>Remove</button>
      </footer>
    </div>
  </div>
{/if}

{#if showSandboxSubmitModal}
  <div class="modal-backdrop" role="presentation" onclick={closeSandboxSubmitModal}>
    <div
      class="new-language-modal"
      use:manageModalFocus
      role="dialog"
      aria-modal="true"
      aria-labelledby="sandbox-submit-title"
      tabindex="-1"
      onclick={(event) => event.stopPropagation()}
      onkeydown={(event) => {
        if (event.key === 'Escape') closeSandboxSubmitModal();
      }}
    >
      <header class="modal-header">
        <h2 id="sandbox-submit-title">Review Contribution</h2>
      </header>

      <div class="modal-body">
        {#if sandboxSubmitError}
          <div class="modal-error" role="alert">{sandboxSubmitError}</div>
        {/if}

        <details class="submission-details">
          <summary>Show {sandboxEdits.length} {sandboxEdits.length === 1 ? 'draft change' : 'draft changes'}</summary>
          <ul class="draft-change-list">
            {#each sandboxEditSummaries as item (item.index)}
              <li class="draft-change-row">
                <MathText text={item.summary} className="inline" />
                <button
                  type="button"
                  class="draft-change-remove"
                  onclick={() => handleRemoveSandboxEdit(item.index)}
                  disabled={submittingContribution || contributionSubmitted}
                  aria-label={`Remove draft change: ${item.summary}`}
                  title="Remove this draft change"
                >
                  x
                </button>
              </li>
            {/each}
          </ul>
        </details>

        {#if contributionSubmitted}
          <p role="status">Sent to GitHub. The workflow will open a pull request after validation. Your sandbox draft is saved.</p>
          <a href="https://github.com/circuitzoo/tcz/actions/workflows/process-contribution.yml" target="_blank" rel="noreferrer">View contribution runs</a>
        {:else}
          <p>The workflow will validate your changes and open a public GitHub pull request. Include your sources and a short explanation for the maintainers.</p>
          <label class="field-label" for="sandbox-contributor-name">Name</label>
          <input id="sandbox-contributor-name" class="field-control" maxlength="100" bind:value={contributorName} disabled={submittingContribution} />
          <label class="field-label" for="sandbox-contributor-github">GitHub handle (optional)</label>
          <input id="sandbox-contributor-github" class="field-control" maxlength="40" bind:value={contributorGithub} disabled={submittingContribution} />
          <label class="field-label" for="sandbox-contribution-note">Summary and sources (optional)</label>
          <textarea id="sandbox-contribution-note" class="field-control textarea-control" rows="4" maxlength="4000" bind:value={contributionNote} disabled={submittingContribution}></textarea>
        {/if}
      </div>

      <footer class="modal-actions">
        <button type="button" class="modal-button secondary" onclick={closeSandboxSubmitModal} disabled={submittingContribution}>Close</button>
        {#if !contributionSubmitted}
          <button type="button" class="modal-button primary" onclick={submitContribution} disabled={sandboxPending || submittingContribution}>
            {submittingContribution ? 'Submitting…' : 'Contribute'}
          </button>
        {/if}
      </footer>
    </div>
  </div>
{/if}

<style>
  .app-shell {
    position: fixed;
    inset: 0;
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    overflow: hidden;
    background: #f9fafb;
  }


  .app-header {
    background: #ffffff;
    border-bottom: 1px solid #e5e7eb;
    padding: 0.75rem 1rem;
  }

  .app-header.sandbox-mode {
    background: linear-gradient(135deg, #ecfeff 0%, #e0f2fe 100%);
  }

  .sandbox-update {
    padding: 0.5rem;
    color: #475569;
  }


  .header-content {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
  }

  .header-left {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    flex-wrap: wrap;
  }

  .title { 
    margin: 0; 
    font-size: 1.25rem; 
    font-weight: 700; 
    color: #111827; 
  }

  .sandbox-toggle {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    padding: 0.46rem 0.72rem;
    background: rgba(2, 132, 199, 0.12);
    border: 1px solid #0284c7;
    border-radius: 0.5rem;
    color: #075985;
    font-size: 0.85rem;
    font-weight: 700;
    cursor: pointer;
    transition: all 0.2s;
  }

  .sandbox-toggle:hover {
    background: rgba(2, 132, 199, 0.18);
    color: #0c4a6e;
  }

  .sandbox-toggle.is-active {
    background: #0284c7;
    color: #fff;
    box-shadow: 0 2px 6px rgba(2, 132, 199, 0.32);
  }

  .sandbox-toggle strong {
    min-width: 1.25rem;
    height: 1.25rem;
    display: inline-grid;
    place-items: center;
    border-radius: 999px;
    background: #0284c7;
    color: #fff;
    font-size: 0.72rem;
  }

  .sandbox-toggle.is-active strong {
    background: #fff;
    color: #0369a1;
  }

  .sandbox-reset {
    padding: 0.46rem 0.72rem;
    border-radius: 0.5rem;
    border: 1px solid #cbd5e1;
    background: #fff;
    color: #334155;
    font-size: 0.85rem;
    font-weight: 700;
    cursor: pointer;
    transition: all 0.2s;
  }

  .sandbox-submit {
    padding: 0.46rem 0.72rem;
    border-radius: 0.5rem;
    border: 1px solid #15803d;
    background: #16a34a;
    color: #fff;
    font-size: 0.85rem;
    font-weight: 700;
    cursor: pointer;
    transition: all 0.2s;
  }

  .sandbox-submit:hover:not(:disabled) {
    background: #15803d;
  }

  .sandbox-submit:disabled {
    cursor: not-allowed;
    opacity: 0.55;
  }

  .sandbox-reset:hover:not(:disabled) {
    background: #e2e8f0;
    color: #0f172a;
  }

  .sandbox-reset:disabled {
    cursor: not-allowed;
    opacity: 0.5;
  }

  .header-controls {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    flex-wrap: wrap;
    justify-content: flex-end;
  }

  .view-toggle {
    display: inline-flex;
    border: 1px solid #cbd5f5;
    border-radius: 999px;
    padding: 0.125rem;
    background: #f8fafc;
  }

  .toggle-btn {
    border: none;
    background: transparent;
    padding: 0.35rem 0.9rem;
    border-radius: 999px;
    font-weight: 600;
    font-size: 0.85rem;
    color: #475569;
    cursor: pointer;
    transition: all 0.2s ease;
  }

  .toggle-btn.is-active {
    background: #1d4ed8;
    color: #fff;
    box-shadow: 0 2px 6px rgba(29, 78, 216, 0.35);
  }

  .toggle-btn:not(.is-active):hover {
    color: #0f172a;
  }

  .btn {
    padding: 0.5rem 1rem;
    border-radius: 0.5rem;
    font-weight: 600;
    font-size: 0.875rem;
    border: none;
    cursor: pointer;
    transition: all 0.2s;
    white-space: nowrap;
    text-decoration: none;
    display: inline-block;
  }

  .btn:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }

  .about-link {
    padding: 0.5rem 1rem;
    background: linear-gradient(135deg, #6b7280 0%, #4b5563 100%);
    color: white;
    border-radius: 0.5rem;
    text-decoration: none;
    font-weight: 500;
    font-size: 0.875rem;
    transition: all 0.2s;
    box-shadow: 0 1px 2px 0 rgba(0, 0, 0, 0.05);
  }

  .about-link:hover {
    background: linear-gradient(135deg, #4b5563 0%, #374151 100%);
    box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -1px rgba(0, 0, 0, 0.06);
    transform: translateY(-1px);
  }

  .about-link:active {
    transform: translateY(0);
  }

  .app-main {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(19rem, 1fr);
    gap: 0.75rem;
    padding: 0.75rem;
    box-sizing: border-box;
    min-height: 0; /* allow children to shrink */
    overflow: hidden;
  }

  .visual-panel {
    background: #ffffff;
    border: 1px solid #e5e7eb;
    border-radius: 0.5rem;
    min-height: 0;
    display: flex;
    flex-direction: column;
    padding: 0.5rem;
    overflow: hidden;
  }

  /* Keep-alive wrapper: hidden views stay in DOM but are invisible and non-interactive.
     Uses offscreen positioning so ResizeObserver still fires when shown. */
  .keep-alive-wrapper {
    display: none;
    width: 100%;
    height: 100%;
    flex: 1;
    min-height: 0;
  }
  .keep-alive-wrapper.is-active {
    display: flex;
    flex-direction: column;
  }
  
  .side-panel {
    background: #ffffff;
    border: 1px solid #e5e7eb;
    border-radius: 0.5rem;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  
  .side-panel > :global(.content-wrapper) {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-height: 0;
    padding: 0.75rem;
  }
  
  .side-panel > :global(.content-wrapper) > :global(.scrollable-content) {
    flex: 1;
    overflow-y: auto;
    min-height: 0;
  }
  
  .side-panel > :global(.fixed-legend) {
    flex-shrink: 0;
  }

  @media (max-width: 760px) {
    .app-shell {
      position: static;
      min-height: 100dvh;
      overflow: visible;
    }

    .app-header {
      padding: 0.625rem;
    }

    .header-content {
      flex-direction: column;
      align-items: stretch;
      gap: 0.5rem;
    }

    .header-controls {
      justify-content: flex-start;
      gap: 0.5rem;
    }

    .view-toggle {
      order: 1;
      flex: 1 0 100%;
      justify-content: space-around;
    }

    .toggle-btn {
      padding-inline: 0.4rem;
      min-height: 2.5rem;
    }

    .app-main {
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: clamp(18rem, 52dvh, 32rem) auto;
      padding: 0.5rem;
      overflow: visible;
    }
  }

  .sandbox-error {
    flex-shrink: 0;
    padding: 0.85rem;
    border-bottom: 1px solid #fecaca;
    background: #fef2f2;
    color: #991b1b;
  }

  .sandbox-error strong {
    display: block;
    margin-bottom: 0.25rem;
    font-size: 0.82rem;
  }

  .sandbox-error-message {
    margin: 0;
    font-size: 0.78rem;
    line-height: 1.35;
  }

  /* Ensure visualizations fill container */
  :global(.kcm-graph-container) { flex: 1 1 auto; min-height: 0; }
  .visual-panel > :global(.matrix-view) { flex: 1 1 auto; min-height: 0; }

  .modal-backdrop {
    position: fixed;
    inset: 0;
    z-index: 200;
    display: grid;
    place-items: center;
    padding: 1rem;
    background: rgba(15, 23, 42, 0.45);
  }

  .new-language-modal {
    width: min(34rem, 100%);
    max-height: min(42rem, calc(100vh - 2rem));
    display: flex;
    flex-direction: column;
    overflow: hidden;
    border-radius: 0.5rem;
    border: 1px solid #bfdbfe;
    background: #fff;
    box-shadow: 0 24px 60px rgba(15, 23, 42, 0.28);
  }

  .modal-header {
    padding: 1rem 1.1rem;
    border-bottom: 1px solid #dbeafe;
    background: #eff6ff;
  }

  .modal-header h2 {
    margin: 0;
    color: #1e3a8a;
    font-size: 1rem;
    font-weight: 800;
  }

  .modal-body {
    display: flex;
    flex-direction: column;
    gap: 0.65rem;
    overflow: auto;
    padding: 1rem 1.1rem;
  }

  .field-grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(5rem, 0.45fr);
    gap: 0.75rem;
  }

  .field-label {
    display: block;
    margin-top: 0.2rem;
    color: #334155;
    font-size: 0.78rem;
    font-weight: 750;
  }



  .field-control {
    width: 100%;
    box-sizing: border-box;
    border: 1px solid #cbd5e1;
    border-radius: 0.35rem;
    padding: 0.48rem 0.55rem;
    color: #0f172a;
    font-size: 0.9rem;
  }

  .field-control:focus {
    border-color: #2563eb;
    outline: 2px solid rgba(37, 99, 235, 0.18);
  }

  .textarea-control {
    min-height: 7rem;
    resize: vertical;
    line-height: 1.45;
  }

  .modal-error {
    border: 1px solid #fecaca;
    border-radius: 0.35rem;
    background: #fef2f2;
    padding: 0.55rem 0.65rem;
    color: #991b1b;
    font-size: 0.84rem;
    font-weight: 650;
  }

  .submission-details {
    border: 1px solid #dbeafe;
    border-radius: 0.4rem;
    background: #f8fafc;
    color: #334155;
    font-size: 0.84rem;
  }

  .submission-details summary {
    cursor: pointer;
    padding: 0.55rem 0.7rem;
    color: #1e40af;
    font-weight: 750;
  }

  .submission-details .draft-change-list {
    display: grid;
    gap: 0.28rem;
    max-height: 10rem;
    overflow: auto;
    margin: 0;
    border-top: 1px solid #dbeafe;
    padding: 0.55rem 0.65rem 0.7rem;
    list-style: none;
  }

  .draft-change-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.6rem;
    border: 1px solid #e2e8f0;
    border-radius: 0.35rem;
    background: #ffffff;
    padding: 0.38rem 0.45rem 0.38rem 0.55rem;
    line-height: 1.35;
  }

  .draft-change-remove {
    display: grid;
    flex: 0 0 auto;
    width: 1.35rem;
    height: 1.35rem;
    place-items: center;
    border: 1px solid #cbd5e1;
    border-radius: 999px;
    background: #ffffff;
    color: #64748b;
    font-size: 0.8rem;
    font-weight: 800;
    line-height: 1;
    cursor: pointer;
  }

  .draft-change-remove:hover:not(:disabled),
  .draft-change-remove:focus-visible {
    border-color: #ef4444;
    color: #b91c1c;
    background: #fef2f2;
    outline: 2px solid rgba(239, 68, 68, 0.16);
  }

  .modal-actions {
    display: flex;
    justify-content: flex-end;
    gap: 0.6rem;
    padding: 0.85rem 1.1rem;
    border-top: 1px solid #e2e8f0;
    background: #f8fafc;
  }

  .modal-button {
    border-radius: 0.4rem;
    padding: 0.48rem 0.8rem;
    font-size: 0.85rem;
    font-weight: 750;
    cursor: pointer;
  }

  .modal-button.secondary {
    border: 1px solid #cbd5e1;
    background: #fff;
    color: #334155;
  }

  .modal-button.primary {
    border: 1px solid #1d4ed8;
    background: #2563eb;
    color: #fff;
  }

  .modal-button.danger {
    border: 1px solid #dc2626;
    background: #ef4444;
    color: #fff;
  }

  .modal-copy {
    margin: 0;
    color: #334155;
    font-size: 0.92rem;
    line-height: 1.5;
  }

  .modal-button:hover {
    filter: brightness(0.97);
  }
</style>
