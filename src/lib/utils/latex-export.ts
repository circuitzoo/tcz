import type {
  DirectedSuccinctnessRelation,
  FilteredGraphData,
  GraphData,
  KCOpSupport,
  KCLanguage,
  NodePosition,
  ViewMode
} from '../types.js';
import { QUERIES, TRANSFORMATIONS } from '../data/operations.js';
import { succinctnessBoundAssumptions } from '../data/complexities.js';
import { normalizeEdgePairs } from './graph-layout.js';
import { compareByCanonicalOrder } from './canonical-order.js';

export type LatexExport = {
  filename: string;
  content: string;
};

export type LatexExportOptions = {
  nodePositions?: Record<string, NodePosition>;
};

const POSITIVE_COMPILATION_STATUSES = new Set([
  'poly',
  'unknown-poly-quasi',
  'no-poly-quasi'
]);

const OPERATION_MACROS: Record<string, string> = {
  CO: '\\CO',
  VA: '\\VA',
  CE: '\\CE',
  IM: '\\IM',
  EQ: '\\EQ',
  SE: '\\SE',
  CT: '\\CT',
  ME: '\\ME',
  CD: '\\CD',
  FO: '\\FO',
  SFO: '\\SFO',
  NOT_C: '\\NOTC',
  AND_C: '\\ANDC',
  AND_BC: '\\ANDBC',
  OR_C: '\\ORC',
  OR_BC: '\\ORBC'
};

const GRAPH_TIPS: Record<string, string> = {
  poly: 'Stealth',
  'no-poly-unknown-quasi': 'Bar',
  'no-poly-quasi': 'Bar',
  'unknown-poly-quasi': 'Stealth[open]',
  'unknown-both': 'Square[open]',
  unknown: 'Square[open]',
  'no-quasi': 'Square',
  'not-poly': 'Square',
  'unknown-to-us': 'Circle[open]'
};

function latexLanguage(name: string): string {
  const familyMatch = name.match(/^(.+)\$_(.+)\$$/);
  if (familyMatch) {
    return '\\langfam{' + familyMatch[1].replace(/\$/g, '') + '}{' + familyMatch[2].replace(/\$/g, '') + '}';
  }
  return '\\langref{' + name.replace(/\$/g, '').replace(/_/g, '\\_') + '}';
}

function latexGraphLabel(language: KCLanguage): string {
  const suffix = language.visual?.labelSuffix?.trim();
  if (!suffix) return latexLanguage(language.name);
  const suffixLines = suffix
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => line
      .replace(/\$([^$]+)\$/g, '\\ensuremath{$1}')
      .replace(/✓/g, '\\ensuremath{\\checkmark}')
      .replace(/○/g, '\\ensuremath{\\circ}')
      .replace(/●/g, '\\ensuremath{\\bullet}'));
  return [latexLanguage(language.name), ...suffixLines].join('\\\\[-1pt]');
}

function visibleLanguageIds(data: GraphData | FilteredGraphData): string[] {
  const visible = 'visibleLanguageIds' in data
    ? data.visibleLanguageIds
    : new Set(data.languages.map((language) => language.id));
  const languageById = new Map(data.languages.map((language) => [language.id, language]));

  const hasPositiveCompilation = (sourceId: string, targetId: string): boolean => {
    const sourceIndex = data.adjacencyMatrix.indexByLanguage[sourceId];
    const targetIndex = data.adjacencyMatrix.indexByLanguage[targetId];
    if (sourceIndex === undefined || targetIndex === undefined) return false;
    const status = data.adjacencyMatrix.matrix[sourceIndex]?.[targetIndex]?.status;
    return Boolean(status && POSITIVE_COMPILATION_STATUSES.has(status));
  };

  return data.adjacencyMatrix.languageIds
    .filter((id) => visible.has(id) && languageById.has(id))
    .sort((a, b) => {
      const getName = (id: string) => languageById.get(id)?.name.toLowerCase() ?? id;
      return compareByCanonicalOrder(a, b, getName, {
        isNewLanguage: () => false,
        getCurrentIndex: (id) => data.adjacencyMatrix.indexByLanguage[id] ?? 0,
        hasPositiveCompilation
      });
    });
}

