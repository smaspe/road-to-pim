// node button-centre.js <page.html>: lists the buttons, foldable headings, key labels and the clock whose text is more than 0.7 px off centre, up or down, judged by its capitals.
// Buttons with a picture above the text are left out.
const { chromium } = require('../../tools/browser.js'), path = require('path');
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1280, height: 760 } });
  await p.addInitScript(() => { localStorage['rocket-career:mode'] ??= '"sandbox"'; sessionStorage['rocket-career:here'] = 1; });
  await p.goto('file://' + path.resolve(process.argv[2])); await p.waitForTimeout(1200);
  if (await p.locator('#openlist').count()) await p.click('#openlist');
  else if (process.argv[3] === 'pause') { await p.keyboard.press('Space'); await p.waitForTimeout(800); await p.keyboard.press('p'); await p.waitForTimeout(500); }
  const off = await p.evaluate(() => {
    const pen = document.createElement('canvas').getContext('2d'), out = [];
    for (const e of document.querySelectorAll('button,summary,kbd,#time')) {
      const home = e.matches('summary') ? e.parentElement : e; if (home.open) home.open = false; const box = home.getBoundingClientRect(); if (!box.width || !e.checkVisibility() || e.querySelector('img,svg')) continue;
      let top = Infinity, low = -Infinity; const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) {
        const n = walk.currentNode; if (!n.data.trim()) continue;
        const css = getComputedStyle(n.parentElement), g = document.createRange(); g.selectNodeContents(n);
        pen.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`; const m = pen.measureText('H');
        for (const k of g.getClientRects()) if (k.width) { const line = k.top + (k.height + m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2; top = Math.min(top, line - m.actualBoundingBoxAscent); low = Math.max(low, line); }
      }
      const d = (top + low - box.top - box.bottom) / 2; if (Math.abs(d) > 0.7) out.push(`${d.toFixed(1).padStart(5)} px  ${e.innerText.replace(/\s+/g, ' ').slice(0, 40)}`);
    }
    return out;
  });
  console.log(off.length ? off.join('\n') : 'Every button is centred.'); await b.close();
})();
