<script lang="ts">
  import type { GraphData, FilteredGraphData, SelectedEdge, KCLanguage, ViewMode } from '../types.js';
  import { QUERIES, TRANSFORMATIONS, resolveLanguageProperties } from '../data/operations.js';
  import MathText from './MathText.svelte';
  import {
    getOperationTractabilityDisplay,
    getOrderedOperationTractabilityDisplays,
    type OperationTractabilityId
  } from '$lib/utils/operation-tractability.js';

  let {
    graphData,
    selectedNode = null,
    selectedEdge = null,
    viewMode = 'graph' as ViewMode
  }: {
    graphData: GraphData | FilteredGraphData;
    selectedNode?: KCLanguage | null;
    selectedEdge?: SelectedEdge | null;
    viewMode?: ViewMode;
  } = $props();
  
  // Ensure we have a FilteredGraphData type by adding missing properties if needed
  const filteredData = $derived.by(() => {
    if ('visibleLanguageIds' in graphData) {
      return graphData as FilteredGraphData;
    }
    // Convert GraphData to FilteredGraphData by adding all nodes/edges as visible
    const allLanguageIds = new Set(graphData.languages.map(l => l.id));
    const allEdgeIds = new Set<string>();
    const { matrix, languageIds } = graphData.adjacencyMatrix;
    for (let i = 0; i < languageIds.length; i++) {
      for (let j = 0; j < languageIds.length; j++) {
        if (matrix[i][j]) {
          allEdgeIds.add(`${languageIds[i]}->${languageIds[j]}`);
        }
      }
    }
    return {
      ...graphData,
      visibleLanguageIds: allLanguageIds,
      visibleEdgeIds: allEdgeIds,
      visibleQueryIds: new Set(Object.keys(QUERIES)),
      visibleTransformationIds: new Set(Object.keys(TRANSFORMATIONS))
    } as FilteredGraphData;
  });

  type EdgeType = {
    arrow: string;
    filled: boolean;
    description: string;
    status: string;
  };
  
  const GRAPH_EDGE_LEGEND_ORDER = [
    'poly',
    'not-poly',
    'no-poly-unknown-quasi',
    'no-poly-quasi',
    'unknown-poly-quasi',
    'no-quasi',
    'unknown',
    'unknown-both'
  ];

  const edgeTypesByStatus = new Map<string, EdgeType>([
    [
      'poly',
      {
        arrow: 'triangle',
        filled: true,
        description: 'A has equivalent representations in B of polynomial size.',
        status: 'poly'
      }
    ],
    [
      'not-poly',
      {
        arrow: 'square',
        filled: true,
        description: 'Polynomial size in B is ruled out for representations from A.',
        status: 'not-poly'
      }
    ],
    [
      'no-poly-unknown-quasi',
      {
        arrow: 'tee',
        filled: false,
        description: 'Polynomial size in B is ruled out. The quasipolynomial bound is open.',
        status: 'no-poly-unknown-quasi'
      }
    ],
    [
      'no-poly-quasi',
      {
        arrow: 'tee',
        filled: true,
        description: 'A has equivalent representations in B of quasipolynomial size. Polynomial size is ruled out.',
        status: 'no-poly-quasi'
      }
    ],
    [
      'unknown-poly-quasi',
      {
        arrow: 'triangle-cross',
        filled: false,
        description: 'A compiles to B with quasipolynomial size increase, although possibly less.',
        status: 'unknown-poly-quasi'
      }
    ],
    [
      'no-quasi',
      {
        arrow: 'square',
        filled: true,
        description: 'Quasipolynomial size in B is ruled out.',
        status: 'no-quasi'
      }
    ],
    [
      'unknown',
      {
        arrow: 'square',
        filled: false,
        description: 'Unknown whether A has equivalent representations in B of polynomial size.',
        status: 'unknown'
      }
    ],
    [
      'unknown-both',
      {
        arrow: 'square',
        filled: false,
        description: 'The size bounds are open.',
        status: 'unknown-both'
      }
    ]
  ]);

  const allEdgeTypes: EdgeType[] = GRAPH_EDGE_LEGEND_ORDER
    .map((status) => edgeTypesByStatus.get(status))
    .filter((edge): edge is EdgeType => edge !== undefined);

  // Determine which edge types are actually visible
  const visibleEdgeTypes = $derived.by(() => {
    const statusesInGraph = new Set<string>();
    
    // Collect statuses from adjacency matrix (only for visible edges)
    const { matrix, languageIds } = filteredData.adjacencyMatrix;
    for (let i = 0; i < languageIds.length; i++) {
      for (let j = 0; j < languageIds.length; j++) {
        const relation = matrix[i][j];
        if (relation) {
          // Check if this edge is actually visible (respects edge filters)
          const edgeId = `${languageIds[i]}->${languageIds[j]}`;
          if (filteredData.visibleEdgeIds.has(edgeId)) {
            statusesInGraph.add(relation.status);
          }
        }
      }
    }
    
    // Return only edge types that appear in the visible graph
    return allEdgeTypes.filter(et => statusesInGraph.has(et.status));
  });

  const displayedGraphEdgeTypes = $derived(visibleEdgeTypes);

  const hasVisibleConditionalSuccinctness = $derived.by(() => {
    const { matrix, languageIds } = filteredData.adjacencyMatrix;
    for (let i = 0; i < languageIds.length; i++) {
      for (let j = 0; j < languageIds.length; j++) {
        const relation = matrix[i][j];
        if (!relation?.assumption) continue;
        const edgeId = `${languageIds[i]}->${languageIds[j]}`;
        if (filteredData.visibleEdgeIds.has(edgeId)) return true;
      }
    }
    return false;
  });

  const isCollapsedSuccinctnessLegend = $derived(
    filteredData.complexities.poly?.notation === '$\\leq$'
  );

  const hasVisibleDerivedCells = $derived.by(() => {
    if (viewMode === 'succinctness') {
      const { matrix, languageIds } = filteredData.adjacencyMatrix;
      for (let i = 0; i < languageIds.length; i++) {
        for (let j = 0; j < languageIds.length; j++) {
          const relation = matrix[i][j];
          if (!relation?.derived && !relation?.dimmed) continue;
          const edgeId = `${languageIds[i]}->${languageIds[j]}`;
          if (filteredData.visibleEdgeIds.has(edgeId)) return true;
        }
      }
      return false;
    }

    if (viewMode === 'queries' || viewMode === 'transforms') {
      const isQueries = viewMode === 'queries';
      const visibleOperationIds = isQueries
        ? filteredData.visibleQueryIds
        : filteredData.visibleTransformationIds;

      for (const lang of filteredData.languages) {
        const supportMap = isQueries
          ? lang.properties.queries
          : lang.properties.transformations;
        if (!supportMap) continue;

        for (const [opId, support] of Object.entries(supportMap)) {
          if (!visibleOperationIds.has(opId)) continue;
          if (support.derived || support.dimmed) return true;
        }
      }
    }

    return false;
  });

  // Determine which operation tractability symbols are visible on graph nodes
  // Only show when operation filters are active (nodes have labelSuffix)
  const visibleOperationDisplays = $derived.by(() => {
    // In succinctness view, never show operation complexities on the legend
    if (viewMode === 'succinctness') return [];
    
    // In queries/transforms view, show all tractability categories that appear in studied cells.
    // Blank cells are intentionally excluded: they mean "not studied yet", not unknown.
    if (viewMode === 'queries' || viewMode === 'transforms') {
      const idsInUse = new Set<OperationTractabilityId>();
      const isQueries = viewMode === 'queries';
      const visibleOperationIds = isQueries
        ? filteredData.visibleQueryIds
        : filteredData.visibleTransformationIds;
      
      for (const lang of filteredData.languages) {
        const supportMap = isQueries 
          ? lang.properties.queries 
          : lang.properties.transformations;
        if (!supportMap) continue;
        
        for (const [opId, support] of Object.entries(supportMap)) {
          if (!visibleOperationIds.has(opId)) continue;
          idsInUse.add(getOperationTractabilityDisplay(support, isQueries ? 'query' : 'transformation').id);
        }
      }
      
      return getOrderedOperationTractabilityDisplays(idsInUse).map((display) =>
        display.id === 'intractable'
          ? getOperationTractabilityDisplay(
              { complexity: 'not-poly' },
              isQueries ? 'query' : 'transformation'
            )
          : display
      );
    }
    
    // Graph view: only show when operation filters are active
    const idsInUse = new Set<OperationTractabilityId>();
    
    // Only collect from nodes that have visual labelSuffix (meaning an operation filter is active)
    for (const lang of filteredData.languages) {
      if (!lang.visual?.labelSuffix) continue;
      
      // Parse the labelSuffix to find which operations are being displayed.
      // The format is "\n{symbol} {opCode}" for each operation.
      const suffix = lang.visual.labelSuffix;
      
      // Resolve properties so we can recover the displayed operation entry.
      // Missing operations should not have a suffix, so they do not appear here.
      const resolved = resolveLanguageProperties(
        lang.properties.queries,
        lang.properties.transformations
      );
      
      // Check queries
      for (const op of resolved.queries) {
        if (suffix.includes(op.code)) {
          idsInUse.add(getOperationTractabilityDisplay(op, 'query').id);
        }
      }
      // Check transformations
      for (const op of resolved.transformations) {
        if (suffix.includes(op.code)) {
          idsInUse.add(getOperationTractabilityDisplay(op, 'transformation').id);
        }
      }
    }
    
    return getOrderedOperationTractabilityDisplays(idsInUse);
  });

  const operationLegendTitle = $derived.by(() => {
    if (viewMode === 'queries') return 'Queries';
    if (viewMode === 'transforms') return 'Transformations';
    return 'Queries/Transformations';
  });


