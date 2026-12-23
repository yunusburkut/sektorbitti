import * as THREE from 'three';

const VERT = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
const pass = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, fragmentShader, vertexShader: VERT, depthTest: false, depthWrite: false });

// Sahne → parlama (çeyrek çözünürlük) → renk, vinyet, öfke filtresi.
export class Post {
  constructor(renderer) {
    this.r = renderer;
    const half = { type: THREE.HalfFloatType };
    this.main = new THREE.WebGLRenderTarget(2, 2, { ...half, samples: 4 });
    this.a = new THREE.WebGLRenderTarget(2, 2, { ...half, depthBuffer: false });
    this.b = new THREE.WebGLRenderTarget(2, 2, { ...half, depthBuffer: false });
    this.bright = pass({ t: { value: this.main.texture } },
      'varying vec2 vUv; uniform sampler2D t; void main(){ vec3 c=min(texture2D(t,vUv).rgb,vec3(6.)); float l=max(c.r,max(c.g,c.b)); gl_FragColor=vec4(c*smoothstep(1.15,2.4,l),1.); }');
    this.blur = pass({ t: { value: null }, d: { value: new THREE.Vector2() } },
      `varying vec2 vUv; uniform sampler2D t; uniform vec2 d; void main(){ vec3 c=texture2D(t,vUv).rgb*.227;
        c+=(texture2D(t,vUv+d*1.385).rgb+texture2D(t,vUv-d*1.385).rgb)*.316; c+=(texture2D(t,vUv+d*3.231).rgb+texture2D(t,vUv-d*3.231).rgb)*.0703; gl_FragColor=vec4(c,1.); }`);
    this.u = { t: { value: this.main.texture }, g: { value: this.a.texture }, rage: { value: 0 }, hurt: { value: 0 }, time: { value: 0 }, pulse: { value: 0 } };
    this.final = pass(this.u, `varying vec2 vUv; uniform sampler2D t,g; uniform float rage,hurt,time,pulse;
      float h(vec2 p){ return fract(sin(dot(p,vec2(12.98,78.23))+time)*43758.5); }
      void main(){ vec2 c=vUv-.5; float r=dot(c,c); vec2 o=c*r*(.012+.075*rage+.03*hurt);
        vec3 k=vec3(texture2D(t,vUv-o).r,texture2D(t,vUv).g,texture2D(t,vUv+o).b);
        k+=texture2D(g,vUv).rgb*(.7+.5*rage);
        float l=dot(k,vec3(.3,.59,.11));
        k=mix(k,mix(vec3(l),k,1.12)*vec3(1.03,1.,.95),1.);
        vec3 red=vec3(pow(l,.85)*1.75+.03,l*l*.62,l*l*.42);
        k=mix(k,red,rage*.86);
        float v=smoothstep(.16,.62,r*(1.+.35*rage*pulse));
        k*=1.-v*(.5+.35*rage); k=mix(k,vec3(.5,.02,.01),v*hurt*.75);
        k*=1.+(h(vUv*913.)-.5)*.055;
        gl_FragColor=vec4(k,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.final);
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene(); this.scene.add(this.quad);
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }

  resize(w, h) {
    this.main.setSize(w, h);
    this.qw = Math.max(1, w >> 2); this.qh = Math.max(1, h >> 2);
    this.a.setSize(this.qw, this.qh); this.b.setSize(this.qw, this.qh);
  }

  #draw(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.scene, this.cam); }

  render(scene, cam) {
    this.r.setRenderTarget(this.main); this.r.render(scene, cam);
    this.#draw(this.bright, this.a);
    for (const s of [1, 2.2]) {
      this.blur.uniforms.t.value = this.a.texture; this.blur.uniforms.d.value.set(s / this.qw, 0); this.#draw(this.blur, this.b);
      this.blur.uniforms.t.value = this.b.texture; this.blur.uniforms.d.value.set(0, s / this.qh); this.#draw(this.blur, this.a);
    }
    this.#draw(this.final, null);
  }
}