function languagesForIds(data: GraphData | FilteredGraphData, ids: string[]): KCLanguage[] {
  const languageById = new Map(data.languages.map((language) => [language.id, language]));
  return ids.flatMap((id) => {
    const language = languageById.get(id);
    return language ? [language] : [];
  });
}

function isCollapsed(data: GraphData | FilteredGraphData): boolean {
  return data.complexities.poly?.notation === '$\\leq$';
}

function numeric(value: number): string {
  const rounded = Math.abs(value) < 0.0005 ? 0 : value;
  return rounded.toFixed(3).replace(/\.?0+$/, '');
}

function languageMacros(): string {
  return [
    '% Override these before \\input if your paper has its own language-name style.',
    '\\providecommand{\\langref}[1]{\\textbf{#1}}',
    '\\providecommand{\\langfam}[2]{\\textbf{#1$_{#2}$}}'
  ].join('\n');
}

function operationMacros(): string {
  return [
    '% Fallback operation labels; existing definitions in the surrounding paper take precedence.',
    '\\providecommand{\\CO}{CO}',
    '\\providecommand{\\VA}{VA}',
    '\\providecommand{\\CE}{CE}',
    '\\providecommand{\\IM}{IM}',
    '\\providecommand{\\EQ}{EQ}',
    '\\providecommand{\\SE}{SE}',
    '\\providecommand{\\CT}{CT}',
    '\\providecommand{\\ME}{ME}',
    '\\providecommand{\\CD}{CD}',
    '\\providecommand{\\FO}{FO}',
    '\\providecommand{\\SFO}{SFO}',
    '\\providecommand{\\NOTC}{\\ensuremath{\\neg\\mathrm{C}}}',
    '\\providecommand{\\ANDC}{\\ensuremath{\\wedge\\mathrm{C}}}',
    '\\providecommand{\\ANDBC}{\\ensuremath{\\wedge\\mathrm{BC}}}',
    '\\providecommand{\\ORC}{\\ensuremath{\\vee\\mathrm{C}}}',
    '\\providecommand{\\ORBC}{\\ensuremath{\\vee\\mathrm{BC}}}'
  ].join('\n');
}

function importInstructions(kind: 'graph' | 'table', filename: string): string {
  const environment = kind === 'graph' ? 'figure' : 'table';
  const requiredPackages = kind === 'graph'
    ? [
        '%   \\usepackage{amsmath,amssymb}',
        '%   \\usepackage{graphicx}',
        '%   \\usepackage{tikz}',
        '%   \\usetikzlibrary{arrows.meta,shapes.geometric}'
      ]
    : [
        '%   \\usepackage{amsmath,amssymb}',
        '%   \\usepackage{graphicx}'
      ];
  const includeLine = kind === 'graph'
    ? '%   \\resizebox{\\linewidth}{!}{\\input{' + filename + '}}'
    : '%   \\input{' + filename + '}';

  return [
    '% -----------------------------------------------------------------------------',
    '% HOW TO INCLUDE THIS EXPORT IN A PAPER',
    '% This file is a LaTeX fragment, not a standalone document.',
    '% Add these once to your preamble:',
    ...requiredPackages,
    '% Then place the following where you want the ' + kind + ':',
    '%   \\begin{' + environment + '}[tb]',
    '%   \\centering',
    includeLine,
    '%   \\caption{...}',
    '%   \\label{' + (kind === 'graph' ? 'fig' : 'tab') + ':tcz-' + filename.replace(/^tcz-/, '').replace(/\.tex$/, '') + '}',
    '%   \\end{' + environment + '}',
    kind === 'graph'
      ? '% For a two-column paper, prefer figure* so the labels remain readable.'
      : '% The export already constrains wide tables to \\textwidth.',
    '% -----------------------------------------------------------------------------'
  ].join('\n');
}

