/**
 * Public-safe product discovery for the existing TGG control plane.
 * A source or recovery record does not establish a deployed service.
 * Do not include workstation paths, private endpoints or executable commands.
 * The OS launcher remains the user-facing unified application directory.
 */
export type ProductStatus = 'app-route' | 'source-located' | 'recovery-required';
export type Product = Readonly<{
  id: string;
  name: string;
  role: string;
  status: ProductStatus;
  studio_url: string | null;
  entry_point: string | null;
  source: string | null;
  note: string;
}>;
export const PRODUCTS: readonly Product[] = [
  {id:'video-studio',name:'TGG Video Studio',role:'Video editing and render client',status:'app-route',studio_url:'/video-studio',entry_point:'/video-studio',source:'tgg-app/src/app/video-studio',note:'Render service and export acceptance are separate gates.'},
  {id:'cut-studio',name:'TGG CUT Studio',role:'Clip editing in the existing video workspace',status:'app-route',studio_url:'/video-studio',entry_point:'/video-studio',source:'tgg-app/src/app/video-studio',note:'Shares the video editor; not a separate verified release.'},
  {id:'world-act1',name:'TGG World — Act I',role:'Playable browser slice',status:'app-route',studio_url:'/play',entry_point:'/play',source:'tgg-app/src/app/play',note:'Distinct from the official full World runtime.'},
  {id:'world',name:'TGG World 2027',role:'Official open-world game',status:'source-located',studio_url:null,entry_point:null,source:'world',note:'Full game has its own deployment and acceptance.'},
  {id:'studio-808',name:'TGG Studio 808',role:'In-game beat sequencer and mission workflow',status:'app-route',studio_url:'/play',entry_point:'/play',source:'tgg-app/src/components/play/screens/StudioScreen.tsx',note:'In-game sequencer, not a standalone DAW.'},
  {id:'recording-studio',name:'TGG Recording Studio',role:'Standalone recording and session production',status:'recovery-required',studio_url:null,entry_point:null,source:null,note:'Microphone recording, persistence and audio export need evidence.'},
  {id:'sound-studio',name:'TGG Sound Studio',role:'Multitrack mixing and mastering',status:'recovery-required',studio_url:null,entry_point:null,source:null,note:'Standalone audio engine recovery and acceptance pending.'},
  {id:'reel-studio',name:'TGG Reel Studio',role:'Short-form video production',status:'recovery-required',studio_url:null,entry_point:null,source:null,note:'Desktop candidate requires verified launch and export.'},
  {id:'film-studio',name:'TGG Film Studio',role:'Film production and concept supervision',status:'source-located',studio_url:null,entry_point:null,source:'world/film-studio',note:'Verify standalone deployment before adding a launch link.'},
  {id:'game-studio',name:'TGG Game Studio',role:'Game production and concept supervision',status:'source-located',studio_url:null,entry_point:null,source:'world/game-studio',note:'Verify standalone deployment before adding a launch link.'},
  {id:'studio-cloud',name:'TGG Studio Cloud',role:'Private development queue and worker',status:'source-located',studio_url:null,entry_point:null,source:'world/studio-cloud',note:'Operator-only infrastructure; no public launch target.'},
  {id:'ai-ultra',name:'TGG AI Ultra',role:'Desktop AI workspace',status:'recovery-required',studio_url:null,entry_point:null,source:null,note:'Desktop candidate requires independent acceptance.'},
  {id:'mic-drop-reels',name:'TGG Mic Drop & Reels',role:'Audio and short-form production',status:'recovery-required',studio_url:null,entry_point:null,source:null,note:'Desktop candidate requires independent acceptance.'},
  {id:'website-builder',name:'TGG Website Builder',role:'Website creation',status:'app-route',studio_url:'/builder',entry_point:'/builder',source:'tgg-app/src/app/builder',note:'Existing route; production acceptance is separate.'},
  {id:'cloud',name:'TGG Cloud',role:'Hosting and deployment control room',status:'app-route',studio_url:'/cloud',entry_point:'/cloud',source:'tgg-app/src/app/cloud',note:'Existing route; provider readiness is separate.'},
  {id:'flow',name:'TGG FLOW',role:'Workflow orchestration interface',status:'app-route',studio_url:'/flow',entry_point:'/flow',source:'tgg-app/src/app/flow',note:'Existing route; authorization remains unchanged.'}
];
export const PRODUCT_DIRECTORY_VERSION = 1;
