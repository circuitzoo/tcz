import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { setTimeout } from 'node:timers/promises';
import { chromium } from 'playwright';

const port = 4271;
const origin = process.env.TCZ_TEST_URL || 'http://127.0.0.1:' + port;
const server = process.env.TCZ_TEST_URL ? null : spawn(process.execPath,
  ['node_modules/vite/bin/vite.js', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
  { stdio: 'inherit' });
const reportDir = process.env.TCZ_TEST_SCREENSHOTS;
const dispatchUrl = 'https://api.github.com/repos/circuitzoo/tcz/dispatches';
const pinkRelationTitle = /^d-DNNF → uFBDD: No Poly, Quasi Unknown/;
const orangeRelationTitle = /^d-DNNF → uFBDD: No Poly, Quasi Exists/;

async function strengthenPinkRelation(page) {
  await page.getByTitle(pinkRelationTitle).click();
  await page.getByRole('menu', { name: 'Sandbox status for d-DNNF to uFBDD' })
    .getByRole('button', { name: 'No Poly, Quasi Exists', exact: true }).click();
}

async function checkMobileLanguageColumn(page, viewport, view) {
  const region = page.locator('.visual-panel .matrix-scroll:visible');
  const table = region.locator('.matrix-table.measured');
  await table.waitFor();
  await page.evaluate(() => document.fonts.ready);

  const settleLayout = () => page.evaluate(() => new Promise((resolve) => {
    let frames = 4;
    const frame = () => --frames ? requestAnimationFrame(frame) : resolve();
    requestAnimationFrame(frame);
  }));
  const languageWidth = () => table.locator('.row-header').first().evaluate((cell) => cell.getBoundingClientRect().width);
  await settleLayout();
  const initialWidth = await languageWidth();

  // Mobile browser controls change the viewport height as the user scrolls.
  for (const scrollDown of [true, false, true, false]) {
    await page.setViewportSize({ ...viewport, height: viewport.height - (scrollDown ? 68 : 0) });
    await region.evaluate((element, down) => { element.scrollTop = down ? element.scrollHeight : 0; }, scrollDown);
    await settleLayout();
    const { scrollTop, clientWidth } = await region.evaluate((element) => ({
      scrollTop: element.scrollTop, clientWidth: element.clientWidth
    }));
    const width = await languageWidth();
    assert.equal(scrollTop > 0, scrollDown, view + ' matrix should scroll in both directions');
    assert.equal(width, initialWidth, view + ' language column should stay the same width');
    assert.ok(width <= clientWidth / 2, view + ' must leave room for operation columns');
  }
}

let browser;
try {
  for (let attempt = 0; server && attempt < 60; attempt += 1) {
    try { if ((await fetch(origin)).ok) break; } catch { /* Wait for the server. */ }
    if (attempt === 59 || server.exitCode !== null) throw new Error('The local Zoo preview did not start.');
    await setTimeout(500);
  }

  if (reportDir) await mkdir(reportDir, { recursive: true });
  browser = await chromium.launch({ executablePath: process.env.TCZ_CHROME_PATH });
  for (const viewport of [{ width: 1440, height: 900 }, { width: 820, height: 1180 }, { width: 390, height: 844 }]) {
    const context = await browser.newContext({ viewport, acceptDownloads: true });
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    if (viewport.width === 1440) {
      await page.addInitScript(() => {
        const postMessage = Worker.prototype.postMessage;
        Worker.prototype.postMessage = function (data, ...options) {
          if (data?.edits && sessionStorage.getItem('test-fail-sandbox-worker') === '1') {
            sessionStorage.removeItem('test-fail-sandbox-worker');
            throw new Error('Simulated sandbox worker failure');
          }
          return postMessage.call(this, data, ...options);
        };
      });
    }
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error' && message.location().url !== dispatchUrl) errors.push(message.text());
    });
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
      if (viewport.width === 390 && view !== 'Succinctness') await checkMobileLanguageColumn(page, viewport, view);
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
      const entailmentUrl = origin + '/#op/lang_91f812d0/SE';
      const proof = page.locator('.operation-cell-details');
      await page.goto(entailmentUrl);
      await proof.getByText('Inferred by the propagator', { exact: true }).waitFor();
      await proof.getByText('Proof premises', { exact: true }).click();
      await screenshot('entailment-proof');
      await proof.getByRole('link', { name: /Bounded Conjunction in d-SDNNF/ }).click();
      await proof.getByRole('heading', { name: 'Transformation Tractability' }).waitFor();
      await proof.getByText('Explicitly recorded', { exact: true }).waitFor();

      await page.goto(entailmentUrl);
      await proof.getByText('Proof premises', { exact: true }).click();
      await proof.getByRole('link', { name: /Model Counting in d-SDNNF/ }).click();
      await proof.getByText('(Model Counting)', { exact: true }).waitFor();
      await proof.getByText('Proof premises', { exact: true }).click();
      await proof.locator('[data-proof-premises] a[href="/#edge/lang_91f812d0/lang_ea9b5299"]').click();
      await page.locator('.edge-details').getByText('Polynomial-time translation · established', { exact: true }).first().click();

      // A ruled-out compiler can coexist with an open size relationship.
      await page.goto(origin + '/#edge/lang_6ae90adc/lang_6c130090');
      await page.locator('.edge-details').getByText(/Polynomial-time translation · ruled out under an assumption/).first().click();

      await page.getByRole('button', { name: 'Succinctness', exact: true }).click();
      const sandbox = page.getByRole('button', { name: /^Sandbox/ });
      await sandbox.click();
      const pink = page.getByTitle(pinkRelationTitle);
      const yellow = page.getByTitle(/^cSDD\$_T\$ → nFBDD: Poly Unknown, Quasi Exists/);
      const orangeFromPink = page.getByTitle(orangeRelationTitle);
      const orangeFromYellow = page.getByTitle(/^cSDD\$_T\$ → nFBDD: No Poly, Quasi Exists/);
      await page.evaluate(() => sessionStorage.setItem('test-fail-sandbox-worker', '1'));
      await strengthenPinkRelation(page);
      await page.getByRole('alert').getByText(/Toggle sandbox mode to retry/).waitFor();
      await pink.waitFor();
      await sandbox.click();
      await sandbox.click();
      await orangeFromPink.waitFor();
      const edgeDetails = page.locator('.edge-details');
      await page.evaluate(() => { location.hash = 'edge/lang_82fa749e/lang_1df07cc3'; });
      const statusTrigger = edgeDetails.locator('.status-trigger');
      await statusTrigger.and(page.locator('.complexity-unknown-poly-quasi')).click();
      await edgeDetails.locator('.status-option.complexity-no-poly-quasi').click();
      await orangeFromYellow.waitFor();
      await screenshot('sandbox-orange');

      await page.reload({ waitUntil: 'domcontentloaded' });
      await orangeFromPink.waitFor();
      await orangeFromYellow.waitFor();
      await page.evaluate(() => { location.hash = 'edge/lang_82fa749e/lang_1df07cc3'; });
      await edgeDetails.getByRole('button', { name: 'Reset', exact: true }).click();
      await yellow.waitFor();
      await orangeFromPink.waitFor();
      await page.locator('.sandbox-reset').click();
      await pink.waitFor();
      await yellow.waitFor();

      await page.getByRole('button', { name: 'Queries', exact: true }).click();
      await page.getByRole('button', { name: 'Edit NNF CO', exact: true }).click();
      await proof.locator('.rendered-field').click();
      const source = proof.locator('.cm-content');
      await source.fill('Draft citation test. ');
      await proof.getByTitle('Insert reference', { exact: true }).click();
      await proof.getByPlaceholder('key', { exact: true }).click();
      await proof.getByRole('button', { name: 'Add new reference', exact: true }).click();
      const newReference = page.getByRole('dialog', { name: 'New Reference' });
      await newReference.getByPlaceholder('@article{...}').fill(
        '@misc{Sandbox_Citation_QA, title={Sandbox citation regression}, year={2027}}'
      );
      await newReference.getByRole('button', { name: 'Add Reference', exact: true }).click();
      await proof.getByRole('button', { name: 'Insert citation', exact: true }).click();
      await proof.getByRole('button', { name: 'Preview', exact: true }).click();
      const preview = proof.locator('.rendered-field').filter({ hasText: /Draft citation test\.\s*\[\d+\]/ });
      await preview.waitFor();
      const citation = preview.locator('[data-citation-key="Sandbox_Citation_QA"]');
      const citationNumber = (await citation.textContent()).trim();
      assert.match(citationNumber, /^\d+$/);
      await proof.getByTitle('Reference ' + citationNumber, { exact: true }).waitFor();
      await proof.getByRole('link', { name: 'Sandbox citation regression', exact: true }).waitFor();
      await page.locator('.sandbox-reset').click();
      await page.getByRole('button', { name: 'Succinctness', exact: true }).click();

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
      await page.evaluate(() => { location.hash = 'edge/lang_fc984e2f/lang_6c130090'; });
      await edgeDetails.locator('.status-trigger').click();
      await edgeDetails.locator('.status-option.complexity-poly').click();
      const compiler = edgeDetails.getByLabel('Assert a polynomial-time translator');
      await compiler.waitFor();
      assert.equal(await compiler.isChecked(), false);
      await edgeDetails.getByText('Polynomial-time translation · open', { exact: true }).first().waitFor();
      await compiler.check();
      await edgeDetails.getByText('Polynomial-time translation · established', { exact: true }).first().waitFor();
      await edgeDetails.getByRole('button', { name: 'Reset', exact: true }).click();
      await compiler.waitFor({ state: 'hidden' });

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
      await entailment.click();
      await page.getByRole('menu', { name: 'Sandbox status for QAExample CE' })
        .getByRole('button', { name: 'Not polynomial time', exact: true }).click();
      await page.locator('.sandbox-error[role="alert"]').getByText(/QAExample/).waitFor();
      await entailment.and(page.getByTitle(/Polynomial time.*Inferred by the propagator/)).waitFor();
      await proof.getByText('Proof premises', { exact: true }).waitFor();
      await proof.getByText('Proof premises', { exact: true }).click();
      await proof.getByRole('link', { name: 'Consistency in QAExample' }).waitFor();
      await screenshot('sandbox-proof');
      const review = page.getByRole('button', { name: 'Review', exact: true });
      await review.click();
      const proposal = page.getByRole('dialog', { name: 'Review Contribution' });
      await proposal.waitFor();
      const requests = [];
      await page.route(dispatchUrl, async (route) => {
        const request = route.request();
        const headers = {
          'access-control-allow-origin': '*',
          'access-control-allow-methods': 'POST',
          'access-control-allow-headers': 'authorization, content-type, x-github-api-version'
        };
        if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
        assert.equal(request.method(), 'POST');
        assert.ok(/^Bearer \S+$/.test(request.headers().authorization ?? ''), 'Dispatch is authenticated');
        requests.push(request.postDataJSON());
        await route.fulfill({ status: requests.length === 1 ? 403 : 204, headers });
      });
      const submit = proposal.getByRole('button', { name: 'Contribute', exact: true });
      await submit.click();
      await proposal.getByRole('alert').getByText(/Enter your name/).waitFor();
      assert.equal(requests.length, 0);
      await proposal.getByLabel('Name', { exact: true }).fill('Browser QA');
      await proposal.getByLabel('GitHub handle (optional)', { exact: true }).fill('@browser-qa');
      await proposal.getByLabel('Summary and sources').fill('A local regression test.');
      await proposal.getByText('Show 3 draft changes', { exact: true }).click();
      await proposal.getByRole('button', { name: /^Remove draft change:/ }).last().click();
      await submit.click();
      await proposal.getByRole('alert').getByText(/GitHub rejected the submission \(403\)/).waitFor();
      assert.equal(await proposal.getByLabel('Summary and sources').inputValue(), 'A local regression test.');
      await submit.click();
      await proposal.getByRole('status').getByText(/will open a pull request after validation/).waitFor();
      assert.equal(requests.length, 2);
      assert.deepEqual(requests[0], requests[1]);
      const { event_type, client_payload } = requests[1];
      assert.equal(event_type, 'data-contribution');
      assert.deepEqual(client_payload.contributor, { name: 'Browser QA', github: 'browser-qa', note: 'A local regression test.' });
      assert.equal(client_payload.sandbox.edits.length, 2);
      assert.ok(client_payload.sandbox.edits.some((edit) => edit.name === 'QAExample'));
      assert.deepEqual(client_payload.sandbox.edits.filter((edit) => edit.operationCode).map((edit) => edit.operationCode), ['CO']);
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

    if (viewport.width === 390) {
      await page.getByRole('button', { name: 'Succinctness', exact: true }).click();
      const sandbox = page.getByRole('button', { name: /^Sandbox/ });
      await sandbox.click();
      await strengthenPinkRelation(page);
      await page.getByTitle(orangeRelationTitle).waitFor();
      await screenshot('sandbox-orange');
      await page.locator('.sandbox-reset').click();
      await page.getByTitle(pinkRelationTitle).waitFor();
      await sandbox.click();
    }

    await page.getByRole('link', { name: 'About', exact: true }).click();
    await page.getByRole('heading', { name: 'Welcome to the Tractable Circuit Zoo' }).waitFor();
    for (const name of ['Zoo Features', 'Central Concepts', 'Some Technical Notes']) {
      await page.getByRole('heading', { name, exact: true }).waitFor();
    }
    await page.locator('.reference-list').getByText(/A Tractable Circuit Zoo/).waitFor();
    assert.equal(await page.getByRole('link', { name: /Back to Zoo/i }).getAttribute('href'), '/');
    await screenshot('about');
    await page.getByRole('link', { name: /full bibliography/i }).click();
    const search = page.getByPlaceholder('Search by title, author, or key…');
    await search.fill('kahdian2027tractable');
    const zooPaper = page.locator('li.ref').filter({ hasText: 'A Tractable Circuit Zoo' });
    await zooPaper.getByTitle('Copy BibTeX').click();
    await zooPaper.getByRole('button', { name: '✓' }).waitFor();
    assert.match(await page.evaluate(() => navigator.clipboard.readText()), /@inproceedings\{kahdian2027tractable,/);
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
    await context.close();
    console.log('Browser release checks passed at ' + viewport.width + ' × ' + viewport.height);
  }
} finally {
  await browser?.close();
  server?.kill();
}
