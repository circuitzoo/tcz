import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { setTimeout } from 'node:timers/promises';
import { chromium } from 'playwright';
import { checkAllMatrixCells } from './browser-matrix-check.mjs';

const port = 4271;
const origin = process.env.TCZ_TEST_URL || 'http://127.0.0.1:' + port;
const server = process.env.TCZ_TEST_URL ? null : spawn(process.execPath,
  ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
  { stdio: 'inherit' });
const reportDir = process.env.TCZ_TEST_SCREENSHOTS;
let browser;
try {
  for (let attempt = 0; server && attempt < 60; attempt += 1) {
    try { if ((await fetch(origin)).ok) break; } catch { /* Wait for the server. */ }
    if (attempt === 59 || server.exitCode !== null) throw new Error('The local Zoo preview did not start.');
    await setTimeout(500);
  }

  if (reportDir) await mkdir(reportDir, { recursive: true });
  browser = await chromium.launch({ executablePath: process.env.TCZ_CHROME_PATH });
  const viewports = [
    { width: 1440, height: 900 }, { width: 820, height: 1180 },
    { width: 390, height: 844 }, { width: 320, height: 720 }
  ];
  for (const viewport of viewports) {
    const context = await browser.newContext({ viewport, acceptDownloads: true });
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
    page.on('requestfailed', (request) => {
      if (request.url().startsWith(origin) && request.failure()?.errorText !== 'net::ERR_ABORTED') {
        errors.push(request.url() + ' ' + request.failure()?.errorText);
      }
    });
    page.on('response', (response) => {
      if (response.url().startsWith(origin) && response.status() >= 400) errors.push(response.status() + ' ' + response.url());
    });
    const screenshot = async (view) => {
      if (reportDir) await page.screenshot({ path: reportDir + '/' + viewport.width + '-' + view + '.png' });
    };

    await page.goto(origin, { waitUntil: 'domcontentloaded' });
    const graph = page.locator('.visual-panel canvas').first();
    await graph.waitFor();
    await screenshot('graph');
    const graphRect = await graph.boundingBox();
    assert.ok(graphRect);
    await page.mouse.move(graphRect.x + graphRect.width / 2, graphRect.y + graphRect.height / 2);
    await page.mouse.wheel(0, -130);
    await page.mouse.wheel(0, 130);

    for (const view of ['Succinctness', 'Queries', 'Transforms']) {
      await page.getByRole('button', { name: view, exact: true }).click();
      const cell = page.locator('.visual-panel button.matrix-cell--button:visible').first();
      await cell.waitFor();
      await cell.focus();
      await cell.press('Enter');
      if (view === 'Transforms') {
        await page.locator('.legend-section .operation-symbol.operation-tractability-unknown').waitFor();
      }
      if (view === 'Queries') {
        const proof = await page.locator('.operation-description-text').first().innerText();
        assert.match(proof, /supported CO in polynomial time/);
        assert.doesNotMatch(proof, /\\CO\b/);
      }
      await screenshot(view.toLowerCase());
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), viewport.width);
      if (viewport.width === 1440) {
        const [download] = await Promise.all([
          page.waitForEvent('download'),
          page.getByRole('button', { name: /^Export .* as LaTeX$/ }).click()
        ]);
        assert.match(download.suggestedFilename(), /\.tex$/);
      }
    }

    const filters = page.getByRole('button', { name: /^Filters/ });
    await filters.click();
    const drawer = page.getByRole('dialog', { name: 'Filters' });
    await drawer.waitFor();
    await screenshot('filters');
    await page.keyboard.press('Escape');
    await drawer.waitFor({ state: 'hidden' });
    assert.equal(await filters.evaluate((element) => document.activeElement === element), true);

    if (viewport.width === 1440) {
      await page.getByTitle(/^CNF - Forgetting:.*Recorded batch claim/).click();
      await page.getByText('Instantiated from a recorded batch claim', { exact: true }).waitFor();

      await page.getByRole('button', { name: 'Queries', exact: true }).click();
      await page.evaluate(() => { location.hash = 'op/lang_89649e36/AND_C'; });
      const operation = page.getByTitle('View operation details', { exact: true });
      await operation.waitFor();
      assert.equal(await operation.textContent(), '∧C');
      await page.locator('.visual-panel .matrix-cell.is-selected').and(page.getByTitle(/^CNF - Conjunction:/)).waitFor();
      await operation.click();
      await page.getByTitle('View operation details', { exact: true }).waitFor({ state: 'detached' });

      await page.getByRole('button', { name: 'Succinctness', exact: true }).click();
      await page.evaluate(() => { location.hash = 'edge/lang_4c204bf3/lang_6c130090'; });
      await page.locator('.edge-status-heading').filter({
        hasText: /Polynomial size ruled out assuming the polynomial hierarchy does not collapse\. Quasipolynomial size unknown\./
      }).waitFor();
      assert.match(await page.locator('.succinctness-notation annotation').first().textContent(), /\\nleq_p\^\\ast/);

      const sandbox = page.getByRole('button', { name: /^Sandbox/ });
      await sandbox.click();
      await page.evaluate(() => { location.hash = 'edge/lang_9c84a267/lang_82fa749e'; });
      const statusTrigger = page.locator('.status-trigger').first();
      await statusTrigger.click();
      await page.locator('.status-dropdown .complexity-poly').click();
      const translator = page.getByLabel('Assert a polynomial-time translator');
      await translator.waitFor();
      assert.equal(await translator.isChecked(), false);
      await page.locator('.edge-title-actions').getByRole('button', { name: 'Reset', exact: true }).click();
      await page.getByTitle('Add language', { exact: true }).click();
      const newLanguage = page.getByRole('dialog', { name: 'New Language' });
      const add = newLanguage.getByRole('button', { name: 'Add Language', exact: true });
      await add.click();
      await newLanguage.getByRole('alert').waitFor();
      await newLanguage.getByLabel('Display Name').fill('QAExample');
      await newLanguage.getByLabel('Full Name').fill('QA Example');
      await newLanguage.getByLabel('Definition', { exact: true }).fill('A local browser regression language.');
      await add.click();
      await newLanguage.waitFor({ state: 'hidden' });
      await page.getByRole('button', { name: 'Remove draft language QAExample', exact: true }).first().waitFor();
      await page.getByRole('button', { name: 'Queries', exact: true }).click();
      await page.getByRole('button', { name: 'Edit QAExample CO', exact: true }).click();
      const statusMenu = page.getByRole('menu', { name: 'Sandbox status for QAExample CO' });
      await statusMenu.getByRole('button', { name: 'Polynomial time', exact: true }).click();
      await page.getByRole('button', { name: 'Transforms', exact: true }).click();
      await page.getByRole('button', { name: 'Edit QAExample CD', exact: true }).click();
      await page.getByRole('menu', { name: 'Sandbox status for QAExample CD' })
        .getByRole('button', { name: 'Polynomial time', exact: true }).click();
      await page.getByRole('button', { name: 'Queries', exact: true }).click();
      const entailment = page.getByRole('button', { name: 'Edit QAExample CE', exact: true });
      await entailment.and(page.getByTitle(/Polynomial time.*Inferred by the propagator/)).waitFor();
      const review = page.getByRole('button', { name: 'Review', exact: true });
      await review.click();
      const proposal = page.getByRole('dialog', { name: 'Review Contribution' });
      await proposal.waitFor();
      await proposal.getByRole('button', { name: 'Copy contribution' }).click();
      await proposal.getByRole('button', { name: 'Copied' }).waitFor();
      const body = await proposal.getByLabel('Contribution text').inputValue();
      assert.match(body, /QAExample/);
      assert.match(body, /"operationCode": "CO"/);
      assert.match(body, /"operationCode": "CD"/);
      assert.match(await proposal.getByRole('link', { name: 'Open GitHub issue' }).getAttribute('href'), /^https:\/\/github\.com\/circuitzoo\/tcz\/issues\/new/);
      await proposal.getByText('Show 3 draft changes', { exact: true }).click();
      await proposal.getByRole('button', { name: /^Remove draft change:/ }).last().click();
      assert.doesNotMatch(await proposal.getByLabel('Contribution text').inputValue(), /"operationCode": "CD"/);
      await proposal.getByRole('button', { name: 'Copy contribution', exact: true }).waitFor();
      await screenshot('contribution');
      await proposal.getByRole('button', { name: 'Close', exact: true }).click();
      await entailment.and(page.getByTitle(/Unknown/)).waitFor();
      await sandbox.click();
      await page.reload({ waitUntil: 'domcontentloaded' });
      await page.getByRole('button', { name: /^Sandbox 2$/ }).waitFor();
      assert.equal(await sandbox.getAttribute('aria-pressed'), 'false');
      assert.equal(await page.getByRole('button', { name: 'Edit QAExample CO', exact: true }).count(), 0);
      await sandbox.click();
      await page.getByRole('button', { name: 'Edit QAExample CO', exact: true }).waitFor();
      await page.getByRole('button', { name: 'Reset', exact: true }).click();
      await page.getByRole('button', { name: 'Edit QAExample CO', exact: true }).waitFor({ state: 'detached' });
      await sandbox.click();
    }

    await page.getByRole('link', { name: /About/ }).click();
    await page.getByRole('heading', { name: 'Cite the Zoo' }).waitFor();
    await page.getByRole('button', { name: 'Copy BibTeX' }).click();
    await page.getByText('BibTeX copied.', { exact: true }).waitFor();
    assert.match(await page.evaluate(() => navigator.clipboard.readText()), /@inproceedings\{kahdian2027tractable,/);
    await screenshot('about');
    await page.getByRole('link', { name: /full bibliography/i }).click();
    const search = page.getByPlaceholder('Search by title, author, or key…');
    await search.fill('nothing-matches-audit-8857');
    await page.getByText(/No references match/).waitFor();
    await search.fill('Amarilli');
    await page.getByRole('button', { name: 'Year', exact: true }).click();
    const reference = page.locator('li.ref').first();
    await reference.waitFor();
    assert.match(await reference.locator('a.ref-link').getAttribute('href'), /^https:/);
    await reference.getByTitle('Copy BibTeX').click();
    await reference.getByRole('button', { name: '✓' }).waitFor();
    await screenshot('bibliography');
    assert.deepEqual(errors, [], 'Browser diagnostics at ' + viewport.width + 'px');
    await checkAllMatrixCells(page, origin);
    await context.close();
    console.log('Browser release checks passed at ' + viewport.width + ' × ' + viewport.height);
  }
} finally {
  await browser?.close();
  server?.kill();
}
