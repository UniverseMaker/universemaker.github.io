/* FLAGSHIP V4: 렌더 엔진 (classic script, three는 index.html 인라인 module이 넘겨 줌)
   GPGPU 입자(위치 텍스처 1장) + 장별 3D 장치(도시, 유리판, 책) + 후처리(bloom, 빛줄기, 줌 블러, 색수차, 유체 왜곡, 그레인, 비네트, ACES) */
window.FL_boot = function (L) {
  'use strict';
  var THREE = L.THREE, FL = window.FL, SH = window.FL_SHAPES, GY = SH.GY;
  var mobile = FL.mobile, rm = FL.rm;
  var SIZE = mobile ? 256 : 512, N = SIZE * SIZE;
  var canvas = document.getElementById('gl');
  var renderer = new THREE.WebGLRenderer({ canvas: canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
  var maxDpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 1.75), dpr = maxDpr;
  renderer.setPixelRatio(dpr); renderer.setClearColor(0x05060a, 1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
  renderer.info.autoReset = false; renderer.debug.checkShaderErrors = /[?&]debug/.test(location.search);
  var W = innerWidth, H = innerHeight;
  var scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(38, W / H, .1, 200);
  try { var pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new L.RoomEnvironment(), .04).texture; scene.environmentIntensity = .55; } catch (e) { }

  /* ---------- 형상 텍스처 ---------- */
  var TEX = {};
  function shape(name) {
    if (TEX[name]) return TEX[name];
    var w = SH.gen[name](N), ft = mobile ? THREE.HalfFloatType : THREE.FloatType;
    function tx(arr) { var data = arr; if (mobile) { data = new Uint16Array(arr.length); for (var i = 0; i < arr.length; i++) data[i] = THREE.DataUtils.toHalfFloat(arr[i]); } var t = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat, ft); t.needsUpdate = true; return t; }
    return (TEX[name] = { pos: tx(w.pos), col: tx(w.col), raw: w.pos });
  }
  shape('galaxy'); shape('hero');
  var pending = SH.order.slice(1);
  (function next() { if (!pending.length) return; var n = pending.shift(); setTimeout(function () { shape(n); next(); }, 220); })();
  FL.reshapeEnd = function () { if (TEX.end) { TEX.end.pos.dispose(); TEX.end.col.dispose(); delete TEX.end; } };

  /* ---------- GPGPU 시뮬레이션 ---------- */
  var gpu = new L.GPUComputationRenderer(SIZE, SIZE, renderer);
  if (mobile) gpu.setDataType(THREE.HalfFloatType);
  var t0 = gpu.createTexture(), q; t0.image.data.set(TEX.galaxy.raw); for (q = 0; q < N; q++) { t0.image.data[q * 4] *= .02; t0.image.data[q * 4 + 1] *= .02; t0.image.data[q * 4 + 2] *= .02; t0.image.data[q * 4 + 3] = 0; }
  var simFS = [
    'uniform sampler2D tA,tB; uniform float uMix,uTime,uDt,uStiff,uGA,uGB,uMouseF,uKick; uniform int uStyle; uniform vec3 uRayO,uRayD; uniform vec3 uGrp[4];',
    'float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}',
    'vec3 nz(vec3 p){return vec3(sin(p.y*1.7+uTime*.6)+sin(p.z*2.3-uTime*.4),sin(p.z*1.9+uTime*.5)+sin(p.x*2.1+uTime*.3),sin(p.x*1.5-uTime*.45)+sin(p.y*2.5+uTime*.35))*.5;}',
    'void main(){ vec2 uv=gl_FragCoord.xy/resolution.xy; vec4 P=texture2D(texP,uv); vec4 a=texture2D(tA,uv), b=texture2D(tB,uv);',
    ' float h=hash(uv), h2=hash(uv+3.7), h3=hash(uv+9.1);',
    ' float ga=floor(a.w), gb=floor(b.w), amA=fract(a.w), amB=fract(b.w);',
    ' vec3 pa=a.xyz+uGA*uGrp[int(clamp(ga,0.,3.))], pb=b.xyz+uGB*uGrp[int(clamp(gb,0.,3.))];',
    ' float d=h;',
    ' if(uStyle==1) d=clamp(length(pa.xz)/7.,0.,1.); else if(uStyle==2) d=clamp((3.5-pa.y)/7.,0.,1.); else if(uStyle==3) d=clamp((pa.x+7.)/14.,0.,1.); else if(uStyle==5) d=clamp(length(pa.xy)/6.,0.,1.);',
    ' d=mix(d,h,.35);',
    ' float k=smoothstep(d*.55,d*.55+.45,uMix), bell=sin(3.14159*k);',
    ' vec3 t=mix(pa,pb,k); float mv=clamp(length(pb-pa)*3.,0.,1.); bell*=mv;',
    ' vec3 rd=normalize(vec3(h-.5,h2-.5,h3-.5)+1e-4);',
    ' if(uStyle==0) t+=rd*bell*(2.2+3.2*h2);',
    ' else if(uStyle==1){ float an=bell*(1.8+h*1.6); float c=cos(an),s=sin(an); t.xz=mat2(c,-s,s,c)*t.xz; t.y+=bell*(h2-.5)*3.; }',
    ' else if(uStyle==2){ t.y+=bell*(2.5*h2-1.)*2.; t.xz+=rd.xz*bell*1.6; t.xz*=1.+bell*.5; }',
    ' else if(uStyle==3){ t.z+=bell*(4.*h2+.5); t.y+=sin(t.x*1.5+uTime*2.)*bell*.8; }',
    ' else if(uStyle==4){ t=mix(t,rd*(.1+.5*h2*h2),bell*.94); }',
    ' else if(uStyle==5){ t.z+=bell*(h2*12.-1.); t.xy*=1.+bell*.9; }',
    ' else if(uStyle==6){ float an=bell*5.*(.4+h)+t.y*1.2; float r=1.2+2.4*h2; t=mix(t,vec3(cos(an)*r,t.y*1.3,sin(an)*r),bell*.85); }',
    ' float am=mix(amA,amB,k);',
    ' t+=nz(t*1.3+h*6.)*(am*.42+bell*.22+uKick*.1*h2);',
    ' vec3 w=t-uRayO; float tt=dot(w,uRayD); vec3 df=t-(uRayO+uRayD*tt); float dl=length(df)+1e-3; vec3 dn=df/dl;',
    ' t+=(dn*.85+cross(uRayD,dn)*.55)*uMouseF*exp(-dl*dl*1.5);',
    ' float st=1.-exp(-uDt*uStiff*(.4+h*1.2));',
    ' vec3 p=P.xyz+(t-P.xyz)*st;',
    ' gl_FragColor=vec4(p,k); }'].join('\n');
  var vP = gpu.addVariable('texP', simFS, t0); gpu.setVariableDependencies(vP, [vP]);
  var grp = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  var SU = vP.material.uniforms;
  SU.tA = { value: TEX.galaxy.pos }; SU.tB = { value: TEX.hero.pos }; SU.uMix = { value: 0 }; SU.uTime = { value: 0 }; SU.uDt = { value: .016 }; SU.uStiff = { value: 5 };
  SU.uGA = { value: 0 }; SU.uGB = { value: 0 }; SU.uMouseF = { value: 0 }; SU.uKick = { value: 0 }; SU.uStyle = { value: 0 }; SU.uRayO = { value: new THREE.Vector3(0, 0, 50) }; SU.uRayD = { value: new THREE.Vector3(0, 0, -1) }; SU.uGrp = { value: grp };
  var err = gpu.init(); if (err) throw new Error(err);

  /* ---------- 입자 렌더 ---------- */
  var refs = new Float32Array(N * 2), order = new Uint32Array(N), i, j;
  for (i = 0; i < N; i++) order[i] = i;
  var sr = 12345; for (i = N - 1; i > 0; i--) { sr = (sr * 1664525 + 1013904223) >>> 0; j = sr % (i + 1); var tmp = order[i]; order[i] = order[j]; order[j] = tmp; }
  for (i = 0; i < N; i++) { var id = order[i]; refs[i * 2] = ((id % SIZE) + .5) / SIZE; refs[i * 2 + 1] = (Math.floor(id / SIZE) + .5) / SIZE; }
  var pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); pg.setAttribute('ref', new THREE.BufferAttribute(refs, 2));
  var PU = { tP: { value: null }, tCA: { value: TEX.galaxy.col }, tCB: { value: TEX.hero.col }, uTime: { value: 0 }, uSize: { value: 1 }, uPR: { value: 1 }, uFocus: { value: 11 }, uDof: { value: .4 }, uRevA: { value: 1 }, uRevB: { value: .35 }, uGainA: { value: 1 }, uGainB: { value: 1 }, uAlpha: { value: 1 }, uH: { value: H } };
  var pmat = new THREE.ShaderMaterial({
    uniforms: PU, transparent: true, depthWrite: false, depthTest: true, blending: THREE.AdditiveBlending,
    vertexShader: [
      'uniform sampler2D tP,tCA,tCB; uniform float uTime,uSize,uPR,uFocus,uDof,uRevA,uRevB,uGainA,uGainB,uAlpha,uH; attribute vec2 ref; varying vec3 vC; varying float vA,vB;',
      'float hash(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}',
      'void main(){ vec4 P=texture2D(tP,ref); vec4 ca=texture2D(tCA,ref), cb=texture2D(tCB,ref); float k=P.w; float h=hash(ref);',
      ' vec3 c=mix(ca.rgb*uGainA,cb.rgb*uGainB,k);',
      ' float va=1.-smoothstep(uRevA,uRevA+.025,ca.a), vb=1.-smoothstep(uRevB,uRevB+.025,cb.a); float vis=mix(va,vb,k);',
      ' float ph=mix(ca.a,cb.a,step(.5,k)); float pu=ph>.0005?pow(max(0.,sin(6.2832*(ph*22.-uTime*.3))),14.):0.;',
      ' float sp=step(.994,h);',
      ' c*=1.+pu*3.2+sp*2.5;',
      ' vec4 mv=modelViewMatrix*vec4(P.xyz,1.); float dist=max(.2,-mv.z);',
      ' float base=uSize*uPR*(.7+h*.9+pu*.9+sp*1.4)*uH/900.*11./dist;',
      ' float coc=abs(dist-uFocus)*uDof*uPR*uH/900.*11./dist;',
      ' float s=base+coc; vB=clamp(coc/max(s,.001),0.,1.);',
      ' vA=vis*uAlpha*(base*base)/(s*s)*min(1.,base*base+.25); vA*=smoothstep(.3,1.2,dist);',
      ' vC=c; gl_PointSize=clamp(s,1.,90.); gl_Position=projectionMatrix*mv; if(vis<.003) gl_Position=vec4(2.,2.,2.,1.); }'].join('\n'),
    fragmentShader: [
      'varying vec3 vC; varying float vA,vB;',
      'void main(){ float d=length(gl_PointCoord-.5)*2.; float core=1.-smoothstep(0.,1.,d); float disc=(1.-smoothstep(.82,1.,d))*(.75+.45*smoothstep(.55,.95,d));',
      ' float a=mix(core*core*1.6,disc,vB)*vA; if(a<.002) discard; gl_FragColor=vec4(vC,a); }'].join('\n')
  });
  var points = new THREE.Points(pg, pmat); points.frustumCulled = false; points.renderOrder = 5; scene.add(points);

  /* ---------- 배경 성운 (불투명: 유리 굴절 대상) ---------- */
  var BU = { uTime: { value: 0 }, uC1: { value: new THREE.Color(0x0a0d2a) }, uC2: { value: new THREE.Color(0x1a1040) }, uOff: { value: new THREE.Vector2() }, uAsp: { value: W / H }, uInt: { value: 1 } };
  var bgGeo = new THREE.BufferGeometry(); bgGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  var bg = new THREE.Mesh(bgGeo, new THREE.ShaderMaterial({
    uniforms: BU, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,.9999,1.); }',
    fragmentShader: [
      'uniform float uTime,uAsp,uInt; uniform vec3 uC1,uC2; uniform vec2 uOff; varying vec2 vUv;',
      'float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}',
      'float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x),mix(h21(i+vec2(0.,1.)),h21(i+1.),f.x),f.y);}',
      'float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n2(p);p=p*2.03+7.1;a*=.5;}return s;}',
      'void main(){ vec2 p=(vUv-.5)*vec2(uAsp,1.)*2.+uOff; float f=fbm(p*1.1+vec2(uTime*.012,0.)+fbm(p*1.7-uTime*.02)*1.2);',
      ' vec3 c=mix(uC1,uC2,smoothstep(.25,.8,f))*(.25+f*f*1.5); c+=uC2*pow(max(0.,fbm(p*.6+3.)-.45),2.)*2.;',
      ' vec2 g=floor(p*90.), fr=fract(p*90.)-.5; float st=h21(g); float tw=.6+.4*sin(uTime*(1.+st*3.)+st*40.); c+=vec3(.7,.8,1.)*step(.985,st)*smoothstep(.25,.0,length(fr))*tw*.55;',
      ' gl_FragColor=vec4(c*uInt,1.); }'].join('\n')
  }));
  bg.frustumCulled = false; bg.renderOrder = -10; scene.add(bg);

  /* ---------- 라벨 스프라이트 ---------- */
  function label(text, color, hgt) {
    var cv = document.createElement('canvas'), g = cv.getContext('2d'), font = '600 56px Pretendard, "Noto Sans KR", sans-serif';
    g.font = font; var tw = Math.ceil(g.measureText(text).width) + 28; cv.width = tw; cv.height = 80; g = cv.getContext('2d'); g.font = font; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 9; g.strokeStyle = 'rgba(3,5,12,.82)'; g.strokeText(text, 14, 42); g.fillStyle = color || '#dfe4ff'; g.fillText(text, 14, 42);
    var t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    var s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, opacity: 0 })); s.scale.set(hgt * .8 * tw / 80, hgt * .8, 1); s.renderOrder = 20; return s;
  }
  var G = []; for (i = 0; i < 10; i++) { G[i] = new THREE.Group(); G[i].visible = false; scene.add(G[i]); G[i].userData.labels = []; }
  function addL(ci, text, p, color, hgt, rv) { var s = label(text, color, hgt || .34); s.position.set(p[0], p[1], p[2]); s.userData.rv = rv || 0; G[ci].add(s); G[ci].userData.labels.push(s); return s; }

  /* ---------- 도시 (장 1~3 공유) ---------- */
  var cityG = new THREE.Group(); cityG.visible = false; scene.add(cityG);
  var CU = { uTime: { value: 0 }, uRise: { value: 0 }, uScanR: { value: 0 }, uScanI: { value: 0 }, uHaz: { value: 0 }, uSites: { value: SH.SITES.map(function (s) { return new THREE.Vector3(s[0], s[1], s[2]); }) }, uGeo: { value: 0 } };
  var cityCommon = [
    'uniform float uTime,uScanR,uScanI,uHaz,uGeo; uniform vec3 uSites[3];',
    'float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}',
    'vec3 fx(vec3 wp){ float r=length(wp.xz); vec3 c=vec3(.25,.35,1.)*exp(-pow((r-uScanR)*2.6,2.))*uScanI;',
    ' for(int i=0;i<3;i++){ float d=length(wp.xz-uSites[i].xz); float rp=pow(max(0.,sin(d*5.5-uTime*3.2)),6.)*exp(-d*.75); c+=vec3(1.,.22,.12)*rp*uHaz*1.4+vec3(1.,.2,.1)*exp(-d*d*.9)*uHaz*.35; }',
    ' return c; }'].join('\n');
  var bm = new THREE.ShaderMaterial({
    uniforms: CU,
    vertexShader: ['uniform float uRise; varying vec3 vW,vL,vS,vN; varying float vR;',
      'void main(){ vec3 sc=vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz)); vec3 ip=instanceMatrix[3].xyz; float d=clamp(length(ip.xz)/6.5,0.,1.);',
      ' float rise=smoothstep(d*.6,d*.6+.4,uRise); rise=rise*(1.+.25*sin(rise*3.14159)); vec3 p=position; p.y*=rise; vec4 wp=modelMatrix*instanceMatrix*vec4(p,1.); vW=wp.xyz; vL=position; vS=sc; vN=normal; vR=rise; gl_Position=projectionMatrix*viewMatrix*wp; }'].join('\n'),
    fragmentShader: [cityCommon, 'varying vec3 vW,vL,vS,vN; varying float vR;',
      'void main(){ vec3 c=vec3(.010,.013,.03); float top=step(.5,vN.y);',
      ' vec2 uv=abs(vN.x)>.5?vec2(vL.z*vS.z,vL.y*vS.y):vec2(vL.x*vS.x,vL.y*vS.y); vec2 cell=floor(uv/vec2(.055,.075)); vec2 f=fract(uv/vec2(.055,.075));',
      ' float lit=step(.8,h21(cell+floor(vW.xz*3.)))*step(.2,f.x)*step(f.x,.8)*step(.25,f.y)*step(f.y,.8)*(1.-top);',
      ' c+=mix(vec3(1.,.75,.45),vec3(.5,.65,1.),step(.7,h21(cell.yx+3.)))*lit*.5*(.7+.3*sin(uTime*.7+h21(cell)*30.));',
      ' vec2 e=min(abs(vL.xz+.5),abs(vL.xz-.5))*vS.xz; float edge=top*(1.-smoothstep(.0,.02,min(e.x,e.y))); c+=vec3(.2,.26,.8)*edge*.7;',
      ' c+=fx(vW)*(.35+.65*top+lit); c+=vec3(.5,.3,1.)*uGeo*edge*.5;',
      ' c*=smoothstep(0.,.25,vR); gl_FragColor=vec4(c,1.); }'].join('\n')
  });
  var bgeo = new THREE.BoxGeometry(1, 1, 1); bgeo.translate(0, .5, 0);
  var bmesh = new THREE.InstancedMesh(bgeo, bm, SH.CITY.length), mtx = new THREE.Matrix4();
  SH.CITY.forEach(function (b, k) { mtx.makeScale(b.w, b.h, b.d); mtx.setPosition(b.x, GY, b.z); bmesh.setMatrixAt(k, mtx); });
  bmesh.frustumCulled = false; cityG.add(bmesh);
  var ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShaderMaterial({
    uniforms: CU, transparent: true, depthWrite: false,
    vertexShader: 'varying vec3 vW; void main(){ vec4 wp=modelMatrix*vec4(position,1.); vW=wp.xyz; gl_Position=projectionMatrix*viewMatrix*wp; }',
    fragmentShader: [cityCommon, 'uniform float uRise; varying vec3 vW;',
      'void main(){ float r=length(vW.xz); vec2 g=abs(fract(vW.xz/' + SH.GS.toFixed(5) + ')-.5); float ln=1.-smoothstep(.0,.035,min(g.x,g.y));',
      ' vec3 c=vec3(.10,.13,.42)*ln*.55; float rv=abs(vW.z-(sin(vW.x*.6)*1.2+1.9)); c+=vec3(.08,.3,.5)*(1.-smoothstep(.1,.36,rv))*(.6+.4*sin(vW.x*8.-uTime*1.5));',
      ' c+=fx(vW); float a=(1.-smoothstep(5.5,9.5,r))*uRise; gl_FragColor=vec4(c*a,a*.9); }'].join('\n')
  }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = GY - .002; ground.renderOrder = 1; cityG.add(ground);

  /* 장별 라벨: 문구는 포트폴리오 요약 원문에 나오는 낱말 */
  addL(1, 'Core Network (HSM)', [-1.2, GY + 2.0, 3.2], '#aab5ff', .36, .55);
  addL(1, 'External Network (ESC)', [1.0, GY + 5.3, -1.6], '#86e0cb', .36, .8);
  ['영상', '센서', '공간정보', '텍스트'].forEach(function (t, k) { var m = SH.MODS[k]; addL(2, t, [m[0], m[1] + .5, m[2]], ['#a9bbff', '#cdb8ff', '#86e0cb', '#f2c66d'][k], .42, .4); });
  addL(2, 'LLM 백본', [SH.CORE[0], SH.CORE[1] + .95, SH.CORE[2]], '#ffffff', .4, .55);
  ['화재', '침수', '붕괴'].forEach(function (t, k) { var s = SH.SITES[k]; addL(2, t, [s[0], GY + 1.95, s[2]], '#ff8f7a', .38, .8 + k * .05); });
  ['“가장', '가까운', '소각장이', '어디냐”'].forEach(function (t, k) { var p = SH.TOK[k]; addL(3, t, [p[0], p[1], p[2] + .02], '#ffffff', .34, .38 + k * .04); });
  addL(3, 'RAG(FAISS/PostGIS)', [-1.6, GY + 2.3, 1.8], '#86e0cb', .3, .7);
  addL(3, 'Function Calling', [SH.PIN[0], GY + 3.25, SH.PIN[2]], '#f2c66d', .3, .9);

  /* ---------- 레이더 장치 ---------- */
  var radG = G[4], sweepU = { uTime: { value: 0 }, uA: { value: 0 } };
  var sweep = new THREE.Mesh(new THREE.CircleGeometry(9.5, 48, -.9, 1.8), new THREE.ShaderMaterial({
    uniforms: sweepU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'uniform float uTime,uA; varying vec2 vP; void main(){ float r=length(vP), a=atan(vP.y,vP.x); float sw=sin(uTime*.9)*.85; float beam=exp(-pow((a-sw)*7.,2.)); float trail=smoothstep(.7,0.,abs(a-sw))*.15; float rings=pow(max(0.,sin(r*4.-uTime*4.)),8.)*.25; float f=(1.-smoothstep(6.,9.5,r))*smoothstep(.1,.5,r); gl_FragColor=vec4(vec3(1.,.62,.2)*(beam*.55+trail+rings*beam)*f*uA,1.); }'
  }));
  sweep.rotation.x = -Math.PI / 2; sweep.position.set(SH.RAD[0], -1.68, 0); radG.add(sweep);
  var module_ = new THREE.Mesh(new THREE.BoxGeometry(.12, .5, .7), new THREE.MeshStandardMaterial({ color: 0x1a1d2a, metalness: .8, roughness: .3, emissive: 0xff8a20, emissiveIntensity: .35 })); module_.position.set(SH.RAD[0] - .12, SH.RAD[1], 0); radG.add(module_);
  var boxes = []; for (i = 0; i < 3; i++) { var bx = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.0, 2.35, .8)), new THREE.LineBasicMaterial({ color: [0x86e0cb, 0xffffff, 0xa9bbff][i], transparent: true, opacity: 0 })); radG.add(bx); boxes.push(bx); }
  addL(4, '60GHz', [SH.RAD[0] + .1, SH.RAD[1] + .75, 0], '#f2c66d', .34, .3);
  addL(4, 'MQTT', [2.4, 1.5, -2.2], '#aab5ff', .3, .7);

  /* ---------- 유리판 4장 (장 5) ---------- */
  var slabs = [], tl = new THREE.TextureLoader();
  ['tool-llmlab.jpg', 'tool-ulogin.jpg', 'tool-flowboard.jpg', 'tool-redeye.jpg'].forEach(function (f) {
    var g = new THREE.Group(), tx = tl.load('assets/img/' + f); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8;
    var img = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 1.5), new THREE.MeshBasicMaterial({ map: tx, color: 0xe2e2e2 })); g.add(img);
    var glass = new THREE.Mesh(new THREE.BoxGeometry(2.72, 1.72, .16), mobile ?
      new THREE.MeshStandardMaterial({ color: 0x8d9cff, transparent: true, opacity: .12, roughness: .1, metalness: .2 }) :
      new THREE.MeshPhysicalMaterial({ color: 0xffffff, transmission: 1, thickness: .9, ior: 1.5, roughness: .06, metalness: 0, clearcoat: 1, clearcoatRoughness: .1, iridescence: .9, iridescenceIOR: 1.3, envMapIntensity: 1.1, attenuationColor: new THREE.Color(0x8d9cff), attenuationDistance: 6 }));
    glass.position.z = .13; g.add(glass); G[5].add(g); slabs.push(g);
  });

  /* ---------- 연구 지도·타임라인 라벨 ---------- */
  window.FL_DATA.nodes.forEach(function (n, k) { if (n.l) { var p = SH.GRAPH[k]; addL(6, n.l, [p[0], p[1] + (n.t == 'person' ? .62 : .4), p[2]], n.t == 'person' ? '#ffffff' : '#aab5ff', n.t == 'person' ? .46 : .3, n.t == 'person' ? .2 : .32); } });
  for (i = 2019; i <= 2027; i++) { var a0 = SH.TL(-1.2); addL(7, String(i), [SH.TX(i + .5), a0[0] + .1, a0[1]], '#c6cad2', .34, .36 + (i - 2019) / 9 * .6); }
  var laneL = []; window.FL_DATA.lanes.forEach(function (ln, k) { var p = SH.TL(k), c = new THREE.Color(SH.LC[k][0], SH.LC[k][1], SH.LC[k][2]).multiplyScalar(.6).addScalar(.4); laneL.push(addL(7, ln.label, [SH.TX(2019) - .2, p[0] + .3, p[1]], '#' + c.getHexString(), .3, .3)); });

  /* ---------- 책 20장 (장 8) ---------- */
  var pages = [];
  FL.buildBook = function (titles) {
    titles.forEach(function (ti, k) {
      var cv = document.createElement('canvas'); cv.width = 384; cv.height = 540; var g = cv.getContext('2d');
      var gr = g.createLinearGradient(0, 0, 384, 540); gr.addColorStop(0, '#171a2c'); gr.addColorStop(1, '#0c0e16'); g.fillStyle = gr; g.fillRect(0, 0, 384, 540);
      g.strokeStyle = 'rgba(141,156,255,.55)'; g.lineWidth = 2; g.strokeRect(14, 14, 356, 512);
      g.fillStyle = '#8d9cff'; g.font = '600 20px Pretendard, sans-serif'; g.fillText('AI 파노라마', 34, 58);
      g.fillStyle = '#eceef2'; g.font = '600 120px Fraunces, Georgia, serif'; g.fillText(String(k), 30, 200);
      g.font = '600 30px "Noto Serif KR", serif'; var words = ti.split(' '), ln = '', y = 270;
      words.forEach(function (wd) { if (g.measureText(ln + wd).width > 310) { g.fillText(ln, 34, y); y += 44; ln = ''; } ln += wd + ' '; }); g.fillText(ln, 34, y);
      var tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 4;
      var pv = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ map: tx, color: 0xe6e6e6 });
      var f = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.1), mat); f.position.x = .78; pv.add(f);
      var b = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 2.1), mat); b.position.x = .78; b.rotation.y = Math.PI; pv.add(b);
      G[8].add(pv); pages.push(pv);
    });
  };

  /* ---------- 후처리 ---------- */
  var composer = new L.EffectComposer(renderer); composer.addPass(new L.RenderPass(scene, camera));
  var bloom = new L.UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), .85, .62, .72); composer.addPass(bloom);
  var FU = { tDiffuse: { value: null }, uTime: { value: 0 }, uWarp: { value: 0 }, uZoom: { value: 0 }, uCA: { value: .002 }, uRays: { value: 0 }, uFlash: { value: 0 }, uGrain: { value: .05 }, uAsp: { value: W / H }, uLight: { value: new THREE.Vector2(.5, .5) }, uTint: { value: new THREE.Color(0x8d9cff) }, uFade: { value: 1 } };
  var fin = new L.ShaderPass({
    uniforms: FU, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: [
      'uniform sampler2D tDiffuse; uniform float uTime,uWarp,uZoom,uCA,uRays,uFlash,uGrain,uAsp,uFade; uniform vec2 uLight; uniform vec3 uTint; varying vec2 vUv;',
      'float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}',
      'float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1.,0.)),f.x),mix(h21(i+vec2(0.,1.)),h21(i+1.),f.x),f.y);}',
      'void main(){ vec2 uv=vUv;',
      ' if(uWarp>0.0005){ vec2 q=uv*vec2(uAsp,1.)*2.6; vec2 w=vec2(n2(q+uTime*.5)+.5*n2(q*2.3-uTime*.4),n2(q+7.3-uTime*.45)+.5*n2(q*2.1+3.))-.75; uv+=w*uWarp; }',
      ' vec2 c=uv-.5; float r2=dot(c,c); vec3 col=vec3(0.);',
      ' for(int i=0;i<8;i++){ float fi=float(i)/8.; float f=1.-uZoom*fi*.4; vec2 u2=c*f; float ca=uCA*(1.+fi*uZoom*6.)*(1.+r2*3.); col.r+=texture2D(tDiffuse,.5+u2*(1.+ca)).r; col.g+=texture2D(tDiffuse,.5+u2).g; col.b+=texture2D(tDiffuse,.5+u2*(1.-ca)).b; } col/=8.;',
      ' if(uRays>0.001){ vec2 d=uv-uLight; vec3 g=vec3(0.); float jt=h21(uv*700.+fract(uTime)); for(int i=0;i<16;i++){ float t=(float(i)+jt)/16.; vec3 s=texture2D(tDiffuse,uv-d*t*.9).rgb; float l=max(max(s.r,s.g),s.b); g+=s*smoothstep(.5,1.3,l)*(1.-t); } col+=g/16.*uRays*2.4; }',
      ' col+=uTint*uFlash; col*=1.-smoothstep(.16,.8,r2)*.78;',
      ' col+=(h21(uv*vec2(1733.,977.)+fract(uTime)*91.)-.5)*uGrain*(.35+col.g*1.5);',
      ' col=clamp(col*uFade,0.,40.); gl_FragColor=vec4(col,1.); }'].join('\n')
  });
  composer.addPass(fin); composer.addPass(new L.OutputPass());

  /* ---------- 장별 카메라·룩 ---------- */
  //   타깃, 거리 d0→d1, yaw0→yaw1, pitch0→pitch1, 렌즈 시프트 sx·sy
  var CAM = [
    { t: [0, .1, 0], d: [11.5, 10.2], y: [-.16, .2], p: [.02, .05], sx: .2, sy: 0 },
    { t: [0, -.1, 0], d: [14.5, 11.2], y: [.45, 1.25], p: [.52, .36], sx: -.17, sy: 0 },
    { t: [0, .3, 0], d: [13, 12], y: [1.25, 2.1], p: [.32, .27], sx: .17, sy: 0 },
    { t: [0, .4, 0], d: [12.5, 10.5], y: [2.1, 2.9], p: [.3, .4], sx: -.17, sy: 0 },
    { t: [-.4, -.5, 0], d: [11.5, 9.8], y: [-.55, .25], p: [.3, .2], sx: .15, sy: 0 },
    { t: [0, 0, 0], d: [11, 9.8], y: [-.32, .32], p: [.06, .03], sx: 0, sy: .1 },
    { t: [0, 0, 0], d: [14, 11.8], y: [0, 1.7], p: [.16, .1], sx: .21, sy: 0 },
    { t: [0, 0, 0], d: [10.5, 10.5], y: [.32, -.32], p: [.52, .46], sx: 0, sy: .1 },
    { t: [0, .05, 0], d: [7.2, 6.2], y: [-.4, .3], p: [.16, .1], sx: -.19, sy: 0 },
    { t: [0, .4, 0], d: [12.5, 13.5], y: [-.12, .12], p: [0, .02], sx: 0, sy: .1 }
  ];
  var hx = function (h) { return new THREE.Color(h); };
  //   gain, size, dof, bloom, 배경 c1·c2, 빛줄기, 광원(월드), 틴트
  var LOOK = [
    { g: mobile ? .95 : .78, s: mobile ? 1.45 : 1.2, dof: .04, b: .7, c1: 0x070a22, c2: 0x1c1a52, rays: .15, l: [-.2, 1.6, 0], tint: 0x8d9cff },
    { g: .4, s: 1.55, dof: .06, b: .85, c1: 0x050a20, c2: 0x101c55, rays: .2, l: [0, GY + 4.2, 0], tint: 0x8d9cff },
    { g: .34, s: 1.55, dof: .06, b: .85, c1: 0x14060c, c2: 0x3a1020, rays: .3, l: SH.CORE, tint: 0xff8f7a },
    { g: .4, s: 1.55, dof: .06, b: .85, c1: 0x0a0620, c2: 0x2a1450, rays: .3, l: [SH.PIN[0], GY + 2.7, SH.PIN[2]], tint: 0xcdb8ff },
    { g: .45, s: 1.7, dof: .07, b: .85, c1: 0x0e0904, c2: 0x33200a, rays: .2, l: SH.RAD, tint: 0xf2c66d },
    { g: .5, s: 1.5, dof: .05, b: .7, c1: 0x060a1c, c2: 0x12264a, rays: .0, l: [0, 0, 0], tint: 0xa9bbff },
    { g: .24, s: 1.6, dof: .06, b: .8, c1: 0x06081e, c2: 0x20164e, rays: .1, l: [0, 0, 0], tint: 0x8d9cff },
    { g: .2, s: 1.45, dof: .02, b: .7, c1: 0x04101a, c2: 0x0c3040, rays: .06, l: [SH.TX(2026.95), 0, 0], tint: 0x86e0cb },
    { g: .36, s: 1.5, dof: .06, b: .8, c1: 0x120c04, c2: 0x3a2a10, rays: .15, l: [0, .4, 0], tint: 0xf2c66d },
    { g: .42, s: 1.5, dof: .03, b: .9, c1: 0x070a22, c2: 0x1c1a52, rays: .4, l: [-1.9, .2, 0], tint: 0x8d9cff }
  ];
  LOOK.forEach(function (l) { l.c1 = hx(l.c1); l.c2 = hx(l.c2); l.tint = hx(l.tint); });
  //  입자 전환 스타일(0 폭발 1 소용돌이 2 낙하 3 스윕 4 내파 5 워프 6 나선) + 화면 효과
  var TR = [
    { s: 2, fx: 'zoom', roll: 0 }, { s: 1, fx: 'shock', roll: 0 }, { s: 6, fx: 'ca', roll: 0 }, { s: 4, fx: 'dive', roll: .5 }, { s: 3, fx: 'warp', roll: 0 },
    { s: 0, fx: 'ca', roll: 0 }, { s: 1, fx: 'roll', roll: -.45 }, { s: 5, fx: 'zoom', roll: 0 }, { s: 4, fx: 'dive', roll: 0 }, { s: 0, fx: '', roll: 0 }
  ];
  function lerp(a, b, t) { return a + (b - a) * t; }
  function ss(t) { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }
  function camAt(ci, u, o) { var c = CAM[ci], e = ss(u); o.tx = c.t[0]; o.ty = c.t[1]; o.tz = c.t[2]; o.d = lerp(c.d[0], c.d[1], e); o.y = lerp(c.y[0], c.y[1], e); o.p = lerp(c.p[0], c.p[1], e); o.sx = c.sx; o.sy = c.sy; if (ci == 7) o.tx = lerp(SH.TX(2020.6), SH.TX(2026.2), e); return o; }
  var cA = {}, cB = {}, cc = {}, tmpV = new THREE.Vector3(), ray = new THREE.Vector3();

  /* ---------- 품질 자동 조절 ---------- */
  var tier = 0, ft = 16, lastTier = 0, fpsE = 60;
  function applyTier() {
    dpr = [maxDpr, Math.min(maxDpr, 1.25), 1, .8][tier]; renderer.setPixelRatio(dpr); composer.setPixelRatio(dpr); composer.setSize(W, H);
    pg.setDrawRange(0, [N, N, Math.floor(N * .6), Math.floor(N * .4)][tier]); bloom.resolution.set(W / (tier ? 3 : 2), H / (tier ? 3 : 2));
  }
  var dirty = 4, running = true, last = performance.now(), T = 0, mouseF = 0;
  function resize() { W = innerWidth; H = innerHeight; renderer.setSize(W, H, false); camera.aspect = W / H; applyTier(); BU.uAsp.value = FU.uAsp.value = W / H; PU.uH.value = H; dirty = 4; }
  addEventListener('resize', resize); resize();
  document.addEventListener('visibilitychange', function () { running = !document.hidden; if (running) { last = performance.now(); requestAnimationFrame(frame); } });
  FL.dirty = function () { dirty = 4; };

  function frame(now) {
    if (!running) return; requestAnimationFrame(frame);
    var dt = Math.min(.05, (now - last) / 1000); last = now;
    if (rm) { if (dirty <= 0) return; dirty--; dt = .05; T = 10; } else T += dt;
    var st = FL.state, ci = st.i, u = st.u, m = st.m, vel = Math.min(1, Math.abs(st.vel)), intro = st.intro;   // intro: 0..1 (1 = 끝)
    var ni = Math.min(9, ci + 1), me = ss(m), bell = Math.sin(Math.PI * me), tr = TR[ci];
    var A, Bn, mix, style;
    if (intro < 1) { A = 'galaxy'; Bn = 'hero'; mix = ss((intro - .34) / .5); style = 0; ci = 0; ni = 0; m = me = bell = 0; u = 0; tr = TR[9]; }
    else { A = SH.order[ci]; Bn = SH.order[ni]; mix = m; style = tr.s; }
    var sA = shape(A), sB = shape(Bn), k;

    /* 사람 점군 이동 (그룹 오프셋) */
    for (k = 1; k <= 3; k++) grp[k].set(-.6 + Math.sin(T * .33 + k * 2.1) * 2.6 + (k - 2) * .8, 0, Math.sin(T * .27 + k * 1.7) * 1.7 + (k - 2) * 1.3);
    SU.tA.value = sA.pos; SU.tB.value = sB.pos; SU.uMix.value = mix; SU.uStyle.value = style; SU.uTime.value = T; SU.uDt.value = dt; SU.uStiff.value = rm ? 400 : (intro < 1 ? 3.2 : 5.5);
    SU.uGA.value = A == 'radar' ? 1 : 0; SU.uGB.value = Bn == 'radar' ? 1 : 0; SU.uKick.value = vel;

    /* 카메라 */
    var introK = intro < 1 ? 1 - ss(intro / .9) : 0;
    camAt(ci, u, cA); camAt(ni, ni == ci ? u : 0, cB);
    for (var key in cA) cc[key] = lerp(cA[key], cB[key], me);
    var asp = W / H, narrow = asp < .8;
    if (narrow) { cc.d *= 1.2 / Math.max(.42, asp) * .62; cc.sx = 0; cc.sy = .17; }
    var idle = rm ? 0 : 1, mx = FL.mouse.sx, my = FL.mouse.sy;
    var yaw = cc.y + Math.sin(T * .17) * .05 * idle + mx * .09 + introK * 2.6, pit = cc.p + Math.sin(T * .13) * .02 * idle - my * .05 + introK * .7;
    var dd = cc.d * (1 + introK * 1.6);
    if (tr.fx == 'dive') dd *= 1 - bell * .45; else if (tr.fx == 'zoom') dd *= 1 - bell * .25;
    camera.position.set(cc.tx + dd * Math.sin(yaw) * Math.cos(pit), cc.ty + dd * Math.sin(pit), cc.tz + dd * Math.cos(yaw) * Math.cos(pit));
    var roll = (tr.roll || 0) * bell + introK * .6;
    camera.up.set(Math.sin(roll), Math.cos(roll), 0);
    camera.lookAt(cc.tx, cc.ty, cc.tz);
    camera.fov = (narrow ? 46 : 38) + vel * 5 + (tr.fx == 'dive' ? bell * 16 : tr.fx == 'zoom' ? bell * 9 : 0);
    camera.setViewOffset(W, H, -cc.sx * W, cc.sy * H, W, H); camera.updateProjectionMatrix(); camera.updateMatrixWorld();

    /* 커서 광선 (입자 물리) */
    var act = FL.mouse.active ? 1 : 0, cx = mx, cy = my;
    if (!act) { cx = Math.sin(T * .31) * .55; cy = Math.sin(T * .23 + 1) * .4; }
    mouseF += ((act ? 1 : .14) * (rm ? 0 : 1) - mouseF) * .08;
    ray.set(cx, -cy, .5).unproject(camera).sub(camera.position).normalize();
    SU.uRayO.value.copy(camera.position); SU.uRayD.value.copy(ray); SU.uMouseF.value = mouseF * (intro < 1 ? 0 : 1);

    gpu.compute();

    /* 입자 룩 */
    var lA = LOOK[ci], lB = LOOK[ni];
    PU.tP.value = gpu.getCurrentRenderTarget(vP).texture; PU.tCA.value = sA.col; PU.tCB.value = sB.col; PU.uTime.value = T;
    PU.uRevA.value = intro < 1 ? 1 : (m > 0 ? 1 : .35 + .65 * ss(u / .8)); PU.uRevB.value = intro < 1 ? 1 : .35;
    PU.uGainA.value = intro < 1 ? .6 : lA.g; PU.uGainB.value = lB.g; PU.uSize.value = lerp(lA.s, lB.s, me) * (1 + bell * .25); PU.uPR.value = dpr;
    PU.uFocus.value = dd; PU.uDof.value = lerp(lA.dof, lB.dof, me) + bell * .05 + introK * .1; PU.uAlpha.value = (mobile ? 1.5 : 1) * (1 - bell * (style == 4 ? .88 : .35));
    BU.uTime.value = T; BU.uC1.value.copy(lA.c1).lerp(lB.c1, me); BU.uC2.value.copy(lA.c2).lerp(lB.c2, me); BU.uOff.value.set(yaw * .8, pit * 1.5);

    /* 장별 장치 */
    var wt = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; if (intro < 1) wt[0] = mix; else { wt[ci] = 1 - me; if (ni != ci) wt[ni] += me; }
    var cw = Math.min(1, wt[1] + wt[2] + wt[3]);
    cityG.visible = cw > .002;
    if (cityG.visible) { CU.uTime.value = T; CU.uRise.value = cw; CU.uScanR.value = (T * 1.3) % 9; CU.uScanI.value = wt[1] * .8 + wt[3] * .3 + (ci == 1 && m > 0 ? bell * 1.5 : 0); CU.uHaz.value = wt[2]; CU.uGeo.value = wt[3]; }
    for (var gi = 0; gi < 10; gi++) {
      var g = G[gi], w = wt[gi]; g.visible = w > .002; if (!g.visible) continue;
      var uu = gi == ci ? u : 0, rv = .35 + .65 * ss(uu / .8), ls = g.userData.labels;
      for (var li = 0; li < ls.length; li++) ls[li].material.opacity = ss((rv - ls[li].userData.rv) / .08 + (m > 0 && gi == ci ? 1 : 0)) * (gi == ci ? Math.max(0, 1 - me * 3) : 0) * .95;
      if (gi == 4) { sweepU.uTime.value = T; sweepU.uA.value = w; for (var b2 = 0; b2 < 3; b2++) { boxes[b2].position.set(grp[b2 + 1].x, -1.7 + 1.18, grp[b2 + 1].z); boxes[b2].material.opacity = w * ss((uu - .3 - b2 * .12) / .15 + (m > 0 && gi == ci ? 1 : 0)) * (.5 + .3 * Math.sin(T * 5 + b2)); } module_.scale.setScalar(Math.max(.001, w)); }
      if (gi == 5) for (var s2 = 0; s2 < 4; s2++) {
        var sl = slabs[s2], P0 = SH.SLAB[s2], sp = (rm || (gi == ci && m > 0)) ? 1 : ss((uu - s2 * .1) / .32), hov = FL.hover == s2 ? 1 : 0; sl.userData.h = lerp(sl.userData.h || 0, hov, .12);
        var ex = gi == ci ? me : 0;
        sl.position.set(lerp(0, P0[0], sp), lerp(-.3, P0[1], sp) + Math.sin(T * .7 + s2 * 1.4) * .07 * idle, lerp(-6 - s2 * 2, P0[2], sp) + sl.userData.h * 1.1 + ex * ex * (14 + s2 * 3));
        sl.rotation.y = lerp(1.6, -P0[0] * .07, sp) + Math.sin(T * .4 + s2) * .05 * idle + mx * .12; sl.rotation.x = Math.sin(T * .5 + s2 * 2) * .03 * idle - my * .06;
        sl.scale.setScalar(Math.max(.001, (gi == ci ? 1 : w) * (.55 + .45 * sp) * (1 + sl.userData.h * .12) * (narrow ? 1 : 1.08)));
      }
      if (gi == 7) for (var q7 = 0; q7 < laneL.length; q7++) laneL[q7].position.x = cc.tx - (narrow ? 1.6 : 4.6) + q7 * .12;
      if (gi == 8) for (var pi = 0; pi < pages.length; pi++) {
        var fl = ss(((gi == ci && m > 0 ? 1 : uu) * 1.18 - pi / 20 * .95) * 9), fan = .1 + (19 - pi) * .014, fanL = .1 + pi * .014;
        pages[pi].rotation.y = lerp(-fan, -(Math.PI - fanL), fl) + Math.sin(T * 1.1 + pi * .6) * .012 * idle;
        pages[pi].scale.setScalar(Math.max(.001, w * 1.15)); pages[pi].position.y = (1 - w) * -3;
      }
    }

    /* 후처리 */
    FU.uTime.value = T;
    FU.uWarp.value = tr.fx == 'warp' ? bell * .07 : 0;
    FU.uZoom.value = Math.min(1, vel * .22 + (tr.fx == 'dive' ? bell * .9 : tr.fx == 'zoom' ? bell * .55 : 0) + introK * .5);
    FU.uCA.value = .0012 + vel * .004 + (tr.fx == 'ca' || tr.fx == 'shock' ? bell * .012 : bell * .004);
    FU.uFlash.value = (tr.fx == 'dive' ? Math.pow(bell, 8) * .22 : tr.fx == 'shock' ? Math.pow(bell, 5) * .12 : 0);
    FU.uTint.value.copy(lA.tint).lerp(lB.tint, me);
    FU.uRays.value = lerp(lA.rays, lB.rays, me) * (mobile ? .6 : 1) * (intro < 1 ? mix : 1);
    tmpV.set(lerp(lA.l[0], lB.l[0], me), lerp(lA.l[1], lB.l[1], me), lerp(lA.l[2], lB.l[2], me)).project(camera); FU.uLight.value.set(tmpV.x * .5 + .5, tmpV.y * .5 + .5);
    FU.uFade.value = intro < 1 ? ss(intro / .12) : 1;
    bloom.strength = lerp(lA.b, lB.b, me) + bell * .25 + vel * .15;

    renderer.info.reset(); composer.render(dt);

    /* 측정·품질 */
    if (!rm) {
      ft += (dt * 1000 - ft) * .05; fpsE += (1 / Math.max(dt, .001) - fpsE) * .05;
      if (now - lastTier > 2500 && intro >= 1) { if (ft > 23 && tier < 3) { tier++; applyTier(); lastTier = now; } else if (ft < 12.5 && tier > 0 && now - lastTier > 8000) { tier--; applyTier(); lastTier = now; } }
    }
    var h = FL.hud; h.fps = fpsE; h.ms = dt * 1000; h.calls = renderer.info.render.calls; h.tier = tier; h.dpr = dpr; h.n = pg.drawRange.count === Infinity ? N : pg.drawRange.count; h.tri = renderer.info.render.triangles; h.cam = camera.position;
  }
  FL.engine = { N: N, renderer: renderer, camera: camera, THREE: THREE };
  requestAnimationFrame(frame);
};
