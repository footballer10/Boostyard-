import * as THREE from 'three';
import { COMMON_GLSL, type Shared } from './shell.ts';

// One cheap shader for everything outside the glass. aux.x picks the surface:
// 0 plain, 1 building with windows (y lit share, z seed, w window size), 2 glowing (y power, z blink speed, w phase),
// 3 stadium concrete/seats (gets light from the pitch), 4 terrain that catches snow or dust on top (y amount), 5 glowing edge lines
export function solidMaterial(shared: Shared, windows: THREE.Vector3[], snowCol: THREE.Vector3): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, uWin: { value: windows }, uCap: { value: snowCol } }, vertexColors: true,
    vertexShader: `attribute vec4 aux; varying vec3 vW,vN,vC; varying vec4 vX; varying vec2 vU;
      void main(){ vX=aux; vC=color; vU=uv; vec4 p=vec4(position,1.); vec3 n=normal;
      #ifdef USE_INSTANCING
        p=instanceMatrix*p; n=mat3(instanceMatrix)*n;
      #endif
      vec4 w=modelMatrix*p; vW=w.xyz; vN=normalize(mat3(modelMatrix)*n); gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `${COMMON_GLSL} uniform vec3 uHaze,uHazeSun,uWin[3],uCap; uniform float uHazeDist; uniform sampler2D uNoise; varying vec3 vW,vN,vC; varying vec4 vX; varying vec2 vU;
      float hh(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      void main(){ vec3 N=normalize(vN); vec3 c=vC; vec3 em=vec3(0.); float k=vX.x;
        vec3 V=normalize(cameraPosition-vW);
        if(k>3.5&&k<4.5){ if(vX.z>.5){ // big ground: crisp facets, with snow or sand settling wherever a facet is flat enough
            vec3 fn=normalize(cross(dFdx(vW),dFdy(vW))); if(dot(fn,V)<0.) fn=-fn; N=normalize(mix(N,fn,.75)); vec2 q=vW.xz*.011; float nn=texture2D(uNoise,q).g-.5+(texture2D(uNoise,vec2(vW.y*.03,q.x*.35)).g-.5)*.7; c*=.86+.3*texture2D(uNoise,vec2(vW.y*.022,q.x*.2)).g; c=mix(c,uCap,smoothstep(.0,.05,N.y-vX.y+nn*.26+smoothstep(50.,190.,vW.y)*.17)); }
          else c=mix(c,uCap,smoothstep(.55,.75,N.y+(vX.y-.5))*step(.01,vX.y)); }
        vec3 light=uSunCol*2.4*max(dot(N,uSun),0.)+uKeyCol*.30*max(dot(N,uKey),0.)+mix(uAmbDn,uAmbUp,N.y*.5+.5)*.55;
        if(k>2.5&&k<3.5){ vec3 toC=normalize(vec3(-vW.x,-vW.y*.2+2.,-vW.z)); light+=vec3(.9,.92,1.)*.55*max(dot(N,toC)*.6+.4,0.)*vX.y+team(vW.z)*.22*smoothstep(.1,.7,abs(vW.z)/uDim.y); }
        vec3 colr=c*light;
        if(k>.5&&k<1.5){ float ws=vX.w; vec2 g=vU/vec2(ws*1.1,ws); vec2 id=floor(g),f=fract(g); vec2 fw=fwidth(g); vec2 e=smoothstep(vec2(.16),vec2(.16)+fw+.02,f)*(1.-smoothstep(vec2(.80)-fw,vec2(.80),f)); float m=e.x*e.y; float fade=clamp(1.35-max(fw.x,fw.y)*2.6,0.,1.); 
          float r=hh(id+vX.z*17.3), r2=hh(id*1.7+vX.z*5.1+3.); float grp=hh(vec2(floor(id.x/3.),id.y)+vX.z); float on=step(1.-vX.y,mix(r,grp,.5)); vec3 wc=r2<.6?uWin[0]:(r2<.85?uWin[1]:uWin[2]);
          vec3 glassc=mix(uHaze,uHazeSun,pow(max(dot(reflect(-V,N),uSun),0.),6.))*.32; colr=mix(colr,mix(glassc,glassc*.4,.5),m*fade*.8);
          em+=wc*mix(vX.y*.30,on*m,fade)*(.25+.9*r*r)*mix(1.,.55,smoothstep(120.,500.,length(vW.xz))); }
        if(k>1.5&&k<2.5){ float b=vX.z>0.?smoothstep(.55,.95,sin(uTime*vX.z+vX.w)*.5+.5):1.; colr=vC*.05; em=vC*vX.y*(b*.95+.05); }
        float d=length(vW.xz); float hz=1.-exp(-max(d-90.,0.)/uHazeDist*1.4); hz*=mix(1.,.55,smoothstep(0.,160.,vW.y)); vec3 dir=normalize(vW-cameraPosition); float ts=pow(max(dot(normalize(dir.xz),normalize(uSun.xz))*.5+.5,0.),6.);
        colr=mix(colr+em,mix(uHaze,uHazeSun,ts),clamp(hz,0.,1.)*.92)+em*hz*.3;
        gl_FragColor=vec4(colr,1.); }`,
  });
}
