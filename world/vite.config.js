import { selectNextAlbumsCopy } from './scripts/next-albums-source.mjs';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig } from 'vite';
import { spawnSync } from 'node:child_process';
import { selectPlayableMusicCatalog } from './src/world/story/custom-music-catalog.js';
import { privateCatalogBuildAssets } from './scripts/public-build-assets.mjs';
import { createCoopMiddleware } from './server/lib/coop-rooms.mjs';

/**
 * A delivered asset is a file. Vite's dev SPA fallback answers any request whose
 * Accept carries a wildcard — exactly what an `<img>` and a GLB fetch send — with
 * index.html, so a missing `assets/...` URL would read as HTTP 200 and fail later
 * as an unreadable image. Answering 404 for an absent file under `public/assets/`
 * is what a static host, and `vite preview`, already do.
 */
function assetFilesAreFiles() {
  return {
    name: 'tgg-asset-404',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const pathname = (request.url || '').split('?')[0];
        if (!pathname.startsWith('/assets/')) return next();
        let file;
        try {
          file = join(server.config.publicDir, decodeURIComponent(pathname));
        } catch {
          return next();
        }
        if (existsSync(file)) return next();
        response.statusCode = 404;
        response.setHeader('content-type', 'text/plain');
        response.end('Not found');
      });
    },
  };
}

/**
 * The cinematic editor edits real sequences and exports the literal that goes
 * back into `cinematic-sequences.js`. Printing a literal is not enough to
 * "export back into" the file, so the file's own source is compiled in as
 * `__TGG_CINEMATIC_SEQUENCES_SOURCE__`. The editor replaces exactly one entry
 * in that text and offers the whole file back, so the surrounding comments and
 * formatting survive an edit.
 *
 * It is a define, not a raw import: `node --test` imports the same modules
 * without Vite, and the identifier simply reads as an empty source there.
 */
function cinematicSequencesSource() {
  const sourceFile = join('src', 'world', 'game', 'cinematic-sequences.js');
  return {
    name: 'tgg-cinematic-sequences-source',
    config() {
      // Read on every config load, so a dev server restarted after an edit
      // exports the file as it is now rather than as it was at boot.
      const text = existsSync(sourceFile) ? readFileSync(sourceFile, 'utf8') : '';
      return { define: { __TGG_CINEMATIC_SEQUENCES_SOURCE__: JSON.stringify(text) } };
    },
  };
}

function packagedMusicMetadata() {
  const read = (filename, maximum = 12 * 1024 * 1024) => {
    try {
      const file = new URL('./src/world/story/' + filename, import.meta.url);
      if(statSync(file).size > maximum) return null;
      return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    } catch { return null; }
  };
  return { name:'tgg-packaged-music-metadata', config:()=>({ define: {
    __TGG_NEXT_ALBUM_COPY__: JSON.stringify(selectNextAlbumsCopy(read('next-albums-chapters.json', 96 * 1024))),
    __TGG_PLAYABLE_MUSIC__: JSON.stringify(selectPlayableMusicCatalog(read('custom-music-missions.json'),read('dark-days-chapter.json'))),
  } }) };
}

function privateCoop() {
  const enabled = process.env.TGG_COOP === '1';
  function register(server) {
    if (enabled) server.middlewares.use(createCoopMiddleware());
  }
  return {
    name: 'tgg-private-coop',
    config: () => ({ define: { __TGG_COOP__: JSON.stringify(enabled) } }),
    configureServer: register,
    configurePreviewServer: register,
  };
}

/** Read-only source checkout identity at Vite build/start (not runtime proof). */
function studioCheckoutIdentity(){
  const run=args=>spawnSync('git',args,{encoding:'utf8',timeout:1500,windowsHide:true});
  const rev=run(['rev-parse','HEAD']),status=run(['status','--porcelain','--untracked-files=no']);
  const sha=String(rev.stdout||'').trim();
  const value=rev.status===0&&status.status===0&&/^[a-f0-9]{40}$/.test(sha)?{sha,dirty:!!String(status.stdout||'').trim()}:null;
  return {name:'tgg-studio-checkout-identity',config:()=>({define:{__TGG_STUDIO_CHECKOUT__:JSON.stringify(value)}}),
    transformIndexHtml(html,ctx){
      // Only an exact clean Family House QA build can attest the actual served
      // World entry. No private origin, save data, credential or live status.
      if(ctx.path!=='/world.html'||!value||value.dirty||process.env.VITE_TGG_FAMILY_HOUSE_QA!=='1')return html;
      return {html,tags:[
        {tag:'meta',attrs:{name:'tgg-private-review-sha',content:value.sha},injectTo:'head'},
        {tag:'meta',attrs:{name:'tgg-private-review-save-scope',content:'tgg-world:qa:family-house:saves:v1'},injectTo:'head'},
      ]};
    }};
}

