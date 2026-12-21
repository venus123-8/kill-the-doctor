import {WebGLRenderTarget, HalfFloatType, UnsignedByteType, Vector2, Vector4} from 'three';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {FXAAShader} from 'three/addons/shaders/FXAAShader.js';

// Keep FXAA's edge search while reducing the subpixel blend that softens fine
// surface detail at phone resolutions.
const phoneFXAA={
  ...FXAAShader,
  fragmentShader:FXAAShader.fragmentShader
    .replace('float _ContrastThreshold = 0.0312;', 'float _ContrastThreshold = 0.045;')
    .replace('float _SubpixelBlending = 1.0;', 'float _SubpixelBlending = 0.17;'),
};

// Standard Three pass order: linear HDR scene -> tone mapping/sRGB -> FXAA.
// Prefer 2 samples. Some WebGL implementations expose only 4, even
// when a smaller sample count is requested. Require a matching depth format.
export function boundedSamples(renderer,type,limit=2){
 const gl=renderer.getContext?.();if(!gl?.getInternalformatParameter)return 0;
 try{const color=gl.getInternalformatParameter(gl.RENDERBUFFER,type===HalfFloatType?gl.RGBA16F:gl.RGBA8,gl.SAMPLES),depth=gl.getInternalformatParameter(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,gl.SAMPLES);return [2,4].find(n=>n<=limit&&color.includes(n)&&depth.includes(n)) || 0;}catch{return 0;}
}
// Keep the extra colour + depth storage below 72 MiB. Do not
// allocate multisample storage for low quality or compatibility startup.
export function sceneSamples(limit, width, height, quality){
  return quality !== 'low' && width*height*limit*12 <= 72*1024*1024 ? limit : 0;
}

// With multisampling the scene already has fractional edge coverage.
// FXAA's binary edge direction can flip between adjacent frames, bending
// thin straight lines. Use a symmetric, subpixel reconstruction instead.
const resolveEdges = `
uniform sampler2D tDiffuse;
uniform vec2 resolution;
varying vec2 vUv;
void main() {
  vec3 center = texture2D(tDiffuse, vUv).rgb;
  vec2 d = resolution * .55;
  vec2 other = vec2(d.x, -d.y);
  vec3 corners = texture2D(tDiffuse,vUv+d).rgb + texture2D(tDiffuse,vUv-d).rgb
               + texture2D(tDiffuse,vUv+other).rgb + texture2D(tDiffuse,vUv-other).rgb;
  gl_FragColor = vec4(mix(center, corners * .25, .42), 1.);
}`;

export class MobileSmoothing {
  constructor(renderer,{multisample=true}={}) {
    this.sceneTarget = new WebGLRenderTarget(1, 1, {
      type: renderer.extensions?.has('EXT_color_buffer_float') ? HalfFloatType : UnsignedByteType,
      depthBuffer: true, stencilBuffer: false, samples: 0,
    });
    this.sampleLimit=multisample?boundedSamples(renderer,this.sceneTarget.texture.type,4):0;
    this.sceneTarget.resolveDepthBuffer=false;
    this.colorTarget = new WebGLRenderTarget(1, 1, {depthBuffer: false, stencilBuffer: false, samples: 0});
    this.output = new OutputPass();
    this.fxaa = new ShaderPass(phoneFXAA);
    this.fxaa.renderToScreen = true;
    this.fxaa.material.toneMapped = false;
    this.size = new Vector2();
    this.viewport = new Vector4();
    this.scissor = new Vector4();
    this.disposed = false;
  }

  resize(renderer) {
    renderer.getDrawingBufferSize(this.size);
    const w = Math.max(1, this.size.x), h = Math.max(1, this.size.y);
    const samples=sceneSamples(this.sampleLimit,w,h,this.quality);
    if (samples!==this.sceneTarget.samples) {
      if(this.sceneTarget.width===w && this.sceneTarget.height===h)this.sceneTarget.dispose();
      this.sceneTarget.samples=samples;
      this.fxaa.material.fragmentShader=samples ? resolveEdges : phoneFXAA.fragmentShader;
      this.fxaa.material.needsUpdate=true;
    }
    if (this.sceneTarget.width !== w || this.sceneTarget.height !== h) {
      this.sceneTarget.setSize(w, h);
      this.colorTarget.setSize(w, h);
    }
    this.fxaa.uniforms.resolution.value.set(1 / w, 1 / h);
  }

  render(renderer, scene, camera) {
    if (this.disposed) return;
    this.resize(renderer);
    const previous = renderer.getRenderTarget(), scissorTest = renderer.getScissorTest();
    renderer.getViewport(this.viewport);
    renderer.getScissor(this.scissor);
    try {
      renderer.setScissorTest(false);
      renderer.setRenderTarget(this.sceneTarget);
      renderer.render(scene, camera);
      this.output.render(renderer, this.colorTarget, this.sceneTarget);
      this.fxaa.render(renderer, null, this.colorTarget);
    } finally {
      renderer.setRenderTarget(previous);
      renderer.setViewport(this.viewport);
      renderer.setScissor(this.scissor);
      renderer.setScissorTest(scissorTest);
    }
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.sceneTarget.dispose();
    this.colorTarget.dispose();
    this.output.dispose();
    this.fxaa.dispose();
  }
}
