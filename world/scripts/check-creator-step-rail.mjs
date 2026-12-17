import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const [entry,viewport='desktop']=process.argv.slice(2);
assert.ok(entry,'Supply the loopback World entry URL');
const url=new URL(entry);
assert.ok(['127.0.0.1','localhost'].includes(url.hostname),'Run only against an isolated World build');
assert.ok(['desktop','mobile','narrow'].includes(viewport));
const touch=viewport!=='desktop';
const width=viewport==='narrow'?320:touch?390:1440;
const height=touch?844:900;
const browser=await chromium.launch({
  executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,
  args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader',
    ...(process.env.TGG_CHROMIUM_SINGLE_PROCESS==='1'?['--no-zygote','--single-process']:[])],
});
const context=await browser.newContext({
  viewport:{width,height},deviceScaleFactor:1,isMobile:touch,hasTouch:touch,
  reducedMotion:'reduce',serviceWorkers:'block',
});
const page=await context.newPage();
const errors=[];
page.on('pageerror',error=>errors.push(error.message));
const creator=page.locator('.w-create-2027[data-step]');
const rail=creator.getByRole('navigation',{name:'Character creation steps'});
const near=(actual,expected,message)=>assert.ok(Math.abs(actual-expected)<=1,`${message}: ${actual} vs ${expected}`);

try {
  await page.goto(entry,{waitUntil:'domcontentloaded'});
  await page.getByRole('button',{name:'Start a New Life',exact:true}).click();
  await creator.waitFor();
  const steps=['look','background','origin','career','confirm'];
  const measures=[];
  for (const [index,id] of steps.entries()) {
    assert.equal(await creator.getAttribute('data-step'),id);
    const measure=await rail.evaluate(el=>{
      const active=el.querySelector('[aria-current=step]');
      const row=active.getBoundingClientRect();
      const digit=active.querySelector('i').getBoundingClientRect();
      const label=active.querySelector('span').getBoundingClientRect();
      const rows=[...el.querySelectorAll('.w-step')];
      const footer=el.closest('.w-create-2027').querySelector('.w-create-foot').getBoundingClientRect();
      return {
        numbers:rows.map(r=>r.querySelector('i').textContent),
        left:digit.left,gutter:label.left-digit.left,offsetX:digit.left-row.left,offsetY:digit.top-row.top,
        digitWidth:digit.width,numeric:getComputedStyle(active.querySelector('i')).fontVariantNumeric,
        railLeft:el.getBoundingClientRect().left,
        railRight:el.getBoundingClientRect().right,
        railWidth:el.clientWidth,railScroll:el.scrollWidth,overflowX:getComputedStyle(el).overflowX,
        stepFootVisible:footer.bottom<=innerHeight+1&&footer.top>=0,
        rootFits:document.documentElement.scrollWidth<=innerWidth+1,
        rows:rows.map(r=>{
          const row=r.getBoundingClientRect(),badge=r.querySelector('i').getBoundingClientRect();
          return {x:badge.left,y:badge.top,gutter:r.querySelector('span').getBoundingClientRect().left-badge.left,
            insetX:badge.left-row.left,insetY:badge.top-row.top,width:badge.width};
        }),
      };
    });
    assert.equal(measure.numbers.length,5);
    assert.deepEqual(measure.numbers,steps.map((_,j)=>j<index?'✓':String(j+1).padStart(2,'0')));
    assert.equal(measure.numeric,'tabular-nums');
    assert.ok(measure.stepFootVisible,`${id}: fixed footer partly offscreen`);
    assert.ok(measure.rootFits,`${id}: horizontal overflow reached the document`);
    assert.ok(measure.railLeft>=0&&measure.railRight<=width+1,`${id}: rail exceeds the viewport`);
    for (const [rowIndex,row] of measure.rows.entries()) {
      near(row.gutter,measure.rows[0].gutter,`${id} marker ${rowIndex+1} label gutter`);
      near(row.insetX,measure.rows[0].insetX,`${id} marker ${rowIndex+1} horizontal inset`);
      near(row.insetY,measure.rows[0].insetY,`${id} marker ${rowIndex+1} vertical inset`);
      near(row.width,measure.rows[0].width,`${id} marker ${rowIndex+1} reserved width`);
      near(touch?row.y:row.x,touch?measure.rows[0].y:measure.rows[0].x,
        `${id} marker ${rowIndex+1} ${touch?'baseline':'column'}`);
    }
    const look=measures[0];
    if (look) {
      if (!touch) near(measure.left,look.left,`${id} active marker did not stay in the right column`);
      near(measure.digitWidth,look.digitWidth,`${id} reserved width wandered across steps`);
    }
    if (touch&&measure.railScroll>measure.railWidth) {
      assert.equal(measure.overflowX,'auto',`${id}: horizontal steps require an independently scrollable rail`);
      const scrolled=await rail.evaluate(r=>{ r.scrollLeft=r.scrollWidth;return r.scrollLeft; });
      assert.ok(scrolled>0,`${id}: late steps can’t be reached by scrolling`);
      await rail.evaluate(r=>{ r.scrollLeft=0; });
    }
    measures.push(measure);
    if (id==='confirm') break;
    if (id==='look') await creator.getByLabel('Character name').fill('Jordan Rail QA');
    if (id==='background'||id==='career') {
      const card=creator.locator('.w-card-choice').first();
      await card.click();
      assert.equal(await creator.locator('.w-card-choice').first().getAttribute('aria-pressed'),'true');
    }
    await creator.getByRole('button',{name:'Continue',exact:true}).click();
  }
  await creator.locator('.w-create-foot').getByRole('button',{name:'Back',exact:true}).click();
  assert.equal(await creator.getAttribute('data-step'),'career');
  assert.equal(await rail.locator('[aria-current=step] i').textContent(),'04');
  assert.deepEqual(errors,[]);
  console.log('TGG_CREATOR_STEP_RAIL '+JSON.stringify({
    viewport:[width,height],desktopX:touch?null:measures.map(m=>m.left),
    badgeWidths:measures.map(m=>m.digitWidth),mobileRailOverflow:touch?measures.map(m=>m.railScroll-m.railWidth):null,
    fiveSteps:true,back:true,pageOverflow:false,
  }));
} finally {
  await browser.close();
}
