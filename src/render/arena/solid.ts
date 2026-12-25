import * as THREE from 'three';
import { COMMON_GLSL, type Shared } from './shell.ts';

// One cheap shader for everything outside the glass. aux.x picks the surface:
// 0 plain, 1 building with windows (y lit share, z seed, w window size), 2 glowing (y power, z blink speed, w phase),
// 3 stadium concrete/seats (gets light from the pitch), 4 terrain that catches snow or dust on top (y amount), 5 glowing edge lines,
// 6 dark rock with lava (y strength, zw middle), 7 unused, 8 soft things that sway (y reach, z phase), 9 lit through or floodlit (y how much),
// 10 layered desert rock (y floodlit, z seed)
export function solidMaterial(shared: Shared, windows: THREE.Vector3[], snowCol: THREE.Vector3, defines: Record<string, number> = {}): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, uWin: { value: windows }, uCap: { value: snowCol } }, vertexColors: true, defines,
    vertexShader: `uniform float uTime; attribute vec4 aux; varying vec3 vW,vN,vC; varying vec4 vX; varying vec2 vU;
      void main(){ vX=aux; vC=color; vU=uv; vec4 p=vec4(position,1.); vec3 n=normal;
      if(aux.x>7.5&&aux.x<8.5){ float k=uv.y; p.xz+=vec2(sin(uTime*.8+aux.z+k*2.2),cos(uTime*.63+aux.z*1.7+k*1.8))*aux.y*k*k; }
      #ifdef SWIM
      { float k=smoothstep(8.,-20.,p.x), w=sin(uTime*1.3+p.x*.13)*k*float(AMP); if(SWIM==1) p.y+=w; else p.z+=w; }
      #endif
      #ifdef USE_INSTANCING
        p=instanceMatrix*p; n=mat3(instanceMatrix)*n;
      #endif
      vec4 w=modelMatrix*p; vW=w.xyz; vN=normalize(mat3(modelMatrix)*n); gl_Position=projectionMatrix*viewMatrix*w; }`,
    fragmentShader: `${COMMON_GLSL} uniform vec3 uHaze,uHazeSun,uWin[3],uCap; uniform float uHazeDist; uniform sampler2D uNoise; const float RIV=1.9099; varying vec3 vW,vN,vC; varying vec4 vX; varying vec2 vU;
      float hh(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      void main(){ vec3 N=normalize(vN); vec3 c=vC; vec3 em=vec3(0.); float k=vX.x;
        vec3 V=normalize(cameraPosition-vW);
        if(k>3.5&&k<4.5){ if(vX.z>.5){ // big ground: crisp facets, with snow or sand settling wherever a facet is flat enough
            vec3 fn=normalize(cross(dFdx(vW),dFdy(vW))); if(dot(fn,V)<0.) fn=-fn; vec4 dt=texture2D(uNoise,vW.xz*.028+vW.y*.01)-.5, d5=texture2D(uNoise,vec2(vW.x+vW.z,vW.y*1.7)*.009)-.5; fn=normalize(fn+vec3(dt.g,0.,d5.g)*.9*smoothstep(20.,90.,vW.y)); N=normalize(mix(N,fn,.75)); c*=1.+d5.r*.7; vec2 q=vW.xz*.011; float nn=texture2D(uNoise,q).g-.5+(texture2D(uNoise,vec2(vW.y*.03,q.x*.35)).g-.5)*.7; c*=.86+.3*texture2D(uNoise,vec2(vW.y*.022,q.x*.2)).g; c=mix(c,uCap,smoothstep(.0,.05,N.y-vX.y+nn*.26+smoothstep(50.,190.,vW.y)*.17)); em+=c*vec3(1.,.50,.42)*smoothstep(70.,230.,vW.y)*(.10+.55*max(dot(fn,normalize(vec3(uSun.x,.5,uSun.z))),0.)+.22*max(dot(fn,normalize(vec3(-.8,.45,.3))),0.)); }
          else c=mix(c,uCap,smoothstep(.55,.75,N.y+(vX.y-.5))*step(.01,vX.y)); }
        if(k>9.5){ // layered desert rock: bands of colour, ledges in shadow, dark streaks running down
          vec3 fn=normalize(cross(dFdx(vW),dFdy(vW))); if(dot(fn,V)<0.) fn=-fn; float al=vW.x*.7+vW.z*.7; float wb=(texture2D(uNoise,vW.xz*.004).g-.5)*9.; float h=(vW.y+wb+vX.z*3.)*.135; float id=floor(h), fr=fract(h), r1=hh(vec2(id,vX.z)), r2=hh(vec2(floor(h*3.7),vX.z+4.)); float px=fwidth(h);
          vec3 band=mix(vec3(.40,.095,.045),mix(vec3(.72,.27,.11),vec3(.90,.60,.34),step(.62,r1)),smoothstep(.12,.45,r1)); band*=mix(1.,.80+.40*r2,clamp(1.2-px*5.,0.,1.)); c=mix(c,band,.80*smoothstep(.80,.45,fn.y));
          float ledge=smoothstep(.80,.97,fr)*(1.-smoothstep(.97,1.,fr)); c*=1.-.50*ledge*clamp(1.3-px*3.,0.,1.); float st=texture2D(uNoise,vec2(al*.022,vW.y*.0022+id*.13)).r; c*=.72+.56*st; c*=mix(.70,1.12,smoothstep(-20.,70.,vW.y)); N=normalize(mix(N,fn,.6)+vec3((st-.5)*.5,0.,(st-.5)*-.4)); }
        vec3 light=uSunCol*2.4*max(dot(N,uSun),0.)+uKeyCol*.30*max(dot(N,uKey),0.)+mix(uAmbDn,uAmbUp,N.y*.5+.5)*.55;
        if(k>2.5&&k<3.5){ vec3 toC=normalize(vec3(-vW.x,-vW.y*.2+2.,-vW.z)); light+=vec3(.9,.92,1.)*.55*max(dot(N,toC)*.6+.4,0.)*vX.y+team(vW.z)*.22*smoothstep(.1,.7,abs(vW.z)/uDim.y); }
        #ifdef CAUST
        { vec2 q=vW.xz+uKey.xz*vW.y*.5; float a1=texture2D(uNoise,q*.017+uTime*vec2(.008,.005)).a, a2=texture2D(uNoise,q.yx*.023-uTime*vec2(.006,.009)).a; light*=.80+(exp(-a1*5.)+exp(-a2*5.)+exp(-(a1+a2)*3.5)*1.6)*.75*max(N.y,0.); }
        #endif
        if(k>8.5) light+=(uAmbUp*.42+uKeyCol*.24+uSunCol*.25*max(-dot(N,uSun),0.))*vX.y*(.75+.25*N.y); // soft things let light through; landmarks are floodlit
        vec3 colr=c*light;
        if(k>5.5&&k<6.5){ // dark rock with glowing rivers running down from the middle point in aux.zw
          vec2 q=vW.xz-vX.zw; float R=length(q); vec4 nn=texture2D(uNoise,vW.xz*.0065); vec3 fn=normalize(cross(dFdx(vW),dFdy(vW))); if(dot(fn,V)<0.) fn=-fn; colr=c*(.7+.6*texture2D(uNoise,vW.xz*.03).r)*(uSunCol*1.2*max(dot(fn,uSun),0.)+uKeyCol*.12*max(dot(fn,uKey),0.)+mix(uAmbDn*.8,uAmbUp*.5,fn.y*.5+.5)*.5);
          float az=atan(q.x,-q.y)*RIV+(nn.g-.5)*1.5+sin(R*.021)*.16; float id=floor(az); float hs=hh(vec2(id+40.,vX.z*.01+3.)); float dd=abs(fract(az)-.5+(hs-.5)*.5)*R/RIV; float wd=(3.+7.*hs)*step(.22,hs)*vX.y*(.7+.6*nn.r);
          float core=1.-smoothstep(wd*.45,wd,dd); float cr=texture2D(uNoise,vec2(az*.9,vW.y*.011+uTime*.012)).a; float halo=exp(-max(dd-wd,0.)*.10)*step(.01,wd); float heat=core*(.45+.75*exp(-cr*3.)); 
          em+=mix(vec3(.75,.055,.01),vec3(2.1,.95,.20),smoothstep(.35,1.15,heat))*core*(.55+heat)+vec3(.55,.07,.015)*halo*.42*vX.y; float ck=texture2D(uNoise,vW.xz*.012).a; em+=vec3(.9,.10,.02)*exp(-ck*26.)*smoothstep(.45,.75,nn.g)*.5*vX.y; }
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