function sharedCellStyles(): string {
  return [
    '\\providecommand{\\TCZCellPoly}{\\ensuremath{\\leq_p}}',
    '\\providecommand{\\TCZCellPolyConditional}{\\ensuremath{\\leq_p^{\\ast}}}',
    '\\providecommand{\\TCZCellNoPolyUnknownQuasi}{\\ensuremath{\\not\\leq_p\\;\\leq_q^{?}}}',
    '\\providecommand{\\TCZCellNoPolyUnknownQuasiConditional}{\\ensuremath{\\not\\leq_p^{\\ast}\\;\\leq_q^{?}}}',
    '\\providecommand{\\TCZCellNoPolyQuasi}{\\ensuremath{\\not\\leq_p\\;\\leq_q}}',
    '\\providecommand{\\TCZCellNoPolyQuasiConditional}{\\ensuremath{\\not\\leq_p^{\\ast}\\;\\leq_q}}',
    '\\providecommand{\\TCZCellNoPolyQuasiQuasiConditional}{\\ensuremath{\\not\\leq_p\\;\\leq_q^{\\ast}}}',
    '\\providecommand{\\TCZCellNoPolyQuasiBothConditional}{\\ensuremath{\\not\\leq_p^{\\ast}\\;\\leq_q^{\\ast}}}',
    '\\providecommand{\\TCZCellUnknownPolyQuasi}{\\ensuremath{\\leq_p^{?}\\;\\leq_q}}',
    '\\providecommand{\\TCZCellUnknownPolyQuasiConditional}{\\ensuremath{\\leq_p^{?}\\;\\leq_q^{\\ast}}}',
    '\\providecommand{\\TCZCellUnknownBoth}{\\ensuremath{?}}',
    '\\providecommand{\\TCZCellNoQuasi}{\\ensuremath{\\not\\leq_q}}',
    '\\providecommand{\\TCZCellNoQuasiConditional}{\\ensuremath{\\not\\leq_q^{\\ast}}}',
    '\\providecommand{\\TCZCellPolyCollapsed}{\\ensuremath{\\leq}}',
    '\\providecommand{\\TCZCellPolyCollapsedConditional}{\\ensuremath{\\leq^{\\ast}}}',
    '\\providecommand{\\TCZCellNotPolyCollapsed}{\\ensuremath{\\not\\leq}}',
    '\\providecommand{\\TCZCellNotPolyCollapsedConditional}{\\ensuremath{\\not\\leq^{\\ast}}}',
    '\\providecommand{\\TCZCellUnknownCollapsed}{\\ensuremath{?}}',
    '\\providecommand{\\TCZOperationPoly}{\\ensuremath{\\checkmark}}',
    '\\providecommand{\\TCZOperationPolyConditional}{\\ensuremath{\\checkmark^{\\ast}}}',
    '\\providecommand{\\TCZOperationNoPoly}{\\ensuremath{\\bullet}}',
    '\\providecommand{\\TCZOperationNoPolyConditional}{\\ensuremath{\\circ}}',
    '\\providecommand{\\TCZOperationUnknown}{\\ensuremath{?}}'
  ].join('\n');
}

function relationCell(relation: DirectedSuccinctnessRelation | null, collapsed: boolean): string {
  const status = relation?.status ?? 'unknown-both';
  const [primaryAssumption, quasiAssumption] = relation ? succinctnessBoundAssumptions(relation) : [];
  const conditional = Boolean(primaryAssumption);
  if (collapsed) {
    if (status === 'poly') return conditional ? '\\TCZCellPolyCollapsedConditional' : '\\TCZCellPolyCollapsed';
    if (status === 'not-poly') return conditional ? '\\TCZCellNotPolyCollapsedConditional' : '\\TCZCellNotPolyCollapsed';
    return '\\TCZCellUnknownCollapsed';
  }

  const suffix = conditional ? 'Conditional' : '';
  switch (status) {
    case 'poly':
      return '\\TCZCellPoly' + suffix;
    case 'no-poly-unknown-quasi':
      return '\\TCZCellNoPolyUnknownQuasi' + suffix;
    case 'no-poly-quasi':
      if (quasiAssumption) {
        return conditional ? '\\TCZCellNoPolyQuasiBothConditional' : '\\TCZCellNoPolyQuasiQuasiConditional';
      }
      return '\\TCZCellNoPolyQuasi' + suffix;
    case 'unknown-poly-quasi':
      return '\\TCZCellUnknownPolyQuasi' + suffix;
    case 'no-quasi':
      return '\\TCZCellNoQuasi' + suffix;
    default:
      return '\\TCZCellUnknownBoth';
  }
}

