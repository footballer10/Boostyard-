import * as THREE from 'three';
import type { Shared } from './shell.ts';

const GOLD = 'vec3(1.,.62,.07)';
// Boost pads: glowing discs in the pitch, big ones with a floating orb. A pad that is recharging goes dark and its ring fills up.
export class Pads {
  group = new THREE.Group(); private st: Float32Array; private attr: THREE.InstancedBufferAttribute; private n: number; private big: boolean[];
  constructor(pads: { x: number; y: number; big: boolean }[], shared: Shared) {
    const n = (this.n = pads.length); this.big = pads.map((p) => p.big);
    const ia = new Float32Array(n * 3); this.st = new Float32Array(n * 2); pads.forEach((p, i) => { ia.set([-p.x * 0.01, -p.y * 0.01, p.big ? 1 : 0], i * 3); this.st[i * 2] = 1; });
    const pos = new THREE.InstancedBufferAttribute(ia, 3); this.attr = new THREE.InstancedBufferAttribute(this.st, 2); this.attr.setUsage(THREE.DynamicDrawUsage);
    const inst = (g: THREE.BufferGeometry, count = n) => { const q = new THREE.InstancedBufferGeometry(); q.index = g.index; for (const k of ['position', 'normal']) if (g.attributes[k]) q.setAttribute(k, g.attributes[k]); q.setAttribute('ia', pos); q.setAttribute('st', this.attr); q.instanceCount = count; return q; };
    const add = (name: string, g: THREE.BufferGeometry, vs: string, fs: string, o: Partial<THREE.ShaderMaterialParameters> = {}) => {
      const m = new THREE.Mesh(inst(g), new THREE.ShaderMaterial({ uniforms: { ...shared }, vertexShader: `uniform float uTime; attribute vec3 ia; attribute vec2 st; varying vec2 vS; varying float vB; varying vec3 vP,vN,vV; void main(){ vS=st; vB=ia.z; vec3 p=position,n=normal; ${vs} vN=n; vV=cameraPosition-p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`, fragmentShader: `uniform float uTime; varying vec2 vS; varying float vB; varying vec3 vP,vN,vV; void main(){ vec3 c=vec3(0.); float al=1.; ${fs} gl_FragColor=vec4(c,al); }`, ...o }));
      m.frustumCulled = false; m.name = name; this.group.add(m); return m;
    };
    const base = new THREE.LatheGeometry([[0.0, 0.045], [0.60, 0.045], [0.66, 0.085], [0.86, 0.085], [1.0, 0.0]].map((p) => new THREE.Vector2(p[0], p[1])).reverse(), 32);
    add('padbase', base, 'vP=position; float s=mix(.62,1.55,ia.z); p=vec3(p.x*s+ia.x,p.y*mix(1.,1.5,ia.z)+.004,p.z*s+ia.y);',
      `float r=length(vP.xz), a=atan(vP.x,vP.z)/6.28318+.5, on=vS.x, f=fwidth(r)+.004; vec3 V=normalize(vV); vec3 N=normalize(vN); float lit=.35+.65*max(N.y,0.);
       c=vec3(.035,.04,.06)*lit*2.; float rim=smoothstep(.66-f,.66+f,r)*(1.-smoothstep(.86-f,.86+f,r)); float full=step(.999,on);
       float core=1.-smoothstep(.50-f,.50+f,r); float ringB=smoothstep(.90-f,.90+f,r);
       vec3 g=${GOLD}; float notch=smoothstep(.02,.05,abs(fract(a*mix(6.,12.,vB))-.5)); c+=g*rim*notch*mix(.16+.9*step(a,on)*step(on,.998),2.1,full);
       float pulse=.85+.15*sin(uTime*3.); c+=full*(g*core*1.7*pulse+vec3(1.,.85,.5)*exp(-r*r*14.)*1.8)+g*vS.y*3.; c+=(1.-full)*core*vec3(.03,.028,.03); c+=g*ringB*.25*full;`);
    const card = new THREE.BufferGeometry(); card.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); card.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); card.setIndex([0, 1, 2, 0, 2, 3]);
    const blend = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor } as const;
    add('padglow', card, 'vP=position; float full=step(.999,st.x)+st.y; vec3 rt=normalize(vec3(viewMatrix[0][0],0.,viewMatrix[2][0])); p=vec3(ia.x,.05,ia.y)+rt*position.x*mix(.78,1.9,ia.z)*min(full,1.6)+vec3(0.,position.y*mix(.85,3.4,ia.z)*min(full,1.6),0.);',
      `float x=1.-vP.x*vP.x, y=1.-vP.y; float e=smoothstep(.0,.35,1.-abs(vP.x)); c=${GOLD}*(x*e*y*y*y*mix(.62,.42,vB)+exp(-vP.y*16.)*x*x*.5)*(1.+vS.y*3.);`, { ...blend });
    if (this.big.some(Boolean)) {
      const orb = new THREE.IcosahedronGeometry(0.46, 3), ring = new THREE.TorusGeometry(0.80, 0.045, 6, 36), op = [...orb.attributes.position.array], on = [...orb.attributes.normal.array], k = op.length / 3; op.push(...ring.attributes.position.array); on.push(...ring.attributes.normal.array);
      const ix: number[] = []; for (let i = 0; i < k; i++) ix.push(i); for (let i = 0; i < ring.index!.count; i++) ix.push(ring.index!.array[i] + k);
      const og = new THREE.BufferGeometry(); og.setAttribute('position', new THREE.Float32BufferAttribute(op, 3)); og.setAttribute('normal', new THREE.Float32BufferAttribute(on, 3)); og.setIndex(ix);
      add('padorb', og, 'vP=position; float full=ia.z*step(.999,st.x)*(1.+st.y*.8); float a=uTime*1.7+ia.x; if(length(position)>.6){ float t=.55; mat3 m=mat3(cos(a),0.,-sin(a),0.,1.,0.,sin(a),0.,cos(a))*mat3(1.,0.,0.,0.,cos(t),sin(t),0.,-sin(t),cos(t)); p=m*p; n=m*n; } p=p*full+vec3(ia.x,1.35+.12*sin(uTime*2.+ia.y),ia.y);',
        `vec3 N=normalize(vN),V=normalize(vV); float d=max(dot(N,V),0.); if(length(vP)>.6) c=vec3(1.,.80,.35)*1.8; else c=mix(${GOLD}*vec3(1.,.72,.6)*1.15,vec3(1.,.78,.26)*2.0,smoothstep(.15,.9,d))+vec3(1.)*pow(d,9.)*.9+vec3(1.)*pow(max(dot(reflect(-V,N),normalize(vec3(.3,.9,.2))),0.),24.)*1.5;`);
      add('padhalo', card, 'vP=position; float full=ia.z*step(.999,st.x); vec4 q=viewMatrix*vec4(ia.x,1.35+.12*sin(uTime*2.+ia.y),ia.y,1.); q.xy+=(position.xy-vec2(0.,.5))*vec2(1.,2.)*2.1*full; q=inverse(viewMatrix)*q; p=q.xyz;', `vec2 u=vec2(vP.x,vP.y*2.-1.); float g=max(1.-length(u),0.); c=${GOLD}*g*g*.75;`, { ...blend });
    }
  }
  update(left: ArrayLike<number>, dt: number) {
    const s = this.st; for (let i = 0; i < this.n; i++) { const l = left[i] ?? 0, was = s[i * 2], v = l <= 0 ? 1 : Math.min(0.98, Math.max(0, 1 - l / (this.big[i] ? 10 : 4))); if (v === 1 && was < 1) s[i * 2 + 1] = 1; else s[i * 2 + 1] = Math.max(0, s[i * 2 + 1] - dt * 2.5); s[i * 2] = v; }
    this.attr.needsUpdate = true;
  }
}
