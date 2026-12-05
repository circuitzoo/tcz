import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const database = JSON.parse(readFileSync(new URL('../src/lib/data/database.json', import.meta.url)));
const languages = new Map(database.languages.map((language) => [language.name.replace(/\$/g, ''), language]));
const relationSymbols = new Map(database.relationTypes.map((type) => [type.id, type.label.replace(/\$/g, '')]));
const operationKeys = Object.fromEntries(Object.entries(database.operations).map(([kind, operations]) => [
  kind, new Map(Object.entries(operations).map(([key, operation]) => [operation.code, key]))
]));
const operationSymbols = {
  tractable: 'solid check', 'conditional-tractable': 'hollow check',
  intractable: '●', 'conditional-intractable': '○', unknown: '?'
};

export async function checkAllMatrixCells(page, origin) {
  const viewport = page.viewportSize();
  const context = await page.context().browser().newContext({ viewport });
  try {
    await context.addInitScript(() => {
      localStorage.setItem('kcm_filter_deltas_v2', JSON.stringify([['language-visibility', { mode: 'all', ids: [] }]]));
    });
    const matrixPage = await context.newPage();
    const browserErrors = [];
    matrixPage.on('pageerror', (error) => browserErrors.push(error.message));
    await matrixPage.goto(origin, { waitUntil: 'domcontentloaded' });
    await matrixPage.locator('.visual-panel canvas').first().waitFor();
    for (const [view, kind] of [['Succinctness', null], ['Queries', 'queries'], ['Transforms', 'transformations']]) {
      await matrixPage.getByRole('button', { name: view, exact: true }).click();
      const region = matrixPage.locator('.visual-panel .matrix-scroll:visible');
      await region.locator('.row-header').nth(languages.size - 1).waitFor();
      await matrixPage.evaluate(() => document.fonts.ready);
      const { rows, columns, cells, pageWidth } = await region.evaluate((matrix, kind) => {
        const label = (element) => element.title.slice('Select '.length);
        const rows = [...matrix.querySelectorAll('.row-header .language-select-button')].map(label);
        const columns = [...matrix.querySelectorAll('.col-header button')].map((element) =>
          kind ? element.innerText.trim() : label(element));
        const cells = [...matrix.querySelectorAll(kind ? 'tbody tr td' : '.matrix-cell-shell')].map((element) => {
          const button = element.querySelector('button');
          const symbol = button?.querySelector('.cell-symbol, .cell-short') ?? button;
          const visual = symbol?.querySelector('.katex-html, svg') ?? symbol;
          const box = button?.getBoundingClientRect();
          const ink = visual?.getBoundingClientRect();
          const check = symbol?.querySelector('svg.operation-check-icon');
          return {
            classes: [...(button?.classList ?? [])],
            title: button?.title,
            visibleText: visual?.textContent,
            symbol: check ? (check.classList.contains('operation-check-icon--hollow') ? 'hollow check' : 'solid check')
              : symbol?.querySelector('annotation')?.textContent ?? symbol?.textContent?.trim(),
            malformed: Boolean(element.querySelector('.katex-error, .citation-unknown')),
            clipped: !box || !ink || ink.left < box.left - 2 || ink.right > box.right + 2 ||
              ink.top < box.top - 2 || ink.bottom > box.bottom + 2
          };
        });
        return { rows, columns, cells, pageWidth: document.documentElement.scrollWidth };
      }, kind);
      assert.equal(pageWidth, viewport.width, view + ' must scroll inside its own region');
      assert.deepEqual(new Set(rows), new Set(languages.keys()));
      assert.deepEqual(new Set(columns), new Set(kind ? operationKeys[kind].keys() : languages.keys()));
      assert.equal(cells.length, rows.length * columns.length);
      for (const [index, cell] of cells.entries()) {
        const row = rows[Math.floor(index / columns.length)];
        const column = columns[index % columns.length];
        const location = view + ' row ' + row + ', column ' + column;
        assert.ok(!cell.malformed && !cell.clipped, location);
        assert.doesNotMatch(cell.visibleText ?? '', /\$|\\(?:leq|nleq|textbf)/, location);
        assert.doesNotMatch(cell.title ?? '', /\$|\\[a-z]+/i, location);
        if (!kind && row === column) {
          assert.equal(cell.symbol, '=', location);
        } else if (!kind) {
          const { indexByLanguage, matrix } = database.adjacencyMatrix;
          const claim = matrix[indexByLanguage[languages.get(column).id]][indexByLanguage[languages.get(row).id]];
          const status = claim?.status ?? 'unknown-both';
          assert.ok(cell.classes.includes('complexity-' + status), location);
          assert.ok(cell.title.startsWith(column + ' → ' + row + ':'), location);
          assert.equal(cell.symbol.includes('\\ast'), Boolean(claim?.assumption), location);
          assert.equal(cell.symbol.replace(/\^\\ast/g, ''), relationSymbols.get(status), location);
        } else {
          const claim = languages.get(row).properties[kind]?.[operationKeys[kind].get(column)];
          const status = !claim || claim.complexity === 'unknown-to-us' ? 'unknown'
            : (claim.assumption ? 'conditional-' : '') + (claim.complexity === 'poly' ? 'tractable' : 'intractable');
          assert.ok(cell.classes.includes('operation-tractability-' + status), location);
          assert.equal(cell.symbol, operationSymbols[status], location);
        }
      }
      console.log('Checked ' + cells.length + ' ' + view.toLowerCase() + ' cells at ' + viewport.width + 'px');
    }
    assert.deepEqual(browserErrors, [], 'All-languages matrix diagnostics at ' + viewport.width + 'px');
  } finally {
    await context.close();
  }
}
