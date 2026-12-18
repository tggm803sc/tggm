/** Selective in-engine screen-space reflections. This is WebGL raster effects,
 * not hardware ray tracing. HDR/environment lighting is the default fallback. */
import { HalfFloatType, LinearFilter, NoBlending, ShaderMaterial, WebGLRenderTarget } from 'three';
import { Pass, FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import { SSRPass } from 'three/examples/jsm/postprocessing/SSRPass.js';

export const NEXTGEN_REFLECTOR_LIMIT = 16;
export function nextgenDesktop(settings = {}) {
  return !settings.mobile && ['high', 'ultra'].includes(settings.detail);
}
export function reflectionPlan({ settings, optedIn, webgl2, halfFloat, constrained, qualityStep,
  wetness = 0, indoor = false, surfaces = 0 } = {}) {
  if (!nextgenDesktop(settings)) return { enabled:false, reason:'mobile profile', opacity:0 };
  if (optedIn !== true) return { enabled:false, reason:'Realistic lighting off', opacity:0 };
  if (!webgl2 || !halfFloat || constrained) return { enabled:false, reason:'HDR fallback', opacity:0 };
  if (qualityStep >= 1) return { enabled:false, reason:'frame budget', opacity:0 };
  if (!surfaces) return { enabled:false, reason:'no authored receiver', opacity:0 };
  const damp = Number.isFinite(wetness) ? Math.min(1, Math.max(0, wetness)) : 0;
  if (!indoor && damp < 0.13) return { enabled:false, reason:'dry pavement', opacity:0 };
  return { enabled:true, reason:'selective screen-space', opacity:indoor ? 0.16 : 0.16 + 0.19 * damp };
}

export function reflectionBufferSize(width, height) {
  const w = Math.max(1, Number.isFinite(width) ? width : 1);
  const h = Math.max(1, Number.isFinite(height) ? height : 1);
  const scale = Math.min(0.45, 384 / Math.max(w, h));
  return [Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale))];
}

/** Composite only the SSR output onto the full-size beauty frame. The
 * auxiliary SSR beauty/normal/depth buffers are never substituted for it. */
export class NextgenReflectionsPass extends Pass {
  constructor(renderer, scene, camera) {
    super();
    this.renderer = renderer;
    this.scene = scene;
    this.camera = camera;
    this.enginePass = null;
    this.target = null;
    this.selects = [];
    this.enabled = false;
    this.opacity = 0;
    this.size = [1, 1];
    this.frames = 0;
    this.material = null;
    this.quad = null;
  }

  configure(selects, plan) {
    this.selects = selects;
    this.enabled = Boolean(plan.enabled && selects.length);
    this.opacity = plan.opacity;
    if (!this.enabled && this.enginePass) this.releaseGpu();
  }

  setSize(width, height) {
    const next = reflectionBufferSize(width, height);
    if (next[0] === this.size[0] && next[1] === this.size[1]) return;
    this.size = next;
    this.enginePass?.setSize(...next);
    if (this.enginePass) this.enginePass.ssrMaterial.defines.MAX_STEP = 104;
    this.target?.setSize(...next);
  }

  allocate() {
    const [width, height] = this.size;
    this.enginePass = new SSRPass({
      renderer:this.renderer, scene:this.scene, camera:this.camera, width, height, selects:this.selects,
    });
    this.enginePass.output = SSRPass.OUTPUT.SSR;
    this.enginePass.ssrMaterial.defines.MAX_STEP = 104;
    this.enginePass.blur = true;
    this.enginePass.maxDistance = 16;
    this.enginePass.thickness = 0.12;
    this.enginePass.infiniteThick = false;
    this.target = new WebGLRenderTarget(width, height, {
      type:HalfFloatType, minFilter:LinearFilter, magFilter:LinearFilter, depthBuffer:false,
    });
    this.material = new ShaderMaterial({
      depthTest:false, depthWrite:false, blending:NoBlending, toneMapped:false,
      uniforms:{beauty:{value:null}, reflected:{value:this.target.texture}},
      vertexShader:`
        varying vec2 uv0;
        void main() { uv0 = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
      `,
      fragmentShader:`
        varying vec2 uv0;
        uniform sampler2D beauty;
        uniform sampler2D reflected;
        void main() {
          vec4 original = texture2D(beauty, uv0);
          vec4 hit = texture2D(reflected, uv0);
          vec3 kept = mix(original.rgb, clamp(hit.rgb, 0.0, 4.0), min(hit.a, 0.45));
          gl_FragColor = vec4(kept, original.a);
        }
      `,
    });
    this.quad = new FullScreenQuad(this.material);
  }

  render(renderer, writeBuffer, readBuffer) {
    if (!this.enginePass) this.allocate();
    const pass = this.enginePass;
    if (pass.selects !== this.selects) pass.selects = this.selects;
    pass.opacity = this.opacity;
    const uniforms = pass.ssrMaterial.uniforms;
    uniforms.cameraNear.value = this.camera.near;
    uniforms.cameraFar.value = this.camera.far;
    uniforms.cameraProjectionMatrix.value.copy(this.camera.projectionMatrix);
    uniforms.cameraInverseProjectionMatrix.value.copy(this.camera.projectionMatrixInverse);
    // Pass uses its own small output and doesn't replace RenderPass/GTAO.
    pass.render(renderer, this.target);
    this.material.uniforms.beauty.value = readBuffer.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    this.quad.render(renderer);
    this.frames += 1;
  }

  releaseGpu() {
    // r160 SSRPass.dispose does not release its SSRShader material.
    this.enginePass?.ssrMaterial?.dispose();
    this.enginePass?.dispose();
    this.target?.dispose();
    this.material?.dispose();
    this.quad?.dispose();
    this.enginePass = this.target = this.material = this.quad = null;
  }

  dispose() { this.releaseGpu(); this.selects = []; }
}
