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
  const button = models.querySelector('[data-model-export]');
  const result = models.querySelector('[data-model-result]');
  button.onclick = async () => {
    button.disabled = true;
    let node;
    try {
      node = generateFurnitureModel({
        kind:models.querySelector('[data-model-kind]').value,
        finish:models.querySelector('[data-model-finish]').value,
        compact:models.querySelector('[data-model-compact]').checked,
      });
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
  choices();
  generate();
}
