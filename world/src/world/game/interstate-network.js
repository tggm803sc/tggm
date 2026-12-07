// Proposed compressed game network; distances are gameplay units, not surveyed mileage.
export const nodes=Object.freeze(['chester','i77-chester','rock-hill','fort-mill','charlotte-south','charlotte','charlotte-north','gastonia','concord','columbia','spartanburg','charleston','florence','statesville']);
export const links=Object.freeze([
 ['chester','i77-chester','SC-9',5],['columbia','i77-chester','I-77',45],['i77-chester','rock-hill','I-77',15],['rock-hill','fort-mill','I-77',8],['fort-mill','charlotte-south','I-77',7],['charlotte-south','charlotte','I-77',8],['charlotte','charlotte-north','I-77',7],['charlotte-north','statesville','I-77',30],['gastonia','charlotte-north','I-85',20],['charlotte-north','concord','I-85',15],['charlotte-south','charlotte-north','I-485',22],['charlotte-south','charlotte','I-277 connector',10],['columbia','spartanburg','I-26',80],['columbia','charleston','I-26',100],['columbia','florence','I-20',75],['spartanburg','gastonia','I-85',55]
].map(([a,b,road,distance])=>Object.freeze({a,b,road,distance})));
export function planInterstateRoute(from,to){
 if(!nodes.includes(from)||!nodes.includes(to))throw new RangeError('Unknown destination');
 const dist=new Map(nodes.map(n=>[n,Infinity])),prev=new Map(),pending=new Set(nodes);dist.set(from,0);
 while(pending.size){const u=[...pending].reduce((a,b)=>dist.get(a)<=dist.get(b)?a:b);if(!Number.isFinite(dist.get(u)))break;pending.delete(u);if(u===to)break;
 for(const e of links){const v=e.a===u?e.b:e.b===u?e.a:null;if(!pending.has(v))continue;const d=dist.get(u)+e.distance;if(d<dist.get(v)){dist.set(v,d);prev.set(v,{from:u,to:v,road:e.road,distance:e.distance});}}
 }
 if(!Number.isFinite(dist.get(to)))return null;
 const segments=[];for(let n=to;n!==from;){const e=prev.get(n);segments.unshift(e);n=e.from;}
 return {from,to,distance:dist.get(to),segments};
}