</script>

<div class="legends-container">
  {#if (viewMode === 'graph' && displayedGraphEdgeTypes.length > 0) || (viewMode === 'succinctness' && visibleEdgeTypes.length > 0)}
    <div class="legend">
      <h3 class="text-lg font-semibold text-gray-700 mb-2">Succinctness</h3>
      
      {#if viewMode === 'graph'}
        <!-- Graph view: show arrowhead examples -->
        <div class="legend-items">
          {#each displayedGraphEdgeTypes as edge (edge.status)}
            <div class="legend-row">
              <svg class="edge-example" viewBox="0 0 96 32" aria-hidden="true">
                <path d="M22 16h52" fill="none" stroke="currentColor" stroke-dasharray={edge.filled ? undefined : '4 3'} />
                <circle cx="12" cy="16" r="10" fill="white" stroke="currentColor" />
                <circle cx="84" cy="16" r="10" fill="white" stroke="currentColor" />
                <text x="12" y="20">A</text>
                <text x="84" y="20">B</text>
                {#if edge.arrow === 'triangle' || edge.arrow === 'triangle-cross'}
                  <path d="M65 11l9 5-9 5z" stroke="currentColor" fill={edge.filled ? 'currentColor' : 'white'} />
                  {#if edge.arrow === 'triangle-cross'}<path d="M63 10l0 12" stroke="currentColor" />{/if}
                {:else if edge.arrow === 'tee'}
                  <path d="M72 10v12" stroke="currentColor" stroke-width="2" />
                {:else}
                  <rect x="66" y="12" width="8" height="8" stroke="currentColor" fill={edge.filled ? 'currentColor' : 'white'} />
                {/if}
              </svg>
              <p class="description">{edge.description}</p>
            </div>
          {/each}
        </div>
      {:else}
        <!-- Matrix view: show LaTeX notation with descriptions -->
        <p class="text-gray-600 text-sm mb-4">
          In row A and column B,
        </p>
        <div class="legend-items matrix-legend">
          {#if isCollapsedSuccinctnessLegend}
            <div class="legend-row matrix-row">
              <span class="matrix-notation" style="color: {filteredData.complexities.poly?.color ?? '#22c55e'}">
                <MathText text={'$A \\leq B$'} className="inline" />
              </span>
              <span class="matrix-description">B has equivalent representations in A of polynomial size.</span>
            </div>
            {#if hasVisibleConditionalSuccinctness}
              <div class="legend-row matrix-row assumption-row">
                <span class="matrix-notation assumption-marker">
                  <MathText text={'$\\leq^*$'} className="inline" />
                </span>
                <span class="matrix-description">
                  Relation <MathText text={'$\\leq$'} className="inline" /> holds under complexity assumption.
                </span>
              </div>
            {/if}
          {:else}
            <div class="legend-row matrix-row">
              <span class="matrix-notation" style="color: {filteredData.complexities.poly?.color ?? '#22c55e'}">
                <MathText text={'$A \\leq_p B$'} className="inline" />
              </span>
              <span class="matrix-description">B has equivalent representations in A of polynomial size.</span>
            </div>
            <div class="legend-row matrix-row">
              <span class="matrix-notation" style="color: {filteredData.complexities['no-poly-quasi']?.color ?? '#f97316'}">
                <MathText text={'$A \\leq_q B$'} className="inline" />
              </span>
              <span class="matrix-description">B has equivalent representations in A of quasipolynomial size.</span>
            </div>
            <div class="legend-row matrix-row assumption-row">
              <span class="matrix-notation assumption-marker">
                <MathText text={'$\\leq^*$'} className="inline" />
              </span>
              <span class="matrix-description">
                Relation <MathText text={'$\\leq$'} className="inline" /> holds under complexity assumption.
              </span>
            </div>
            <div class="legend-row matrix-row">
              <span class="matrix-notation">
                <MathText text={'$\\leq^?$'} className="inline" />
              </span>
              <span class="matrix-description">Unknown whether <MathText text={'$\\leq$'} className="inline" /> holds.</span>
            </div>
          {/if}
          {#if hasVisibleDerivedCells}
            <div class="legend-row matrix-row">
              <span class="matrix-notation">
                <span class="derived-swatch" aria-hidden="true"></span>
              </span>
              <span class="matrix-description">The propagator inferred this entry. It may already appear in the literature.</span>
            </div>
          {/if}
        </div>
      {/if}
    </div>
  {/if}
  
  {#if visibleOperationDisplays.length > 0 || (hasVisibleDerivedCells && (viewMode === 'queries' || viewMode === 'transforms'))}
    <div class="legend-section">
      <h5>{operationLegendTitle}</h5>
      {#each visibleOperationDisplays as display}
        <div class="legend-row">
          <span class={`operation-symbol ${display.cssClass}`}>{@html display.symbolHtml}</span>
          <span title={display.description}>{display.label}</span>
        </div>
      {/each}
      {#if hasVisibleDerivedCells}
        <div class="legend-row">
          <span class="derived-swatch" aria-hidden="true"></span>
          <span>The propagator inferred this entry. It may already appear in the literature.</span>
        </div>
      {/if}
    </div>
  {/if}
</div>

<style>
  .legends-container {
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }

  .legend {
    background: #f9fafb;
    border: 1px solid #e5e7eb;
    border-radius: 0.5rem;
    padding: 1.25rem;
  }

  h3 {
    margin: 0 0 1rem 0;
    font-size: 1.125rem;
    font-weight: 600;
    color: #1f2937;
  }

  .legend-items {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .legend-row {
    display: flex;
    align-items: center;
    gap: 1rem;
  }

  .edge-example {
    width: 86px;
    flex: 0 0 86px;
    color: #475569;
  }

  .edge-example text {
    font-size: 11px;
    font-weight: 600;
    text-anchor: middle;
    fill: currentColor;
  }

  .description {
    flex: 1;
    margin: 0;
    font-size: 0.875rem;
    color: #4b5563;
    line-height: 1.5;
  }

  .legend-section {
    background: #f9fafb;
    border: 1px solid #e5e7eb;
    border-radius: 0.5rem;
    padding: 1.25rem;
  }

  .legend-section h5 {
    margin: 0 0 1rem 0;
    font-size: 1.125rem;
    font-weight: 600;
    color: #1f2937;
  }

  .legend-section .legend-row {
    padding: 0.25rem 0;
    font-size: 0.875rem;
    color: #4b5563;
  }

  .operation-symbol {
    display: inline-grid;
    width: 1.65rem;
    height: 1.35rem;
    place-items: center;
    border-radius: 0.2rem;
    text-align: center;
    font-family: KaTeX_Main, "Times New Roman", serif;
    font-size: 1rem;
    font-weight: 700;
  }

  .derived-swatch {
    display: inline-block;
    width: 1.65rem;
    height: 1.35rem;
    border: 1px solid #d1d5db;
    border-radius: 0.2rem;
    background: repeating-linear-gradient(
      -45deg,
      transparent,
      transparent 6px,
      rgba(156, 163, 175, 0.3) 6px,
      rgba(156, 163, 175, 0.3) 7px
    );
  }

  /* Matrix view legend styles */
  .matrix-legend {
    gap: 0.5rem;
  }

  .matrix-row {
    gap: 0.75rem;
  }

  .matrix-notation {
    display: inline-block;
    min-width: 6rem;
    text-align: left;
    font-size: 0.875rem;
  }

  .matrix-description {
    font-size: 0.875rem;
    color: #4b5563;
  }

  .assumption-row {
    margin-top: 0.25rem;
  }

  .assumption-marker {
    font-weight: 700;
    color: #1f2937;
  }
</style>