function operationCell(support: KCOpSupport | undefined): string {
  if (!support || ['unknown', 'unknown-both', 'unknown-to-us', 'unknown-poly-quasi'].includes(support.complexity)) {
    return '\\TCZOperationUnknown';
  }
  if (support.complexity === 'poly') {
    return support.assumption ? '\\TCZOperationPolyConditional' : '\\TCZOperationPoly';
  }
  return support.assumption ? '\\TCZOperationNoPolyConditional' : '\\TCZOperationNoPoly';
}

function relationAt(data: GraphData | FilteredGraphData, sourceId: string, targetId: string): DirectedSuccinctnessRelation | null {
  const sourceIndex = data.adjacencyMatrix.indexByLanguage[sourceId];
  const targetIndex = data.adjacencyMatrix.indexByLanguage[targetId];
  if (sourceIndex === undefined || targetIndex === undefined) return null;
  return data.adjacencyMatrix.matrix[sourceIndex]?.[targetIndex] ?? null;
}

function arrowSpec(sourceStatus: string | null, targetStatus: string | null): string {
  const sourceTip = sourceStatus ? GRAPH_TIPS[sourceStatus] : null;
  const targetTip = targetStatus ? GRAPH_TIPS[targetStatus] : null;
  if (sourceTip && targetTip) return '{' + sourceTip + '}-{' + targetTip + '}';
  if (sourceTip) return '{' + sourceTip + '}-';
  if (targetTip) return '-{' + targetTip + '}';
  return '';
}

function graphStyles(): string {
  return [
    '\\tikzset{',
    '  tcz export node/.style={ellipse, draw=black!35, fill=white, minimum width=10mm, minimum height=7.5mm, inner xsep=3.5pt, inner ysep=2pt, align=center, font=\\small\\bfseries},',
    '  tcz export edge/.style={draw=black!55, line width=.55pt, rounded corners=2pt}',
    '}'
  ].join('\n');
}

function graphPositions(
  data: GraphData | FilteredGraphData,
  languages: KCLanguage[],
  livePositions: Record<string, NodePosition> | undefined
): Map<string, NodePosition> {
  const configured = data.defaultNodePositionsByLanguageName ?? {};
  const result = new Map<string, NodePosition>();
  languages.forEach((language, index) => {
    const position = livePositions?.[language.id] ?? configured[language.name];
    result.set(language.id, position ?? { x: index * 160, y: Math.floor(index / 6) * 160 });
  });
  return result;
}

function graphExportCoordinates(
  languages: KCLanguage[],
  positions: Map<string, NodePosition>
): Map<string, NodePosition> {
  const values = Array.from(positions.values());
  const minX = Math.min(...values.map((position) => position.x));
  const maxX = Math.max(...values.map((position) => position.x));
  const minY = Math.min(...values.map((position) => position.y));
  const maxY = Math.max(...values.map((position) => position.y));
  const width = Math.max(maxX - minX, 1);
  const height = Math.max(maxY - minY, 1);

  // The browser layout permits closely stacked nodes. In TeX that makes labels
  // collide, so preserve its horizontal order while giving each visual row room.
  const rowTolerance = Math.max(height * 0.03, 1);
  const orderedByY = [...languages].sort((left, right) => {
    const yDifference = positions.get(left.id)!.y - positions.get(right.id)!.y;
    return yDifference || left.id.localeCompare(right.id);
  });
  const rows: KCLanguage[][] = [];
  const rowAnchors: number[] = [];
  for (const language of orderedByY) {
    const y = positions.get(language.id)!.y;
    const lastRow = rows.length - 1;
    if (lastRow < 0 || Math.abs(y - rowAnchors[lastRow]) > rowTolerance) {
      rows.push([language]);
      rowAnchors.push(y);
    } else {
      rows[lastRow].push(language);
    }
  }

  const xScale = 15.5 / width;
  const rowGap = Math.max(...languages.map((language) => graphNodeSize(language).height)) + 0.75;
  const result = new Map<string, NodePosition>();
  rows.forEach((row, rowIndex) => {
    const rowByX = [...row].sort((left, right) => {
      const xDifference = positions.get(left.id)!.x - positions.get(right.id)!.x;
      return xDifference || left.id.localeCompare(right.id);
    });
    let previousX = Number.NEGATIVE_INFINITY;
    let previousWidth = 0;
    rowByX.forEach((language) => {
      const position = positions.get(language.id)!;
      const labelWidth = graphNodeSize(language).width;
      const preferredX = (position.x - minX) * xScale;
      const minimumX = previousX + (previousWidth + labelWidth) / 2 + 0.35;
      result.set(language.id, {
        x: Math.max(preferredX, minimumX),
        y: (rows.length - 1 - rowIndex) * rowGap
      });
      previousX = Math.max(preferredX, minimumX);
      previousWidth = labelWidth;
    });
  });
  return result;
}

