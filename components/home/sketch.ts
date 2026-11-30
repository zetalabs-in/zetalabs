import * as THREE from "three";

const NV = /* glsl */ `
  varying vec3 vN; varying vec2 vUv;
  void main(){ vN = normalize(normalMatrix*normal); vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`;

/**
 * Hand-inked look: white paper, bold black outlines from depth + normal discontinuities,
 * soft tone bands by face orientation, light pen hatching on undersides.
 * uMix → 1 blends into the fully lit colour render (used for the final floor-plan reveal).
 */
export class Sketch {
  color: THREE.WebGLRenderTarget;
  normal: THREE.WebGLRenderTarget;
  quad: THREE.Mesh;
  cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  mat: THREE.ShaderMaterial;
  solid = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexShader: NV,
    fragmentShader: "varying vec3 vN; void main(){ vec3 n = gl_FrontFacing ? vN : -vN; gl_FragColor = vec4(normalize(n)*0.5+0.5, 1.0); }",
  });

  constructor(private renderer: THREE.WebGLRenderer, w: number, h: number, samples = 4) {
    this.color = new THREE.WebGLRenderTarget(w, h, { samples, type: THREE.HalfFloatType });
    this.normal = new THREE.WebGLRenderTarget(w, h, { depthTexture: new THREE.DepthTexture(w, h) });
    this.mat = new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: this.color.texture },
        tNormal: { value: this.normal.texture },
        tDepth: { value: this.normal.depthTexture },
        uRes: { value: new THREE.Vector2(w, h) },
        uMix: { value: 0 },
        uNear: { value: 0.1 },
        uFar: { value: 400 },
        uCam: { value: new THREE.Matrix3() },
        uNight: { value: 0 },
        uReveal: { value: 1 },
      },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy,0.0,1.0); }",
      fragmentShader: /* glsl */ `
        varying vec2 vUv;
        uniform sampler2D tColor, tNormal, tDepth;
        uniform vec2 uRes; uniform float uMix, uNear, uFar, uNight, uReveal; uniform mat3 uCam;
        float lin(float d){ float z = d*2.0-1.0; return (2.0*uNear*uFar)/(uFar+uNear - z*(uFar-uNear)); }
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        vec4 N(vec2 uv){ vec4 t = texture2D(tNormal, uv); return vec4(t.xyz*2.0-1.0, t.a); }
        float Z(vec2 uv){ return lin(texture2D(tDepth, uv).r); }
        void main(){
          float k = max(1.0, uRes.y/820.0) * 1.2;
          vec2 uv = vUv;
          float d0 = texture2D(tDepth, uv).r;
          float z0 = lin(d0);
          vec4 n0 = N(uv);
          bool bg = d0 > 0.99999;

          // edges, sampled on a small ring and blended → anti-aliased, stable lines
          // depth test uses 1/z, which is exactly linear across any flat surface in screen space,
          // so floors seen at grazing angles no longer produce flickering false edges.
          float iz0 = 1.0 / z0;
          float line = 0.0;
          for (int i = 0; i < 2; i++) {
            vec2 px = (float(i) * 0.6 + 0.8) * k / uRes;
            float il = 1.0/Z(uv-vec2(px.x,0.)), ir = 1.0/Z(uv+vec2(px.x,0.)), id = 1.0/Z(uv-vec2(0.,px.y)), iu = 1.0/Z(uv+vec2(0.,px.y));
            float lap = (abs(il+ir-2.0*iz0) + abs(iu+id-2.0*iz0)) / iz0;
            float de = smoothstep(0.02, 0.06, lap);
            float nd = min(min(dot(n0.xyz, N(uv+vec2(px.x,0.)).xyz), dot(n0.xyz, N(uv-vec2(px.x,0.)).xyz)),
                           min(dot(n0.xyz, N(uv+vec2(0.,px.y)).xyz), dot(n0.xyz, N(uv-vec2(0.,px.y)).xyz)));
            float ne = smoothstep(0.9, 0.65, nd);
            line = max(line, max(de, ne) * (i == 0 ? 1.0 : 0.85));
          }
          line = smoothstep(0.1, 0.6, line);
          line *= 1.0 - 0.6 * smoothstep(45.0, 140.0, z0);   // distant detail softens instead of sparkling
          if (bg) line = 0.0;
          bool isItem = n0.w > 0.25 && n0.w < 0.75;

          vec3 nw = normalize(uCam * n0.xyz);
          float s = dot(nw, normalize(vec3(-0.4, 0.82, 0.45)));
          float tone = mix(0.87, 1.0, smoothstep(-0.75, 0.35, s));
          if (isItem || bg) tone = 1.0;

          vec3 col = texture2D(tColor, vUv).rgb;
          vec3 cs = pow(clamp(col, 0.0, 1.0), vec3(1.0/2.2));
          vec3 paper = vec3(0.985, 0.978, 0.962);
          vec3 ink = vec3(0.07, 0.07, 0.08);
          float lr = 1.0;
          vec3 day = mix(mix(paper, paper * tone * cs, lr), ink, line * lr);
          // night: navy paper, chalky lines
          float cl = dot(cs, vec3(0.299,0.587,0.114));
          vec3 nPaper = vec3(0.075, 0.09, 0.16) * (0.75 + 0.25*tone);
          vec3 nInk = vec3(0.80, 0.84, 0.93);
          vec3 night = mix(mix(nPaper, mix(nInk*0.7, nPaper, cl), lr), nInk, line * lr);
          vec3 sketch = mix(day, night, uNight);

          vec3 c = col * 1.1 * (1.0 - 0.62*uNight); c = (c*(2.51*c+0.03))/(c*(2.43*c+0.59)+0.14); c = pow(clamp(c,0.0,1.0), vec3(1.0/2.2));
          c = mix(c, c * vec3(0.7, 0.8, 1.15), uNight * 0.6);
          vec3 colour = mix(c, ink, line * 0.28);
          gl_FragColor = vec4(mix(sketch, colour, uMix), 1.0);
        }`,
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat);
    this.quad.frustumCulled = false;
  }

  setSize(w: number, h: number) {
    this.color.setSize(w, h);
    this.normal.setSize(w, h);
    this.mat.uniforms.uRes.value.set(w, h);
  }

  private itemMat(src: THREE.MeshStandardMaterial) {
    let m = src.userData.normalMat as THREE.ShaderMaterial | undefined;
    if (!m) {
      m = new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: { map: { value: src.map } },
        vertexShader: NV,
        fragmentShader: "uniform sampler2D map; varying vec3 vN; varying vec2 vUv; void main(){ if (texture2D(map, vUv).a < 0.5) discard; vec3 n = gl_FrontFacing ? vN : -vN; gl_FragColor = vec4(normalize(n)*0.5+0.5, 0.5); }",
      });
      src.userData.normalMat = m;
    }
    m.uniforms.map.value = src.map;
    return m;
  }

  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, mix: number, night = 0, reveal = 1, fx?: THREE.Points) {
    const r = this.renderer;
    const u = this.mat.uniforms;
    u.uNight.value = night;
    u.uReveal.value = reveal;
    u.uNear.value = camera.near;
    u.uFar.value = camera.far;
    u.uMix.value = mix;
    u.uCam.value.setFromMatrix4(camera.matrixWorld);

    r.setRenderTarget(this.color);
    r.render(scene, camera);

    const hidden: THREE.Object3D[] = [];
    const swapped: [THREE.Mesh, THREE.Material | THREE.Material[]][] = [];
    scene.traverse((o) => {
      const a = o as THREE.Object3D & { isSprite?: boolean; isPoints?: boolean; isLine?: boolean; isMesh?: boolean };
      if (!o.visible) return;
      if (a.isSprite || a.isPoints || a.isLine || o.userData.noInk) { o.visible = false; hidden.push(o); return; }
      if (a.isMesh) {
        const mesh = o as THREE.Mesh;
        swapped.push([mesh, mesh.material]);
        mesh.material = o.userData.item ? this.itemMat(mesh.material as THREE.MeshStandardMaterial) : this.solid;
      }
    });
    const bg = scene.background;
    scene.background = null;
    r.setRenderTarget(this.normal);
    r.setClearColor(0x8080ff, 0);
    r.clear();
    r.render(scene, camera);
    scene.background = bg;
    swapped.forEach(([m, mat]) => (m.material = mat));
    hidden.forEach((o) => (o.visible = true));

    r.setRenderTarget(null);
    r.render(this.quad as unknown as THREE.Scene, this.cam);

    // depth-tested night glows / stars / fireflies on top
    if (fx && (fx.material as THREE.ShaderMaterial).uniforms.uNight.value > 0.001) {
      const fu = (fx.material as THREE.ShaderMaterial).uniforms;
      fu.tDepth.value = this.normal.depthTexture;
      fu.uRes.value.copy(u.uRes.value);
      fu.uScale.value = u.uRes.value.y / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
      const ac = r.autoClear;
      r.autoClear = false;
      r.render(fx as unknown as THREE.Scene, camera);
      r.autoClear = ac;
    }
  }

  dispose() {
    this.color.dispose();
    this.normal.dispose();
    this.mat.dispose();
    this.solid.dispose();
  }
}
