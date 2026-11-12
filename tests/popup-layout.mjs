// Exercise the real popup HTML/CSS with mocked Chrome APIs; no user profile or network.
import { chromium } from '@playwright/test';
import { readFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 460, height: 600 } });
  const files = new Set(['popup.html', 'popup.css', 'popup.js', 'extract.js', 'core.mjs', 'local-records.mjs']);
  await page.route('https://popup.test/**', async route => {
    const name = new URL(route.request().url()).pathname.slice(1);
    if (!files.has(name)) return route.abort();
    await route.fulfill({
      body: readFileSync(new URL('../extension/' + name, import.meta.url)),
      contentType: name.endsWith('.html') ? 'text/html; charset=utf-8' : name.endsWith('.css') ? 'text/css' : 'text/javascript',
    });
  });
  await page.addInitScript(() => {
    window.chrome = {
      runtime: { getManifest: () => ({ version: 'layout-check' }) },
      storage: {
        local: { get: async () => ({
          syncConnection: { userId: 'test', email: 'very-long-account-name-for-layout-check@example.test', origin: 'https://bootda.my' },
          syncOutbox: [],
        }), set: async () => {} },
        session: { get: async () => ({}) },
      },
    };
  });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('https://popup.test/popup.html');
  await page.waitForFunction(() => document.getElementById('syncStatus').textContent.includes('example.test'));
  async function checkLayout() {
    const metrics = await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      viewport: innerWidth,
      clipped: [...document.querySelectorAll('button, summary, p, li')].filter(node => {
        if (!node.checkVisibility()) return false;
        const rect = node.getBoundingClientRect();
        return rect.left < 0 || rect.right > innerWidth || node.scrollWidth > node.clientWidth + 1;
      }).map(node => node.id || node.tagName),
    }));
    assert.equal(metrics.width, metrics.viewport, 'popup must not scroll horizontally');
    assert.deepEqual(metrics.clipped, [], 'visible text and controls must fit the popup');
  }
  await checkLayout();
  mkdirSync(new URL('../test-results/', import.meta.url), { recursive: true });
  await page.screenshot({ path: fileURLToPath(new URL('../test-results/popup-guide.png', import.meta.url)), fullPage: true });
  await page.evaluate(() => {
    chrome.storage.session.get = async () => ({
      navigationJob: { status: 'running', platform: 'wanted', batchId: 'preview', batchIndex: 0, records: Array(12).fill({}), visited: ['1'], plannedTotal: 100, detailProgress: { index: 3 } },
      platformBatch: { id: 'preview', status: 'running', index: 0, platforms: ['wanted', 'saramin', 'jobkorea'], stages: [] },
    });
  });
  await page.waitForFunction(() => document.getElementById('collectionCount').textContent === '15 / 100건');
  await checkLayout();
  await page.screenshot({ path: fileURLToPath(new URL('../test-results/popup-progress.png', import.meta.url)) });
  await page.evaluate(() => { chrome.storage.session.get = async () => ({}); });
  await page.waitForFunction(() => !document.getElementById('clear').disabled);
  await page.locator('#usageGuide > summary').click();
  await page.locator('#manageConnection').click();
  await page.locator('.storage-tools > summary').click();
  await checkLayout();
  await page.locator('#clear').click();
  await page.locator('#clearDialog').waitFor({ state: 'visible' });
  await checkLayout();
  assert.deepEqual(errors, []);
  // Extension popups measure intrinsic content before growing their viewport.
  await page.setViewportSize({ width: 100, height: 600 });
  assert.equal(await page.evaluate(() => document.documentElement.getBoundingClientRect().width), 460);
  console.log('Popup layout passed: fixed intrinsic width, guide, controls, long account text and dialog.');
} finally {
  await browser.close();
}