function graphNodeSize(language: KCLanguage): { width: number; height: number } {
  const nameLength = language.name.replace(/[^A-Za-z0-9<>-]/g, '').length;
  const extraLines = (language.visual?.labelSuffix ?? '').trim().split(/\n+/).filter(Boolean);
  const longestLine = Math.max(nameLength, ...extraLines.map((line) => line.replace(/\\[A-Za-z]+|[^A-Za-z0-9<>-]/g, '').length));
  // These bounds include the ellipse and its padding in TikZ's default centimetres.
  return { width: Math.max(1.2, longestLine * 0.30 + 0.8), height: 0.9 + 0.53 * extraLines.length };
}

type NodeBounds = {
  left: number;
  right: number;
  bottom: number;
  top: number;
};

function crossesNode(start: NodePosition, end: NodePosition, bounds: NodeBounds): boolean {
  // Intersect the segment's parameter interval with the two coordinate intervals.
  let enters = 0;
  let leaves = 1;
  for (const [from, to, min, max] of [
    [start.x, end.x, bounds.left, bounds.right],
    [start.y, end.y, bounds.bottom, bounds.top]
  ]) {
    const delta = to - from;
    if (delta === 0) {
      if (from < min || from > max) return false;
      continue;
    }
    const first = (min - from) / delta;
    const last = (max - from) / delta;
    enters = Math.max(enters, Math.min(first, last));
    leaves = Math.min(leaves, Math.max(first, last));
    if (enters > leaves) return false;
  }
  return true;
}

function routeGraphEdge(start: NodePosition, end: NodePosition, obstacles: NodeBounds[]): NodePosition[] {
  const canConnect = (from: NodePosition, to: NodePosition) =>
    !obstacles.some((bounds) => crossesNode(from, to, bounds));
  if (canConnect(start, end)) return [];

  // A shortest detour around rectangular node bounds can turn at their corners.
  const clearance = 0.14;
  const corners = obstacles.flatMap(({ left, right, bottom, top }) => [
    { x: left - clearance, y: bottom - clearance },
    { x: left - clearance, y: top + clearance },
    { x: right + clearance, y: bottom - clearance },
    { x: right + clearance, y: top + clearance }
  ]);
  const points = [start, end, ...corners];
  const distances = points.map(() => Infinity);
  const previous = points.map(() => -1);
  const remaining = new Set(points.keys());
  distances[0] = 0;

  while (remaining.size) {
    let nearest = -1;
    for (const index of remaining) {
      if (nearest === -1 || distances[index] < distances[nearest]) nearest = index;
    }
    if (nearest === 1 || distances[nearest] === Infinity) break;
    remaining.delete(nearest);
    for (const index of remaining) {
      const from = points[nearest];
      const to = points[index];
      const distance = distances[nearest] + Math.hypot(to.x - from.x, to.y - from.y);
      if (distance >= distances[index] || !canConnect(from, to)) continue;
      distances[index] = distance;
      previous[index] = nearest;
    }
  }

  const bends: NodePosition[] = [];
  for (let index = previous[1]; index > 0; index = previous[index]) bends.push(points[index]);
  return bends.reverse();
}

