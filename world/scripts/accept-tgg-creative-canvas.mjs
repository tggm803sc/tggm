import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, acceptDownloads: true });
  const page = await context.newPage();
  await page.goto(process.argv[2]);
  const canvasLink = page.getByRole('link', {name:'Creative Canvas',exact:true});
  const guideLink = page.getByRole('link', {name:'Guide Studio',exact:true});
  assert.equal(await guideLink.count(),1);
  const [canvas] = await Promise.all([page.waitForEvent('popup'),canvasLink.tap()]);
  await canvas.getByRole('button',{name:'Load Moving Day example',exact:true}).tap();
  await canvas.getByRole('heading',{name:'Evidence · 5',exact:true}).waitFor();
  assert.equal(await canvas.locator('article').count(),6);
  await canvas.getByLabel('Node type').selectOption('Shot');
  await canvas.getByRole('button',{name:'Add node',exact:true}).tap();
  const added = canvas.locator('article').last();
  await added.getByLabel('Title',{exact:true}).fill('Test shot');
  await added.locator('summary').tap();
  await added.getByRole('checkbox',{name:'One apartment, one paycheck, one upgrade',exact:true}).check();
  const [download]=await Promise.all([canvas.waitForEvent('download'),canvas.getByRole('button',{name:'Download board',exact:true}).tap()]);
  const saved=JSON.parse(await readFile(await download.path(),'utf8'));
  assert.equal(saved.nodes.at(-1).title,'Test shot');
  assert.deepEqual(saved.nodes.at(-1).from,[1]);
  const restored=await context.newPage();
  await restored.goto(canvas.url());
  await restored.getByLabel('Restore JSON board').setInputFiles(await download.path());
  await restored.getByText('Board restored. Reattach any local media as needed.',{exact:true}).waitFor();
  assert.equal(await restored.locator('article').last().getByLabel('Title',{exact:true}).inputValue(),'Test shot');
  const [guide]=await Promise.all([canvas.waitForEvent('popup'),canvas.getByRole('link',{name:'Open Guide Studio',exact:true}).tap()]);
  await guide.getByRole('button',{name:'Load Moving Day example',exact:true}).tap();
  const [g]=await Promise.all([guide.waitForEvent('download'),guide.getByRole('button',{name:'Download HTML guide',exact:true}).tap()]);
  assert.match(await readFile(await g.path(),'utf8'),/Walk through the front door/);
  console.log('PASS: phone-sized touch from Game Studio to connected board export and restore, then Guide Studio HTML export.');
} finally {
  await browser.close();
}
