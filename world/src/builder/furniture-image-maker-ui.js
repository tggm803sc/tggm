import { generateFurnitureModel, disposeFurnitureModel } from './furniture-image-maker-model.js';
import { drawFurnitureImage, IMAGE_SIZE, imageMakerCatalog, makeFurnitureImagePlan } from './furniture-image-maker.js';
import './furniture-image-maker.css';

const root = document.querySelector('#furniture-image-maker');
if (root) {
  const get = (selector) => root.querySelector(selector);
  const category = get('#furniture-image-filter');
  const select = get('#furniture-image-item');
  const style = get('#furniture-image-style');
  const view = get('#furniture-image-view');
  const canvas = get('#furniture-image-canvas');
  const status = get('#furniture-image-status');
  const png = get('#furniture-image-png');
  const receipt = get('#furniture-image-reference');
  const form = get('form');
  let current = null;

  function choices() {
    const filter = category.value.trim().toLowerCase();
    const previous = select.value;
    const match = imageMakerCatalog.filter((item) => [item.label, item.id, item.category]
      .some((value) => (value || '').toLowerCase().includes(filter)));
    select.replaceChildren();
    for (const item of match) {
      const option = document.createElement('option');
      option.value = item.id;
      option.textContent = item.label;
      select.append(option);
    }
    if (match.some((item) => item.id === previous)) select.value = previous;
    get('#furniture-image-generate').disabled = match.length === 0;
  }

  function generate() {
    current = null;
    png.disabled = receipt.disabled = true;
    const context = canvas.getContext('2d');
    context?.clearRect(0, 0, canvas.width, canvas.height);
    try {
      if (!context) throw new Error('Canvas 2D is not available in this browser.');
      if (!select.value) throw new Error('No matching furniture. Try a type like desk or sofa.');
      current = makeFurnitureImagePlan({ catalogId: select.value, view: view.value, style: style.value });
      drawFurnitureImage(context, current);
      canvas.setAttribute('aria-label', current.reference.label + ' ' + style.options[style.selectedIndex].text + ', ' + view.options[view.selectedIndex].text);
      status.textContent = current.reference.label + ' · ' + IMAGE_SIZE.width + ' × ' + IMAGE_SIZE.height + ' PNG · ' + current.reference.catalogId;
      png.disabled = receipt.disabled = false;
    } catch (error) {
      current = null;
      canvas.setAttribute('aria-label', 'No furniture image');
      status.textContent = error.message;
    }
  }

  function download(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    root.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }

  form.addEventListener('submit', (event) => { event.preventDefault(); generate(); });
  category.addEventListener('input', () => { choices(); generate(); });
  for (const control of [select, view, style]) control.addEventListener('change', generate);
  png.addEventListener('click', () => {
    if (!current) return;
    const filename = current.fileStem + '.png';
    canvas.toBlob((blob) => {
      if (blob) download(blob, filename);
      else status.textContent = 'Could not make a PNG in this browser.';
    }, 'image/png');
  });
  receipt.addEventListener('click', () => {
    if (!current) return;
    const blob = new Blob([JSON.stringify(current.reference, null, 2) + '\n'], { type: 'application/json' });
    download(blob, current.fileStem + '.json');
  });
  const models = document.createElement('section');
  models.setAttribute('aria-labelledby', 'tgg-model-title');
  models.innerHTML = `
    <h3 id="tgg-model-title">TGG 3D Model Generator</h3>
    <p>Make an original 3D model offline. Export does not add it to your game or save.</p>
    <label>Model type <select data-model-kind><option>chair</option><option>bench</option><option>table</option></select></label>
    <label>Model finish <select data-model-finish><option>walnut</option><option>cream</option><option>slate</option></select></label>
    <label><input type="checkbox" data-model-compact> Compact size</label>
    <button type="button" class="b-btn" data-model-export>Generate and download GLB</button>
    <output data-model-result aria-live="polite"></output>`;
  root.append(models);
  const readModelRecipe=()=>({
    kind:models.querySelector('[data-model-kind]').value,
    finish:models.querySelector('[data-model-finish]').value,
    compact:models.querySelector('[data-model-compact]').checked,
  });
  const open2B=document.createElement('button');
  open2B.type='button';open2B.className='b-btn';open2B.textContent='Try generated bench in disposable 2B';
  models.append(open2B);
  const qa=document.createElement('section');
  qa.hidden=true;qa.setAttribute('aria-label','Disposable 2B placement');
  qa.innerHTML=`
    <h3>Disposable Apartment 2B placement</h3>
    <p>Uses the real apartment scene and seating check. Applying here does not change a career, furniture catalog, or price. Reloading discards the test.</p>
    <div data-2b-viewport style="height:clamp(15rem,38vw,27rem);overflow:hidden;border-radius:10px"></div>
    <p data-2b-status role="status"></p>
    <output data-2b-proof></output>
    <form data-2b-controls>
      <label>2B east grid (m) <input name="x" type="number" step=".25" value="12.5" required></label>
      <label>2B south grid (m) <input name="z" type="number" step=".25" value="6.75" required></label>
      <label>2B rotation <select name="rotation"><option value="0">0°</option><option value="90">90°</option><option value="180">180°</option><option value="270">270°</option></select></label>
      <button type="button" class="b-btn" data-2b-nook>Use the furnishing nook</button>
      <button type="button" class="b-btn" data-2b-door>Test the actual doorway</button>
      <button type="submit" class="b-btn" data-2b-apply>Apply in disposable 2B</button>
      <button type="button" class="b-btn" data-2b-clear>Reset disposable placement</button>
    </form>`;
  models.append(qa);
  let lab;
  open2B.onclick=async()=>{
    if(readModelRecipe().kind!=='bench'){
      models.querySelector('[data-model-result]').textContent='Select the generated bench first. This disposable placement test supports the bench.';
      return;
    }
    open2B.disabled=true;
    try{
      const {mount2BBenchLab}=await import('./generated-bench-2b-view.js');
      lab=mount2BBenchLab(qa,readModelRecipe);
      open2B.hidden=true;
    }catch{
      open2B.disabled=false;
      models.querySelector('[data-model-result]').textContent='The disposable 3D scene could not start on this device. Nothing was applied.';
    }
  };
  for(const selector of ['[data-model-kind]','[data-model-finish]','[data-model-compact]'])
    models.querySelector(selector).addEventListener('change',()=>lab?.refresh());
  const button = models.querySelector('[data-model-export]');
  const result = models.querySelector('[data-model-result]');
  button.onclick = async () => {
    button.disabled = true;
    let node;
    try {
      node = generateFurnitureModel(readModelRecipe());
      const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
      const bytes = await new GLTFExporter().parseAsync(node, { binary:true });
      if (!(bytes instanceof ArrayBuffer)) throw new Error('GLB export did not return a binary model.');
      const { kind, finish, compact, footprintM, heightM } = node.userData;
      download(new Blob([bytes], { type:'model/gltf-binary' }), 'tgg-'+kind+'-'+finish+'-'+(compact?'compact':'standard')+'.glb');
      result.textContent = 'Exported '+kind+' · '+footprintM.width.toFixed(2)+' × '+footprintM.depth.toFixed(2)+' m footprint · '+heightM.toFixed(2)+' m high.';
    } catch {
      result.textContent = 'The model could not be exported. Your game and saves were not changed.';
    } finally {
      if (node) disposeFurnitureModel(node);
      button.disabled = false;
    }
  };
  const openDesk=document.createElement('button');
  openDesk.type='button';openDesk.className='b-btn';openDesk.textContent='Open Jordan bedroom Mobile Low test';
  const deskRoom=document.createElement('section');
  deskRoom.hidden=true;deskRoom.setAttribute('aria-label','Disposable Jordan bedroom Mobile Low test');
  deskRoom.innerHTML=`
    <h3>Jordan’s bedroom · Mobile Low</h3>
    <p>Test one original compact desk in the actual Chester scene. This is an isolated room, not a career save or an Android certification.</p>
    <div data-desk-viewport style="position:relative;height:clamp(17rem,36vw,25rem);overflow:hidden;border-radius:10px"></div>
    <p data-desk-status role="status">Opening the original Chester bedroom…</p>
    <button type="button" class="b-btn" data-desk-toggle disabled>Place test desk</button>
    <button type="button" class="b-btn" data-desk-profile disabled>Measure before and after</button>
    <textarea data-desk-receipt aria-label="Mobile Low matched frame receipt" readonly hidden rows="12" style="width:100%"></textarea>`;
  models.append(openDesk,deskRoom);
  openDesk.onclick=async()=>{
    openDesk.disabled=true;deskRoom.hidden=false;
    try{
      const {mountChesterDeskLab}=await import('./generated-desk-chester-view.js');
      mountChesterDeskLab(deskRoom);
      openDesk.hidden=true;
    }catch{
      openDesk.disabled=false;
      deskRoom.querySelector('[data-desk-status]').textContent='Could not start the disposable room. No career or existing furniture was changed.';
    }
  };
  choices();
  generate();
}
