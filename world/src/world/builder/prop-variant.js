/** Prop Variant Baker: vetted, original district meshes only. */
import * as THREE from 'three';
import { makeStreetPropGeometry, streetFurnitureMaterials } from '../game/street-furniture.js';

const preset = (id, label, color, roughness, metalness) => Object.freeze({ id, label, color, roughness, metalness });
export const STREET_PROP_FORMS = Object.freeze([
  Object.freeze({id:'bike-rack',label:'Bike rack',material:'rack'}),
  Object.freeze({id:'bollard',label:'Bollard',material:'bollard'}),
]);
export const STREET_PROP_FINISHES = Object.freeze([
  preset('district','District original'),
  preset('charcoal','Charcoal powder coat','#272b31',.62,.48),
  preset('civic-green','Civic green','#365d50',.52,.46),
  preset('brushed','Brushed steel','#a4adb3',.40,.90),
  preset('oxide','Oxide red','#754039',.77,.30),
]);
export function bakeStreetProp(formId,finishId) {
  const form=STREET_PROP_FORMS.find(entry=>entry.id===formId);
  const finish=STREET_PROP_FINISHES.find(entry=>entry.id===finishId);
  if(!form||!finish)return {ok:false,reason:'Choose a listed street prop and finish.'};
  const geometry=makeStreetPropGeometry(form.id);
  const base=streetFurnitureMaterials()[form.material];
  // A fresh geometry and material keep Builder edits off the game’s shared layer.
  const surface=base.clone();
  if(finish.id!=='district'){
    surface.color.set(finish.color);
    surface.roughness=finish.roughness;
    surface.metalness=finish.metalness;
  }
  const mesh=new THREE.Mesh(geometry,surface);
  mesh.name='tgg-street-'+form.id+'-'+finish.id;
  geometry.computeBoundingBox();
  return {ok:true,mesh,surface,recipe:{formId,finishId},label:form.label+' — '+finish.label};
}