export function renderGraphLatex(
  data: GraphData | FilteredGraphData,
  options: LatexExportOptions = {}
): string {
  const ids = visibleLanguageIds(data);
  const languages = languagesForIds(data, ids);
  if (languages.length === 0) {
    return [
      importInstructions('graph', 'tcz-graph'),
      '% No languages are visible under the current filters.',
      '\\begin{center}\\emph{No languages are visible under the current filters.}\\end{center}'
    ].join('\n');
  }
  const positions = graphPositions(data, languages, options.nodePositions);
  const exportCoordinates = graphExportCoordinates(languages, positions);
  const nodeNames = new Map(languages.map((language, index) => [language.id, 'tczn' + (index + 1)]));
  const visibleEdges = 'visibleEdgeIds' in data ? data.visibleEdgeIds : null;
  const visibleIds = new Set(languages.map((language) => language.id));

  const nodeBounds = languages.map((language) => {
    const { x, y } = exportCoordinates.get(language.id)!;
    const { width, height } = graphNodeSize(language);
    return {
      id: language.id,
      left: x - width / 2,
      right: x + width / 2,
      bottom: y - height / 2,
      top: y + height / 2
    };
  });

  const nodeLines = languages.map((language) => {
    const position = exportCoordinates.get(language.id)!;
    return '\\node[tcz export node] (' + nodeNames.get(language.id) + ') at (' + numeric(position.x) + ',' + numeric(position.y) + ') {' + latexGraphLabel(language) + '};';
  });

  const edgeLines = normalizeEdgePairs(data.adjacencyMatrix)
    .filter((edge) => visibleIds.has(edge.nodeA) && visibleIds.has(edge.nodeB))
    .flatMap((edge) => {
      const forwardVisible = !visibleEdges || visibleEdges.has(edge.nodeA + '->' + edge.nodeB);
      const backwardVisible = !visibleEdges || visibleEdges.has(edge.nodeB + '->' + edge.nodeA);
      const forwardStatus = forwardVisible ? edge.aToB : null;
      const backwardStatus = backwardVisible ? edge.bToA : null;
      const arrows = arrowSpec(backwardStatus, forwardStatus);
      if (!arrows) return [];
      const obstacles = nodeBounds.filter(({ id }) => id !== edge.nodeA && id !== edge.nodeB);
      const bends = routeGraphEdge(exportCoordinates.get(edge.nodeA)!, exportCoordinates.get(edge.nodeB)!, obstacles);
      const path = [
        '(' + nodeNames.get(edge.nodeA) + ')',
        ...bends.map(({ x, y }) => '(' + numeric(x) + ',' + numeric(y) + ')'),
        '(' + nodeNames.get(edge.nodeB) + ')'
      ].join(' -- ');
      return ['\\draw[tcz export edge, ' + arrows + '] ' + path + ';'];
    });

  return [
    importInstructions('graph', 'tcz-graph'),
    '% Filters and browser node positions guide the export; closely stacked nodes are separated for legibility.',
    languageMacros(),
    graphStyles(),
    '\\begin{tikzpicture}',
    ...nodeLines,
    ...edgeLines,
    '\\end{tikzpicture}'
  ].join('\n');
}

function operationLegend(subject: string): string {
  return '\\TCZOperationPoly{} ' + subject + ' exists. \\TCZOperationNoPoly{} Polynomial time is ruled out. ' +
    '\\TCZOperationPolyConditional{} and \\TCZOperationNoPolyConditional{} mark conditional results. ' +
    '\\TCZOperationUnknown{} marks an open result.';
}

function renderRelationTable(data: GraphData | FilteredGraphData, translations: boolean): string {
  const ids = visibleLanguageIds(data);
  const languages = languagesForIds(data, ids);
  const collapsed = isCollapsed(data);
  const headerCells = languages.map((language) => '\\rotatebox{90}{' + latexLanguage(language.name) + '}');
  const rowLines = languages.map((rowLanguage) => {
    const cells = languages.map((columnLanguage) => {
      if (rowLanguage.id === columnLanguage.id) return '\\ensuremath{=}';
      if (translations) {
        const matrix = data.translatabilityMatrix;
        const source = matrix?.indexByLanguage[columnLanguage.id];
        const target = matrix?.indexByLanguage[rowLanguage.id];
        const translation = source === undefined || target === undefined ? null : matrix?.matrix[source]?.[target];
        return operationCell(translation ? {
          complexity: translation.status === 'poly' ? 'poly' : 'no-poly-unknown-quasi',
          assumption: translation.assumption,
          refs: translation.refs
        } : undefined);
      }
      const relation = relationAt(data, columnLanguage.id, rowLanguage.id);
      return relationCell(relation, collapsed);
    });
    return latexLanguage(rowLanguage.name) + ' & ' + cells.join(' & ') + ' \\\\';
  });
  const columnSpec = 'l' + 'c'.repeat(languages.length);
  const boundLegend = collapsed
    ? 'The symbol $\\leq$ denotes polynomial size.'
    : 'The subscripts $p$ and $q$ denote polynomial and quasipolynomial size.';

  return [
    importInstructions('table', translations ? 'tcz-translatability-table' : 'tcz-succinctness-table'),
    '% Rows are targets and columns are sources.',
    languageMacros(),
    sharedCellStyles(),
    '\\begin{center}',
    '\\small',
    'Rows are targets and columns are sources.\\par\\smallskip',
    translations ? operationLegend('A polynomial-time translation')
      : boundLegend + ' A slash rules out the bound, $?$ marks an open bound, and $\\ast$ marks a conditional bound.',
    '\\par\\medskip',
    '\\scriptsize',
    '\\renewcommand{\\arraystretch}{1.15}',
    '\\setlength{\\tabcolsep}{3pt}',
    '\\resizebox{\\linewidth}{!}{%',
    '\\begin{tabular}{' + columnSpec + '}',
    ' & ' + headerCells.join(' & ') + ' \\\\ \\hline',
    ...rowLines,
    '\\end{tabular}%',
    '}',
    '\\end{center}'
  ].join('\n');
}

