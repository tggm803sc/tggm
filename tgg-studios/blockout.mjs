import {apartmentLayout,validateLayout} from './layout.mjs';
export function exportBlockout(layout=apartmentLayout){
 const errors=validateLayout(layout);if(errors.length)throw Error(errors.join(', '));
 const lines=['# TGG Studios original metric blockout','mtllib tgg-apartment.mtl'];let offset=1;
 function box(name,x,y,z,w,h,d){
 lines.push('o '+name.replace(/[^a-zA-Z0-9_-]/g,'_'),'usemtl '+(name.startsWith('wall-')?'wall':name==='floor'?'floor':name==='bed'||name==='sofa'?'fabric':'fixture'));
 for(const [a,b,c] of [[0,0,0],[w,0,0],[w,h,0],[0,h,0],[0,0,d],[w,0,d],[w,h,d],[0,h,d]])lines.push('v '+[x+a,y+b,z+c].join(' '));
 for(const f of [[0,3,2,1],[4,5,6,7],[0,4,7,3],[1,2,6,5],[0,1,5,4],[3,7,6,2]])lines.push('f '+f.map(i=>i+offset).join(' '));offset+=8;
 }
 box('floor',0,-0.12,0,layout.width,0.12,layout.depth);
 // Keep a 1.2m entrance centered on the south boundary. Walls sit outside the usable floor.
 box('wall-north',-.12,0,-.12,layout.width+.24,2.7,.12);
 box('wall-west',-.12,0,0,.12,2.7,layout.depth);
 box('wall-east',layout.width,0,0,.12,2.7,layout.depth);
 const half=(layout.width-1.2)/2;
 if(half<=0)throw Error('Layout too narrow for entry');
 box('wall-south-left',0,0,layout.depth,half,2.7,.12);
 box('wall-south-right',half+1.2,0,layout.depth,half,2.7,.12);
 for(const a of [...layout.items,...(layout.partitions??[])])box(a.id,a.x,0,a.z,a.w,a.h,a.d);
 return lines.join('\n')+'\n';
}

export const blockoutMaterials='newmtl floor\nKd 0.45 0.30 0.18\nnewmtl fabric\nKd 0.18 0.28 0.36\nnewmtl fixture\nKd 0.72 0.72 0.70\nnewmtl wall\nKd 0.83 0.81 0.76\n';
