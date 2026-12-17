import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright';

const [entry, evidence, viewport]=process.argv.slice(2);
assert.ok(entry,'Supply an isolated World entry URL');
const url=new URL(entry);
assert.ok(['127.0.0.1','localhost'].includes(url.hostname),'Run only against loopback');
const modes=[
  {id:'desktop',width:1280,height:800,touch:false},
  {id:'portrait',width:390,height:844,touch:true},
  {id:'narrow',width:320,height:700,touch:true},
].filter(mode=>!viewport||mode.id===viewport);
assert.ok(modes.length,'Viewport must be desktop, portrait or narrow');
if(evidence) await mkdir(evidence,{recursive:true});

async function verify({id,width,height,touch}) {
  const browser=await chromium.launch({
    executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,
    args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader',
      ...(process.env.TGG_CHROMIUM_SINGLE_PROCESS==='1'?['--no-zygote','--single-process']:[])],
  });
  try {
    const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,
      hasTouch:touch,isMobile:touch,reducedMotion:'reduce',serviceWorkers:'block'});
    const page=await context.newPage();
    const errors=[];
    page.on('pageerror',error=>errors.push(error.message));
    const press=locator=>touch?locator.tap():locator.click();
    const creator=page.locator('.w-create-2027[data-step]');
    const footer=creator.locator('.w-create-foot');
    const next=()=>press(footer.getByRole('button',{name:'Continue',exact:true}));
    const step=async name=>assert.equal(await creator.getAttribute('data-step'),name);
    const gold='rgb(212, 175, 55)';
    page.setDefaultTimeout(40000);

    async function checkNotice() {
      const note=footer.getByText('You can change graphics and motion settings in the phone.',{exact:true});
      assert.equal(await note.isVisible(),true,'settings notice visible at normal zoom');
      const item=await note.evaluate(node=>{
        const s=getComputedStyle(node);
        const r=node.getBoundingClientRect();
        const footer=node.parentElement.getBoundingClientRect();
        const body=node.closest('.w-create-2027').querySelector('.w-create-body').getBoundingClientRect();
        return {font:parseFloat(s.fontSize),border:[s.borderTopWidth,s.borderTopStyle,s.borderTopColor],
          left:r.left,top:r.top,right:r.right,bottom:r.bottom,footerLeft:footer.left,
          bodyBottom:body.bottom,overflow:document.documentElement.scrollWidth-innerWidth};
      });
      assert.ok(item.font>=14);
      assert.deepEqual(item.border,['1px','solid',gold]);
      assert.ok(item.top>=item.bodyBottom-1,'fixed note stays below creator cards');
      assert.ok(item.left>=0&&item.left-item.footerLeft<=33,'note stays on the left');
      assert.ok(item.right<=width+1&&item.bottom<=height+1,'note completely fits the viewport');
      assert.ok(item.overflow<=1,'no document-level horizontal scroll');
      return item.font;
    }

    async function checkChoice(group,index) {
      const choice=creator.getByRole('group',{name:group,exact:true}).getByRole('button');
      assert.ok(await choice.count()>1);
      await press(choice.nth(index));
      const styled=await choice.evaluateAll(items=>items.map(item=>{
        const s=getComputedStyle(item);
        return {active:item.getAttribute('aria-pressed'),title:item.querySelector('strong').textContent,
          weight:Number(getComputedStyle(item.querySelector('strong')).fontWeight),
          opacity:Number(s.opacity),border:[s.borderTopWidth,s.borderTopStyle,s.borderTopColor],
          focus:item===document.activeElement};
      }));
      const selected=styled[index];
      assert.equal(selected.active,'true');
      assert.equal(selected.focus,true,'card retains keyboard focus after selection rerender');
      assert.equal(selected.weight,700);
      assert.equal(selected.opacity,1);
      assert.deepEqual(selected.border,['1px','solid',gold]);
      for(const [i,row] of styled.entries()) {
        if(i===index)continue;
        assert.equal(row.active,'false');
        assert.equal(row.opacity,.72);
        assert.ok(row.weight<selected.weight);
      }
      return selected.title;
    }

    await page.goto(url.href,{waitUntil:'domcontentloaded'});
    await press(page.getByRole('button',{name:'Start a New Life',exact:true}));
    await creator.waitFor();
    await step('look');
    await next();
    await step('background');
    const kicker=creator.locator('.w-create-rail-kicker');
    assert.equal((await kicker.textContent()).trim(),'My Origin');
    assert.equal(await kicker.evaluate(el=>getComputedStyle(el).textTransform),'none');
    assert.equal(await creator.locator('.w-step[aria-current="step"] i').textContent(),'02');
    const noticePx=await checkNotice();
    assert.equal(await footer.getByRole('button',{name:'Continue',exact:true}).isDisabled(),true);
    const background=await checkChoice('Background options',0);
    assert.equal(background,'Hometown Hero');
    await checkChoice('Background options',1);
    await checkChoice('Background options',0);
    if(evidence) await page.screenshot({path:`${evidence}/${id}-my-origin.png`});
    await next();
    await step('origin');
    await checkNotice();
    const origin=await checkChoice('Origin options',1);
    await next();
    await step('career');
    await checkNotice();
    await press(creator.getByRole('group',{name:'Career options',exact:true}).getByRole('button').first());
    await next();
    await step('confirm');
    await checkNotice();
    assert.equal(await footer.getByRole('button',{name:'Start career',exact:true}).isVisible(),true);
    await press(footer.getByRole('button',{name:'Back',exact:true}));
    await step('career');
    assert.deepEqual(errors,[]);
    console.log('TGG_CREATOR_FINISH '+JSON.stringify({id,width,height,noticePx,noticeGold:true,
      label:'My Origin',background,origin,bold:true,unselectedOpacity:.72,actionsFit:true}));
  } finally {
    await browser.close();
  }
}
for(const mode of modes) await verify(mode);
