import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const address = process.argv[2] || 'http://127.0.0.1:4195/world.html';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox'] });
try {
  const selected = process.env.TGG_LEASE_INPUT;
  for (const input of selected ? [selected] : ['keyboard', 'touch']) {
    const touch = input === 'touch';
    const page = await browser.newPage({ viewport: touch ? { width: 390, height: 844 } : { width: 1280, height: 800 }, hasTouch: touch, isMobile: touch });
    page.setDefaultTimeout(45000);
    try {
      const b = name => page.getByRole('button', { name }).first();
      const hit = target => touch ? target.tap() : target.click();
      const choose = name => hit(b(name));
      const prompt = () => page.waitForFunction(() => /speak to the leasing office/i.test(document.querySelector('.w-prompt-label')?.textContent));
      async function meet() {
        await prompt();
        if (touch) await page.locator('.w-touch-btn.interact').tap();
        else await page.keyboard.press('KeyE');
      }
      const quote = page.locator('.w-dialogue-line').filter({ hasText: 'Unit 2B' });
      const leaseState = () => page.evaluate(() => {
        const { save } = window.__TGG_WORLD__;
        const apartment = save.world.life?.apartment;
        return { cash: save.profile.cash, lease: apartment?.lease ?? null, keys: apartment?.keys === true, stage: save.world.entry.stage };
      });
      await page.goto(address, { waitUntil: 'domcontentloaded' });
      await choose(/^start a new life/i);
      await page.getByLabel('Character name').first().fill('Lease Quote QA');
      await choose(/^continue$/i);
      await hit(page.locator('.w-card-choice').first());
      await choose(/^continue$/i);
      await choose(/^continue$/i);
      await hit(page.locator('.w-card-choice').filter({ hasText: 'Music Producer' }));
      await choose(/^continue$/i);
      await choose(/^start career$/i);
      await hit(page.locator('.w-menu-entry:not(.is-disabled)').first());
      await page.waitForFunction(() => !!window.__TGG_WORLD__?.session);
      await page.evaluate(() => {
        const session = window.__TGG_WORLD__.session;
        session.enterScene('scene-apartments', { spawn: { x: 5.2, z: -9.9, heading: 0 } });
        session.debugSetHour(12);
      });
      const initial = await leaseState();
      assert.equal(initial.keys, false);
      assert.equal(initial.lease, null);
      await meet();
      await quote.waitFor();
      const terms = await quote.textContent();
      for (const value of ['12 months', 'Rent $860 per month', 'Deposit $0', '$0 due at signing', 'Utilities are separate: $27 per month', '30 game days']) {
        assert.ok(terms.includes(value), `missing quote term: ${value}`);
      }
      assert.deepEqual(await leaseState(), initial, 'asking about the lease cannot mutate cash, lease, keys or opening stage');
      if (touch) await choose(/^decline lease$/i);
      else await b(/^decline lease$/i).press('Enter');
      await quote.waitFor({ state: 'hidden' });
      assert.deepEqual(await leaseState(), initial, 'declining must leave the career unchanged');
      await meet();
      if (touch) await choose(/^sign 2b lease/i);
      else await b(/^sign 2b lease/i).press('Enter');
      await page.waitForFunction(() => window.__TGG_WORLD__.save.world.life?.apartment?.keys);
      const signed = await leaseState();
      assert.equal(signed.cash, initial.cash);
      assert.equal(signed.lease.number, '2B');
      assert.equal(signed.lease.termMonths, 12);
      assert.equal(signed.lease.monthly, 860);
      assert.equal(signed.lease.deposit, 0);
      assert.equal(signed.lease.paidTotal, 0);
      assert.equal(signed.lease.nextDueDay - signed.lease.signedDay, 30);
      assert.equal(signed.keys, true);
      await meet();
      await page.locator('.w-life-root').waitFor();
      assert.deepEqual(await leaseState(), signed, 'office revisit must not re-sign or charge');
      console.log(`PASS ${input}: quote/decline unchanged, explicit Sign grants keys once with matching First Key terms.`);
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
