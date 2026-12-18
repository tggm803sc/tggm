/**
 * Diagnostic only: walk the phone career flow step by step and print what the
 * DOM actually looks like (rects, hit tests, scrollers, duplicates) instead of
 * guessing from selector timeouts. Screenshots go to /tmp.
 */
import { chromium } from 'playwright';

const browser = await chromium.launch({
  executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--no-sandbox'],
});
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
});
const page = await ctx.newPage();
page.setDefaultTimeout(8000);

const dump = async (label) => {
  const info = await page.evaluate(() => {
    const buttons = [...document.querySelectorAll('button')].map((b) => {
      const r = b.getBoundingClientRect();
      const cx = Math.round(r.x + r.width / 2);
      const cy = Math.round(r.y + r.height / 2);
      const top = document.elementFromPoint(Math.max(1, Math.min(cx, innerWidth - 1)), Math.max(1, Math.min(cy, innerHeight - 1)));
      const cs = getComputedStyle(b);
      return {
        text: (b.textContent || '').trim().slice(0, 26),
        rect: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)],
        inViewport: r.top < innerHeight && r.bottom > 0,
        display: cs.display,
        visibility: cs.visibility,
        pointer: cs.pointerEvents,
        coveredBy: top && top !== b && !b.contains(top) ? `${top.tagName}.${top.className}`.slice(0, 40) : null,
      };
    });
    const btn = buttons.filter((b) => b.text).slice(0, 12);
    return { scrollY: Math.round(scrollY), docH: document.documentElement.scrollHeight, buttons: btn };
  });
  console.log(`\n=== ${label} ===`);
  console.log(JSON.stringify(info, null, 1));
};

try {
  await page.goto('http://127.0.0.1:5173/world.html?v=probe3', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(3000);
  await dump('menu');

  const click = async (sel, text) => {
    const t = page.locator(sel, { hasText: text }).first();
    await t.scrollIntoViewIfNeeded().catch(() => {});
    await t.click({ force: true });
    await page.waitForTimeout(900);
  };

  await click('button:visible', /^Start (a new life|your life)/i);
  await dump('creator step 1');
  await page.getByLabel('Character name').first().fill('Mobile QA');
  await click('button:visible', /^Continue$/);
  await dump('creator step 2');
  await click('.w-card-choice:visible', /./);
  await click('button:visible', /^Continue$/);
  await dump('creator step 3');
  await click('button:visible', /^Continue$/);
  await dump('career?');
  await page.screenshot({ path: '/tmp/probe-mobile-career.png' });
  await click('.w-card-choice:visible', /Music Producer/);
  await dump('career chosen');
  const cta = await page.evaluate(() => [...document.querySelectorAll('.w-create-foot button')].map(b => ({t:(b.textContent||'').trim(), disabled:b.disabled, rect:[Math.round(b.getBoundingClientRect().x),Math.round(b.getBoundingClientRect().y),Math.round(b.getBoundingClientRect().width),Math.round(b.getBoundingClientRect().height)]})));
  console.log('FOOT CTAs', JSON.stringify(cta));
  await page.locator('.w-create-foot button.primary').click({ force: true });
  await page.waitForTimeout(2500);
  await dump('after start career');
  console.log('CAREER_STARTED', await page.evaluate(() => !!document.querySelector('.w-menu-entry')));
  await page.screenshot({ path: '/tmp/probe-mobile-career2.png' });
} catch (error) {
  console.log('PROBE STOPPED:', String(error?.message || error).split('\n')[0]);
  await page.screenshot({ path: '/tmp/probe-mobile-stop.png' }).catch(() => {});
} finally {
  await browser.close();
}
