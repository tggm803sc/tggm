/** Existing authored travel asphalt only; no geometry, texture or pass additions. */
const LEGACY=Object.freeze({darken:.38,roughness:.34,metalness:.22,envMapIntensity:1.35});
const TRAVEL=Object.freeze({darken:.30,roughness:.28,metalness:.04,envMapIntensity:1.50});
export function roadWetTargets(material){return material?.userData?.tggTravelRoad===true&&material.userData.tggChesterRoad===true?TRAVEL:LEGACY;}
