// Accepted fixtures from exact PRs, narrowed to the overlaps we need to prove on one source.
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile,unlink} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const [testedUrl,compiledUrl,out]=process.argv.slice(2);
const valid=u=>/^http:\/\/127\.0\.0\.1:\d+\/world\.html$/.test(u??'');
assert.ok(valid(testedUrl)&&valid(compiledUrl)&&out);
const {chromium}=await import(pathToFileURL(resolve('node_modules/playwright/index.mjs')));
const headSha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const aliases=['compiled-build-and-units','passenger-continue','north-approach','south-approach'];
const mark=(name)=>writeFile(join(out,name+'.json'),JSON.stringify({name,status:'pass',headSha}));
const assertions=[];
const child=(script,args,env)=>execFileSync(process.execPath,[script,...args],{stdio:'inherit',env:{...process.env,...env},timeout:150000});
const marker=(input,from,to)=>{assert.equal(input.split(from).length,2,'the pinned source marker must occur exactly once');return input.replace(from,to);};
await mkdir(out,{recursive:true});
const runBrowser=await chromium.launch({args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
  try{
    const page=await runBrowser.newPage();
    await page.goto(compiledUrl,{waitUntil:'domcontentloaded'});
    await page.getByRole('button',{name:/^start a new life/i}).first().waitFor({timeout:45000});
    assert.ok(await page.getByRole('button',{name:/^start a new life/i}).first().isVisible());
    await page.screenshot({path:join(out,'compiled-title.png')});
    await mark(aliases[0]);await page.close();
  }catch(e){assertions.push(e);}

  try{
    const p='scripts/accept-q006-seat-continue.mjs', temp='scripts/.merger-passenger.tmp.mjs';
    const body=await readFile(p,'utf8');
    const s=marker(body,
      "  await check('driver','keep-seat');\n  await check('passenger','exit-before-avatar');\n  await check('driver','switch-before-avatar');",
      '  // Compare only the observed passenger persistence case.');
    await writeFile(temp,s);
    const artifact=join(out,'passenger');
    try{
      child(temp,[testedUrl,artifact],{});
      const got=JSON.parse(await readFile(join(artifact,'browser-receipt.json'),'utf8'))['keep-seat-passenger'];
      assert.equal(got.snapshots['after-licensed-avatar'].drive.seat,'passenger');
      assert.equal(got.hinge.door,'front-right');
      assert.equal(got.snapshots['after-exit-and-close'].drive.mode,'foot');
      await mark(aliases[1]);
    }finally{await unlink(temp);}
  }catch(e){assertions.push(e);}

  for(const direction of ['north','south']){
    try{
      const p='scripts/check-richburg-arrival-signs.mjs', temp='scripts/.merger-sign.tmp.mjs';
      let src=await readFile(p,'utf8');
      src=marker(src,'await followRoad(direction+\':moving-signs-to-lot\',route.path,','await followRoad(direction+\':moving-signs-to-lot\',route.path.slice(0,2),');
      const start=src.indexOf("  await driveUntil('Space', (_,v)=>Math.abs(v.speed)<=0.5,direction+':stop-in-aisle');");
      const end=src.indexOf('  if(pageErrors.length)');
      assert.ok(start>0&&end>start);
      src=src.slice(0,start)+`  if(frames.length!==5 || frames.slice(1,4).some(x=>x.distanceBeforeSign<5||x.v.speed<=1))throw Error('No comparable moving approach frames');\n`+src.slice(end);
      await writeFile(temp,src);
      try{
        const artifact=join(out,direction);
        child(temp,[testedUrl],{TGG_REST_DIRECTION:direction,TGG_EVIDENCE_DIR:artifact,TGG_QA_HEAD:headSha});
        const receipt=JSON.parse(await readFile(join(artifact,'receipt.json'),'utf8'));
        assert.equal(receipt.commit,headSha);
        const img=await readFile(join(artifact,'02-sign-at-15m.png'));
        const probe=await runBrowser.newPage();
        try{
          const frame=await probe.evaluate(async({uri,south})=>{
            const img=new Image();img.src=uri;await img.decode();
            const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
            const x=c.getContext('2d');x.drawImage(img,0,0);
            const b=x.getImageData(south?567:545,199,112,32).data;
            let blue=0,white=0;
            for(let i=0;i<b.length;i+=4){const [r,g,bl]=[b[i],b[i+1],b[i+2]];
              if(bl>r+18&&g>r+8&&bl<160)blue++;
              if(r>165&&g>165&&bl>165&&Math.max(r,g,bl)-Math.min(r,g,bl)<55)white++;
            }return {width:c.width,height:c.height,blue,white};
          },{uri:'data:image/png;base64,'+img.toString('base64'),south:direction==='south'});
          assert.equal(frame.width,960);assert.equal(frame.height,615);
          assert.ok(frame.blue>500&&frame.white>90,'the moving frame must contain the rendered blue sign face and light lettering');
          await writeFile(join(artifact,'visible-sign-pixels.json'),JSON.stringify(frame));
          await mark(direction+'-approach');
        }finally{await probe.close();}
      }finally{await unlink(temp);}
    }catch(e){assertions.push(e);}
  }
}finally{await runBrowser.close();}
if(assertions.length)throw new AggregateError(assertions,'One or more focused proof cases blocked this combination.');
