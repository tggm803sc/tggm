// Original compressed approaches; route identities from SCDOT's York County
// interchange references, not measured road plans.
const path=(...pairs)=>Object.freeze(pairs.map(([x,z])=>Object.freeze({x,z})));
export const YORK_I77_EXITS=Object.freeze([
  Object.freeze({id:'dave-lyle',number:79,z:425,label:'Exit 79 · SC-122 / Dave Lyle Blvd', direction:0,sign:[-7,383],
    depart:path([2.6,383],[2.6,393],[-.2,402],[-7,412],[-18,420],[-32,425],[-49,425],[-65,425]),
    local:path([-65,425],[-75,425],[-83,429],[-87,435],[-85,441],[-77,446],[-66,445]),
    rejoin:path([-66,445],[-49,445],[-33,446],[-20,451],[-11,460],[-6,474],[-2,489],[.4,501],[2.6,513]),
    end:'Dave Lyle connector toward Rock Hill service road',zone:{minX:-94,maxX:5,minZ:377,maxZ:521}}),
  Object.freeze({id:'fort-mill',number:85,z:725,label:'Exit 85 · SC-160 / Fort Mill', direction:Math.PI,sign:[41,760],
    depart:path([25.4,757],[25.4,748],[28.5,739],[37,730],[50,725],[64,725],[88,725]),
    local:path([88,725],[98,725],[106,721],[109,716],[106,710],[99,705],[88,705]),
    rejoin:path([88,705],[70,705],[56,709],[45,712],[37,710],[30,704],[25.4,695],[25.4,690]),
    end:'SC-160 connector back to I-77 South',zone:{minX:23,maxX:117,minZ:694,maxZ:761}}),
]);
