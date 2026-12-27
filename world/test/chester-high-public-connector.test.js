import assert from 'node:assert/strict';
import test from 'node:test';
import { buildChesterHighCampus } from '../src/world/game/chester-high-campus.js';

const city=buildChesterHighCampus({mobile:true,detail:'low'});
const pavers=city.grounds.filter(g=>g.tag?.startsWith('chester-high-public-visitor-return-'));
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,JSON.stringify({actual,expected}));
const overlap=(a,b)=>Math.min(a.maxX,b.maxX)-Math.max(a.minX,b.minX)>1e-8&&Math.min(a.maxZ,b.maxZ)-Math.max(a.minZ,b.minZ)>1e-8;
const within=(p,r)=>p.x>=r.minX-1e-8&&p.x<=r.maxX+1e-8&&p.z>=r.minZ-1e-8&&p.z<=r.maxZ+1e-8;
test('only two additive public pavers at the original fictional walkway grade',()=>{
  assert.equal(pavers.length,2);
  for(const [i,expected] of [[794.30,795.45,99.025,100.26,.092],[793.45,793.70,100.475,101,.091]].entries()){
    const p=pavers[i];['minX','maxX','minZ','maxZ','top'].forEach((k,j)=>near(p[k],expected[j]));
    assert.ok(!city.colliders.some(c=>overlap(p,c)));
    assert.ok(!city.grounds.some(c=>c!==p&&overlap(p,c)),p.tag);
  }
  near(pavers.reduce((n,p)=>n+(p.maxX-p.minX)*(p.maxZ-p.minZ),0),1.5515);
  const front=city.grounds.find(g=>g.tag==='chester-high-front-walk');
  near(front.maxZ-front.minZ,1.45);
  assert.equal(city.places.length,1);
  assert.equal(city.places[0].action,'Read the Chester High campus board');
});
test('existing public path center and 32 perimeter samples fit supported, solid-free surfaces',()=>{
  const route=[{x:779,z:99.65},{x:776.15,z:99.30},{x:779,z:99.65},{x:793.9,z:99.75},{x:794,z:100.36},{x:794.7,z:100.7},{x:794.7,z:108.56},{x:794.7,z:116.7},{x:789.3,z:116.7},{x:784.8,z:116.7}];
  let count=0;
  for(let i=1;i<route.length;i++){
    const a=route[i-1],b=route[i],n=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.1);
    for(let j=0;j<=n;j++){
      const x=a.x+(b.x-a.x)*j/n,z=a.z+(b.z-a.z)*j/n;
      for(const p of [{x,z},...Array.from({length:32},(_,k)=>({x:x+.42*Math.cos(k*Math.PI/16),z:z+.42*Math.sin(k*Math.PI/16)}))]){
        assert.ok(city.grounds.some(g=>g.top>=.06&&within(p,g)),JSON.stringify(p));
        assert.ok(!city.colliders.some(c=>within(p,c)),JSON.stringify(p));
        count++;
      }
    }
  }
  assert.equal(count,16269);
});