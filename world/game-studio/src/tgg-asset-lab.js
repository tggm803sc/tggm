import { mountLocalModelPreview } from './tgg-model-preview.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { generateTggFridge } from '../../src/world/game/tgg-appliance-generator.js';

export function mountTggAssetLab({placeInGame,clearInGame}={}) {
  const panel=document.querySelector('[data-tgg-asset-lab]');
  if(!panel)return;
  panel.innerHTML=`<h2>TGG 3D Asset Lab</h2>
  <p>Create an original appliance in TGG's meter scale. Export it as a GLB model. The Apartment 2B Build / Buy catalog includes a ready-to-place fridge made by this generator.</p>
  <form class="beta-layout">
    <label>Width (m)<input type="number" name="w" min=".4" max="1.2" step=".01" value=".50" required></label>
    <label>Depth (m)<input type="number" name="d" min=".35" max=".95" step=".01" value=".50" required></label>
    <label>Height (m)<input type="number" name="h" min=".55" max="2.3" step=".01" value=".88" required></label>
    <label>Finish<select name="finish"><option value="steel">Brushed steel</option><option value="ivory">Warm ivory</option><option value="graphite">Graphite</option></select></label>
    <label>Separate freezer door<input type="checkbox" name="split"></label>
    <button class="button primary" type="submit">Generate and download fridge GLB</button>
    <p role="status"></p>
  </form><section data-local-model-preview></section>`;
  mountLocalModelPreview(panel.querySelector('[data-local-model-preview]'),{placeInGame,clearInGame});
  const form=panel.querySelector('form'),status=panel.querySelector('[role=status]'),button=form.querySelector('button');
  form.onsubmit=async event=>{
    event.preventDefault();
    const f=form.elements;
    const model=generateTggFridge({w:f.w.valueAsNumber,d:f.d.valueAsNumber,h:f.h.valueAsNumber,finish:f.finish.value,split:f.split.checked});
    if(!model){status.textContent='Choose dimensions in the displayed range.';return;}
    button.disabled=true;
    try {
      const data=await new GLTFExporter().parseAsync(model,{binary:true});
      const url=URL.createObjectURL(new Blob([data],{type:'model/gltf-binary'}));
      const a=document.createElement('a');a.href=url;a.download='tgg-fridge.glb';panel.append(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(url),1000);
      status.textContent='TGG fridge GLB generated.';
    }catch{status.textContent='The model could not be exported in this browser.';}
    finally{
      const materials=new Set();
      model.traverse(node=>{if(node.isMesh){node.geometry.dispose();materials.add(node.material);}});
      for(const mat of materials)mat.dispose();
      button.disabled=false;
    }
  };
}
