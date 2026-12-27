/** Build-time QA instrumentation only. Never committed inside runtime session.js.
 * Chain original callbacks, measure actual renderer submissions, restore on stop.
 * Exact Three 0.160.0 object onAfterRender follows renderBufferDirect; renderer
 * serial increments before the main scene draws. No clock or visibility writes.
 */
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const [path,out]=process.argv.slice(2);
const source=await readFile(path,'utf8');
const gitBlob=content=>createHash('sha1').update('blob '+Buffer.byteLength(content)+'\0').update(content).digest('hex');
assert.equal(gitBlob(source),'f3bd012ea2a6424a1fbc6badfe68dcd5cbdafde1');
const needle='    debugRenderAudit(options = {}) {';
assert.equal(source.split(needle).length,2);
const hook=`
    // TEMPORARY QA-only same-renderer submission observer. Never release this.
    debugChesterRenderSubmissions1354(action='read',since=0) {
      if(import.meta.env?.VITE_TGG_FAMILY_HOUSE_QA!=='1')throw Error('QA observer disabled');
      const key=Symbol.for('tgg.qa.chester.render.submissions.1354');
      if(action==='start'){
        if(this[key])throw Error('observer already installed');
        const debug=this,scene=engine.scene,root=sceneInfo?.root?.getObjectByName('chester-downtown-shoppers');
        if(!root||!scene||currentSceneId!=='scene-neighborhood')throw Error('actual downtown shopper subtree required');
        const oldBefore=scene.onBeforeRender,oldAfter=scene.onAfterRender;
        const wrapped=new Map(),records=[],issues=[];
        let current=null;
        const pathOf=node=>{
          const path=[];for(let p=node;p&&p!==root;p=p.parent)
            path.unshift((p.name||p.type)+'['+p.parent?.children.indexOf(p)+']');
          return path.join('/');
        };
        function track(node){
          if(!node.isMesh||wrapped.has(node))return;
          const origBefore=node.onBeforeRender,origAfter=node.onAfterRender;
          const wrapper={origBefore,origAfter,pending:null};
          wrapper.before=function(renderer,drawScene,camera,...args){
            origBefore.apply(this,[renderer,drawScene,camera,...args]);
            if(!current||drawScene!==scene||camera!==engine.camera)return;
            const info=renderer.info.render;
            if(info.frame!==current.serial){issues.push('mesh before serial mismatch');return;}
            const ancestry=pathOf(node),kind=ancestry.includes('courthouse-visitor-licensed-mobile')?'near':node.isInstancedMesh?'proxy':'unknown';
            if(wrapper.pending)issues.push('unpaired mesh before');
            wrapper.pending={serial:info.frame,ancestry,kind,count:node.isInstancedMesh?node.count:1,calls:info.calls,triangles:info.triangles};
          };
          wrapper.after=function(renderer,drawScene,camera,...args){
            if(current&&drawScene===scene&&camera===engine.camera){
              const info=renderer.info.render,p=wrapper.pending;
              if(!p||p.serial!==current.serial||info.frame!==current.serial)issues.push('mesh after serial mismatch');
              else {
                const calls=info.calls-p.calls,triangles=info.triangles-p.triangles;
                if(calls<0||triangles<0||(calls>0&&p.kind==='unknown'))issues.push('invalid submitted mesh');
                current.events.push({serial:p.serial,ancestry:p.ancestry,kind:p.kind,count:p.count,calls,triangles});
              }
              wrapper.pending=null;
            }
            origAfter.apply(this,[renderer,drawScene,camera,...args]);
          };
          node.onBeforeRender=wrapper.before;node.onAfterRender=wrapper.after;wrapped.set(node,wrapper);
        }
        function before(renderer,drawScene,camera,...args){
          oldBefore.apply(this,[renderer,drawScene,camera,...args]);
          if(drawScene!==scene||camera!==engine.camera)return;
          if(current)issues.push('unpaired scene before');
          current={serial:renderer.info.render.frame+1,events:[]};
          // Dynamic licensed clone may appear naturally between frames.
          root.traverse(track);
        }
        function after(renderer,drawScene,camera,...args){
          oldAfter.apply(this,[renderer,drawScene,camera,...args]);
          if(drawScene!==scene||camera!==engine.camera)return;
          const r=renderer.info.render;
          if(!current||r.frame!==current.serial){issues.push('scene completion serial mismatch');current=null;return;}
          if([...wrapped.values()].some(w=>w.pending))issues.push('unfinished mesh callback pair');
          const q=debug.debugRenderAudit({frameEvidence:true});
          if(q.serial!==current.serial||q.calls!==r.calls||q.triangles!==r.triangles)issues.push('completed render counter mismatch');
          const actor=sceneInfo?.downtownShoppers?.snapshot?.();
          if(!actor)issues.push('missing actual actor snapshot');
          records.push({...current,scene:currentSceneId,q,hour:Number(cityHour.toFixed(2)),timeOfDay:engine.timeOfDay,weather:weather.id,
              actor:actor?{ids:actor.people.map(p=>p.id),proxyCount:actor.proxyCount,nearActive:actor.visitorVisual?.active===true,nearState:actor.visitorVisual?.state}:null});
          current=null;if(records.length>1024)records.shift();
        }
        scene.onBeforeRender=before;scene.onAfterRender=after;
        this[key]={records,issues,stop(){
          if(scene.onBeforeRender!==before||scene.onAfterRender!==after)issues.push('scene callback replaced unexpectedly');
          else{scene.onBeforeRender=oldBefore;scene.onAfterRender=oldAfter;}
          for(const [node,w] of wrapped){
            if(node.onBeforeRender!==w.before||node.onAfterRender!==w.after)issues.push('mesh callback replaced unexpectedly');
            else{node.onBeforeRender=w.origBefore;node.onAfterRender=w.origAfter;}
          }
          return {restored:scene.onBeforeRender===oldBefore&&scene.onAfterRender===oldAfter&&[...wrapped].every(([n,w])=>n.onBeforeRender===w.origBefore&&n.onAfterRender===w.origAfter),issues:[...issues],tracked:wrapped.size};
        }};
        return {started:true};
      }
      const obs=this[key];if(!obs)throw Error('observer not installed');
      if(action==='stop'){const result=obs.stop();delete this[key];return result;}
      if(action!=='read')throw Error('invalid observer command');
      return {records:obs.records.filter(r=>r.serial>since),issues:[...obs.issues]};
    },
`;
const result=source.replace(needle,hook+needle);
await writeFile(path,result);
await writeFile(out,JSON.stringify({originalBlob:gitBlob(source),qaBlob:gitBlob(result),sameInjectionForBothBuilds:true,temporaryOnly:true},null,2));