export function renderSuccinctnessTableLatex(data: GraphData | FilteredGraphData): string {
  return renderRelationTable(data, false);
}

export function renderTranslatabilityTableLatex(data: GraphData | FilteredGraphData): string {
  return renderRelationTable(data, true);
}

function operationTable(
  data: GraphData | FilteredGraphData,
  kind: 'queries' | 'transforms'
): string {
  const ids = visibleLanguageIds(data);
  const languages = languagesForIds(data, ids);
  const definitions = kind === 'queries' ? QUERIES : TRANSFORMATIONS;
  const visibleOperations = kind === 'queries'
    ? ('visibleQueryIds' in data ? data.visibleQueryIds : new Set(Object.keys(definitions)))
    : ('visibleTransformationIds' in data ? data.visibleTransformationIds : new Set(Object.keys(definitions)));
  const operationIds = Object.keys(definitions).filter((id) => visibleOperations.has(id));
  const headerCells = operationIds.map((id) => OPERATION_MACROS[id] ?? definitions[id]?.code ?? id);
  const rowLines = languages.map((language) => {
    const supportMap = kind === 'queries' ? language.properties.queries : language.properties.transformations;
    const cells = operationIds.map((id) => operationCell(supportMap?.[id] ?? supportMap?.[definitions[id]?.code ?? id]));
    return latexLanguage(language.name) + ' & ' + cells.join(' & ') + ' \\\\';
  });
  const columnSpec = 'l' + 'c'.repeat(operationIds.length);
  const title = kind === 'queries' ? 'query' : 'transformation';

  return [
    importInstructions('table', 'tcz-' + (kind === 'queries' ? 'queries-table' : 'transformations-table')),
    '% Filters reflect the current view.',
    languageMacros(),
    operationMacros(),
    sharedCellStyles(),
    '\\begin{center}',
    '\\small',
    operationLegend('A polynomial-time ' + title + ' algorithm'),
    '\\par\\medskip',
    '\\scriptsize',
    '\\renewcommand{\\arraystretch}{1.15}',
    '\\setlength{\\tabcolsep}{4pt}',
    '\\begin{tabular}{' + columnSpec + '}',
    ' & ' + headerCells.join(' & ') + ' \\\\ \\hline',
    ...rowLines,
    '\\end{tabular}',
    '\\end{center}'
  ].join('\n');
}

export function renderQueriesTableLatex(data: GraphData | FilteredGraphData): string {
  return operationTable(data, 'queries');
}

export function renderTransformationsTableLatex(data: GraphData | FilteredGraphData): string {
  return operationTable(data, 'transforms');
}

export function createLatexExport(
  viewMode: ViewMode,
  data: GraphData | FilteredGraphData,
  options: LatexExportOptions = {}
): LatexExport {
  switch (viewMode) {
    case 'graph':
      return { filename: 'tcz-graph.tex', content: renderGraphLatex(data, options) };
    case 'succinctness':
      return { filename: 'tcz-succinctness-table.tex', content: renderSuccinctnessTableLatex(data) };
    case 'queries':
      return { filename: 'tcz-queries-table.tex', content: renderQueriesTableLatex(data) };
    case 'transforms':
      return { filename: 'tcz-transformations-table.tex', content: renderTransformationsTableLatex(data) };
  }
}
