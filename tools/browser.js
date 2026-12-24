// Playwright for the browser tests: installed here by npm, or already on the machine.
for (const place of ['playwright', '/opt/node22/lib/node_modules/playwright', '/opt/node-tools/node_modules/playwright']) {
  try { module.exports = require(place); return; } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
}
throw new Error('The browser tests need Playwright. Run: npm install && npx playwright install chromium');