/** Explicit opt-in read-only proxy for a local controller report. Disabled
 * in ordinary builds/preview; loopback Host and socket are independently checked.
 */
function localChesterProgress(){
  const raw=process.env.TGG_STUDIO_STATUS_PORT||'';
  const port=/^\d{1,5}$/.test(raw)?Number(raw):0;
  const loopback=new Set(['127.0.0.1','::1','::ffff:127.0.0.1']);
  function register(server){
    if(port<1024||port>65535)return;
    server.middlewares.use(async(req,res,next)=>{
      if(req.url!=='/__tgg_chester_progress')return next();
      const host=req.headers.host||'';
      if(req.method!=='GET'||!/^(127\.0\.0\.1|localhost|\[::1\])(?::\d{1,5})?$/.test(host)||!loopback.has(req.socket.remoteAddress)){
        res.statusCode=403;res.end('Local read-only status only');return;
      }
      try{
        const response=await fetch('http://127.0.0.1:'+port+'/status',{method:'GET',redirect:'error',signal:AbortSignal.timeout(3500)});
        if(!response.ok||!response.headers.get('content-type')?.includes('application/json'))throw Error('unavailable');
        if(Number(response.headers.get('content-length'))>128*1024)throw Error('oversize');
        const reader=response.body.getReader();let size=0;const parts=[];
        while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>128*1024){await reader.cancel();throw Error('oversize');}parts.push(Buffer.from(value));}
        res.setHeader('content-type','application/json');res.setHeader('cache-control','no-store');res.end(Buffer.concat(parts));
      }catch{res.statusCode=503;res.setHeader('cache-control','no-store');res.end('Local progress unavailable');}
    });
  }
  return {name:'tgg-local-chester-progress',configureServer:register,configurePreviewServer:register};
}

const previewHosts = (process.env.TGG_PREVIEW_HOSTS || process.env.TGG_PREVIEW_HOST || '')
  .split(',')
  .map((host) => host.trim())
  .filter(Boolean);

export default defineConfig({
  base: './',
  plugins: [assetFilesAreFiles(), cinematicSequencesSource(), packagedMusicMetadata(), privateCatalogBuildAssets(), privateCoop(), studioCheckoutIdentity(), localChesterProgress()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    allowedHosts: previewHosts.length ? previewHosts : undefined,
    proxy: {
      '/builder-api': { target: 'http://127.0.0.1:8788', changeOrigin: true },
    },
  },
  preview: {
    host: '0.0.0.0',
    port: 3000,
    strictPort: true,
    allowedHosts: previewHosts.length ? previewHosts : undefined,
  },
  build: {
    target: 'es2020',
    outDir: 'dist',
    assetsInlineLimit: 4096,
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      input: {
        main: 'index.html',
        universe: 'universe.html',
        world: 'world.html',
        realCity: 'real-city.html',
        play: 'play.html',
        specialists: 'specialists.html',
        builder: 'builder.html',
        identity: 'identity.html',
        forge: 'forge.html',
        engineering: 'engineering.html',
        projectforge: 'projectforge.html',
        workbench: 'workbench.html',
        graphics: 'graphics.html',
        cloud: 'cloud.html',
        animatorsSupervisor: 'animators-supervisor/index.html',
        gameSupervisor: 'game-studio/index.html',
        digitalProductionSupervisor: 'film-studio/digital-production.html',
        studioVideoCreator: 'film-studio/studio-clips.html',
        assetForge: 'film-studio/asset-forge.html',
        conceptDesignerSupervisor: 'film-studio/concept-designer.html',
        studiosAssetReview: 'film-studio/asset-review.html',
      },
    },
  },
  assetsInclude: ['**/*.glb', '**/*.gltf', '**/*.hdr'],
});

