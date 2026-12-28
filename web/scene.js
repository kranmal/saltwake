// Saltwake live mockup: one WebGL2 scene drawn in five passes (shadow map, scene, screen-space light, instances and particles, finish).
const COMMON = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform vec2 uRes; uniform vec3 uRo; uniform mat3 uCam; uniform float uFoc, uTime, uSplit;
uniform int uMask, uMaskL;
uniform vec4 uTrk,uLay,uWid,uRy,uTn; uniform vec2 uPd; uniform float uBoost;
float cx(float z){float t=z*uLay.x;return (sin(t)+uLay.w*sin(3.*t))*uTrk.x+sin(z*uLay.y)*uTrk.y;}
float cy(float z){return 2.3+uTrk.z+sin(z*uLay.z)*uTrk.z;}
float bank(float z){float t=z*uLay.x;return (sin(t)+2.*uLay.w*sin(3.*t))*uTrk.w;}
float hw(float z){return uWid.x+uWid.y*sin(z*uWid.z+1.);}
bool tun(float z){return abs(mod(z,uTn.x)-uTn.y)<uTn.z;}
float gapD(float z){return tun(z)?0.:max(0.,uRy.w-abs(mod(z,uRy.x)-uRy.z));} // above 0 where the rails are missing
float debX(float k){return (sin(k*1.7+.6)>0.?1.:-1.)*(hw(k*uRy.x+uRy.y)-1.8);}
float padX(float k){return sin(k*2.4)*uWid.w;}
int maskAt(float x){return x<uSplit*uRes.x?uMaskL:uMask;}
`;
const FULL_VS = `#version 300 es
void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);gl_Position=vec4(p*2.-1.,0.,1.);}`;

const MAP_SRC = `
uniform sampler2D uNoise;
uniform vec4 uP[6]; uniform float uYaw[6]; uniform vec3 uFin[6]; uniform vec4 uShp[6]; uniform float uPit[6],uBrk; uniform vec4 uQ[3]; uniform vec4 uQr[3]; // traffic: place and roll; yaw, pitch, brake light, indicator
uniform vec3 uL,uSun,uTop,uHor,uSea,uRock; uniform float uGlow,uFog,uCloud;
int gM; bool gVol=false;
// effects: 0 noise 1 wave 2 normal 3 ao 4 sky 5 shadow 6 reflection 7 sss 8 particles 9 volume 10 grade 11 blur 12 erosion 13 pbr 14 atmosphere 15 clouds 16 roughness map 17 shadow map 18 bounce light 19 screen-space reflections 20 instancing 21 clear coat 22 unlit textures 23 direct lights 24 moving shadows 25 wet road 26 fine geometry 27 modular facades 28 modelled landmarks
bool E(int i){return ((gM>>i)&1)==1;}
float N(vec2 p){return E(0)?textureLod(uNoise,p/256.,0.).r:.5;}
float fbm(vec2 p){return N(p)*.55+N(p*2.1+17.)*.28+N(p*4.3+41.)*.17;}
float eros(vec2 p){
  float a=.55,v=0.; vec2 d=vec2(0.);
  for(int i=0;i<4;i++){
    float n=N(p),e=.35; vec2 g=vec2(N(p+vec2(e,0.))-n,N(p+vec2(0.,e))-n)/e;
    d+=g*1.5; v+=a*n/(1.+dot(d,d)*5.);
    a*=.5; p=mat2(1.6,1.2,-1.2,1.6)*p+d*.35;
  }
  return v;
}
float h1(float n){return fract(sin(n*91.17)*4373.7);}
mat2 R(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float ell(vec3 p,vec3 r){float a=length(p/r),b=length(p/(r*r));return a*(a-1.)/b;}
vec2 U(vec2 a,vec2 b){return a.x<b.x?a:b;}

// Each craft's shape is worked out once at load into a grid of distances (see hulls()); marching then needs one lookup.
uniform highp sampler3D uHul; uniform float uTyp[6];
const vec3 HA=vec3(0.,-.42,-2.75),HB=vec3(2.40,1.02,4.15),HN=vec3(80.,80.,210.);
float hull(vec3 p,float ty){ p.x=abs(p.x); vec3 h=(HB-HA)/HN*.5,c=clamp(p,HA+h,HB-h),u=(c-HA)/(HB-HA); float o=length(p-c),d=textureLod(uHul,vec3((u.x+(E(26)?1.:0.))*.5,(u.y+ty)/6.,u.z),0.).r; return o>.001?max(o,d-o):d; }
vec3 toC(vec3 p,int i,out float ct){ // from the world to a craft's own axes; ct cuts a broken craft in half
  vec3 s=p-uP[i].xyz; s.xz=R(uYaw[i])*s.xz; s.xy=R(uP[i].w)*s.xy; s.yz=R(uPit[i])*s.yz; ct=-1e3;
  if(i==0&&uBrk>0.){ float g=s.x>0.?1.:-1.; s.x-=g*uBrk*1.2; s.xz=R(g*uBrk*.4)*s.xz; s.xy=R(g*uBrk*2.2)*s.xy; ct=-s.x*g-.04; } return s; }
float bx(vec3 p,vec3 b){vec3 q=abs(p)-b;return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.);}
// Landmarks: 0 lighthouse, 1 freighter, 2 ruin, 3 sea stack. Each is a grid of distances, four grids stacked in one texture.
uniform highp sampler3D uVol; uniform mediump sampler3D uPaint;
const vec3 MH[4]=vec3[4](vec3(24.21,46.50,23.79),vec3(13.98,17.81,30.50),vec3(20.53,43.26,30.50),vec3(29.95,41.18,30.50));
int mark(float id){ // whole-number arithmetic, so every graphics chip places the same landmarks: on one side at a time, never next to each other
  if(!E(28)) return -1; int k=int(floor(id*.5+.5)); uint h=uint(k+4096)*2654435761u; if((k&1)==1||((h>>27)&3u)==0u||(((h>>25)&1u)==1u)!=(fract(id*.5+.5)>.5)) return -1;
  int t=int(((h>>16)&255u)+uint((k>>1)&3)*64u)>>6&3; return uKind==1?t&1:uKind==2?(t==0?1:t):t; }
// from the world to a landmark's own grid; g is metres per grid step
vec3 mspace(vec3 p,int lm,float id,out float g){
  float rz=(floor(id*.5+.5)+.5)*(uKind==2?34.:46.),sd=fract(id*.5+.5)>.5?1.:-1.,big=.88+.3*h1(id+97.),a=lm==1?(h1(id+3.)-.5)*.7+(h1(id+5.)>.5?3.1416:0.):h1(id+3.)*6.283;
  g=(lm==0?.36:lm==1?.54:lm==2?.41:.27)*big; float sink=lm==0?3.:lm==1?3.4:lm==2?3.:1.5;
  vec3 k=vec3(p.x-cx(rz)-sd*(30.+7.*h1(id+17.)),p.y,p.z-rz)/g; k.y-=MH[lm].y-sink/g; k.xz=R(a)*k.xz;
  if(lm==1){ k.xy=R(.13)*k.xy; k.yz=R(.07)*k.yz; } return k; }
vec3 muv(vec3 k,int lm,vec3 s){ vec3 u=clamp(k+s*.5,vec3(.5),s-.5); return vec3(u.xy,u.z+float(lm)*s.z)/vec3(s.xy,s.z*4.); }
float landmark(vec3 p,int lm,float id){ float g; vec3 k=mspace(p,lm,id,g); float o=bx(k,MH[lm]); if(o>1.5) return o*g; return (textureLod(uVol,muv(k,lm,vec3(64.,96.,64.)),0.).r*15.9375-8.+max(o,0.))*g; }
vec2 gF; // place on the wall: along it, and up it
float rect(vec2 f,float a,float b){return smoothstep(.035,0.,max(abs(f.x)-a,abs(f.y)-b));}
// One wall is a grid of parts. Each building picks its own grid size and mix; columns mostly repeat, as real ones do.
// returns how far the part sticks out, its kind, how much is glass, and a number unique to the cell
vec4 facade(vec2 u,float id){
  vec2 cs=vec2(2.1+1.7*h1(id+61.),2.3+1.3*h1(id+67.)),c=floor(u/cs),f=fract(u/cs)-.5; float mx=h1(id+71.),hc=h1(dot(c,vec2(3.1,7.7))+id),k=h1(c.x*5.3+id*1.7)*.72+hc*.28;
  float d=.09*smoothstep(.43,.47,abs(f.y)),g=0.,ty=4.;
  if(k<.22+.30*mx){ ty=0.; g=rect(f,.34,.31); d-=.30*rect(f,.38,.35); if(mx>.5) d+=.22*rect(vec2(f.x,abs(f.y)-.0),.03,.33); }       // deep window bay, some with a fin
  else if(k<.62){ ty=1.; g=rect(f-vec2(0.,.12),.30,.26); d+=.46*rect(f+vec2(0.,.30),.43,.13)-.20*rect(f-vec2(0.,.12),.32,.28); }    // balcony
  else if(k<.76){ ty=2.; d+=.13*rect(f,.36,.34)*step(.45,fract(u.y*2.6)); }                                                          // louvres
  else if(k<.87){ ty=3.; d+=.32*rect(f+vec2(.1,.1),.22,.18); g=rect(f-vec2(.12,.16),.26,.18)*(1.-rect(f+vec2(.1,.1),.22,.18)); }     // plant box beside a small window
  return vec4(d,ty,g,hc); }
vec2 wall(vec2 q,vec2 b,float y){ vec2 a=abs(q)/b; return vec2(a.x>a.y?q.y*sign(q.x):-q.x*sign(q.y),y); }
float tower(vec3 k,float id,float w,float H){
  float ty=floor(h1(id+23.)*7.999), hy=clamp(k.y/H,0.,1.), sg=h1(id+2.)>.5?1.:-1.;
  k.xz=R(h1(id+4.)*1.2)*k.xz; gF=wall(k.xz,vec2(1.),k.y);
  if(ty<1.){ k.xz=R(k.y*.030*sg)*k.xz; gF=wall(k.xz,vec2(1.),k.y); vec2 a=abs(k.xz); return max(max(max(a.x,a.y),(a.x+a.y)*.80)-w*(1.05-.3*hy),k.y-H)*.8; }   // twisted
  if(ty<2.){ gF.x=atan(k.x,k.z)*w; float ring=smoothstep(.30,.42,abs(fract(k.y*.17)-.5)); float c=max(length(k.xz)-w*(.86+.16*ring),k.y-H*.8); return min(c,length(k-vec3(0.,H*.8,0.))-w*.84)*.8; } // ringed drum with a dome
  if(ty<4.){ float d=1e3; for(int i=0;i<4;i++){ float f=float(i),q=H*.25; vec3 o=k-vec3(0.,q*(f+.5),0.); vec3 b=vec3(w,q*.5,w);                       // 2 terraces, 3 shifted blocks
      if(ty<3.) b.xz*=1.45-.36*f; else { o.xz-=vec2(h1(id+f*3.)-.5,h1(id+f*5.)-.5)*w*.95; o.xz=R(f*.5*sg)*o.xz; b.xz*=vec2(.95-.1*f,.72); b.y-=.35; }
      float e=bx(o,b); if(e<d){d=e;gF=wall(o.xz,b.xz,k.y);} } return min(d,max(length(k.xz)-w*.35,k.y-H))*.85; }
  if(ty<5.){ gF=wall(vec2(abs(k.x)-w*.95,k.z),vec2(w*.46,w*.62),k.y); float a=bx(k-vec3(w*.95,H*.5,0.),vec3(w*.46,H*.5,w*.62)), b=bx(k-vec3(-w*.95,H*.39,0.),vec3(w*.46,H*.39,w*.62));               // twins joined by bridges
    float g=min(bx(k-vec3(0.,H*.66,0.),vec3(w,1.3,w*.30)),bx(k-vec3(0.,H*.36,0.),vec3(w,.9,w*.22))); return min(min(a,b),g); }
  if(ty<6.){ vec2 a=abs(k.xz); float h=max(a.x*.866+a.y*.5,a.y), t=pow(1.-hy,.75); return min(max(h-w*(.10+1.05*t),k.y-H),max(length(k.xz)-.16,k.y-H-9.))*.75; } // six-sided spire
  if(ty<7.){ gF=wall(k.xz,vec2(w*1.25,w*.6),k.y); float b=bx(k-vec3(0.,H*.5,0.),vec3(w*1.25,H*.5,w*.6)), hole=max(length(vec2(k.x,(k.y-H*.62)*.62))-w*.82,-9.); return max(b,-hole)*.85; }          // slab with an eye through it
  k.x+=k.y*.13*sg; gF=wall(k.xz,vec2(1.),k.y); float jag=N(k.xz*.9+id)*7.+k.x*.9*sg; vec2 a=abs(k.xz);                                                              // leaning ruin with a torn top
  float in0=max(max(a.x,a.y)-w*.82,-(k.y-H*.62)), fl=abs(fract(k.y*.22)-.5)/.22-.35;
  return max(max(max(a.x,a.y)-w,k.y-H*.95+jag),-max(in0,-(fl-1.2)))*.7;
}
vec2 barge(vec3 p,float v){ // working craft: flat hull, cab at the front, one of three loads
  vec3 a=vec3(abs(p.x),p.y,p.z); vec2 d=vec2(bx(p-vec3(0.,.10,0.),vec3(.84,.17,1.92))-.08,17.);
  d=U(d,vec2(bx(p-vec3(0.,.55,1.22),vec3(.60,.26,.46))-.07,17.)); d=U(d,vec2(bx(p-vec3(0.,.66,1.38),vec3(.62,.11,.40)),6.));
  d=U(d,vec2(bx(a-vec3(.68,-.24,0.),vec3(.12,.08,1.6)),12.));
  if(v<.5) d=U(d,vec2(bx(vec3(p.x,p.y-.66,clamp(p.z+.55,-.95,.95)==p.z+.55?mod(p.z+1.5,.94)-.47:abs(p.z+.55)-.52),vec3(.74,.36,.43)),17.)); else if(v<1.5) d=U(d,vec2(max(length(vec2(p.x,p.y-.62))-.46,abs(p.z+.55)-1.25),8.)); else d=U(d,vec2(bx(p-vec3(0.,.42,-.6),vec3(.76,.16,1.2)),12.));
  d=U(d,vec2(bx(a-vec3(.62,.12,-2.),vec3(.18,.07,.05)),18.)); return d; }
vec2 map(vec3 p){
  float X=cx(p.z),Y=cy(p.z),W=hw(p.z);
  vec2 q=vec2(p.x-X,p.y-Y); q.y-=q.x*bank(p.z);
  vec2 b=abs(q)-vec2(W,.14);
  vec2 d=vec2((length(max(b,0.))+min(max(b.x,b.y),0.)-.05)*.86,1.);
  float ax=abs(q.x);
  float gd=gapD(p.z);
  d=U(d,vec2((length(vec3(ax-W-.05,q.y-.24,gd))-.17)*.86,8.));
  if(E(26)){ // rail clamps, and beams under the road
    if(gd<=0.) d=U(d,vec2(bx(vec3(ax-W-.18,q.y-.20,mod(p.z,1.75)-.875),vec3(.10,.17,.09))*.86,12.));
    d=U(d,vec2(min(bx(vec3(ax-W*.62,q.y+.52,0.),vec3(.12,.34,1.)),bx(vec3(q.x,q.y+.40,mod(p.z,3.5)-1.75),vec3(W*.85,.13,.10)))*.86,12.)); }
  // wreckage lying on the road, with a red beacon
  float dk=floor(p.z/uRy.x); vec3 dq=vec3(q.x-debX(dk),q.y,p.z-dk*uRy.x-uRy.y);
  if(length(dq)<9.){ vec3 e=dq-vec3(0.,.55,0.); e.xy=R(.35)*e.xy; e.xz=R(.5+dk)*e.xz;
    float w0=bx(e,vec3(1.25,.42,.75))-.06; e.y-=.5; e.xz=R(1.1)*e.xz; e.yz=R(.6)*e.yz; w0=min(w0,bx(e,vec3(.32,.95,.28)));
    d=U(d,vec2((w0-(N(dq.xz*3.+dq.y*2.)-.5)*.16)*.7,uKind==1?14.:4.)); d=U(d,vec2(length(dq-vec3(0.,1.75,0.))-.17,15.)); }
  else d=U(d,vec2(length(dq)-7.,4.));
  float lz=mod(p.z,35.)-17.5;
  d=U(d,vec2(max(length(vec2(q.x*.7,lz))-.5-.5*smoothstep(-2.,0.,q.y),q.y)*.8,4.));
  // vaulted tunnel with side windows
  float tz=abs(mod(p.z,uTn.x)-uTn.y)-uTn.z+8.;
  if(tz<14.){
    vec2 c=vec2(q.x,q.y+1.4); float r=length(c),a=abs(atan(c.x,c.y));
    if(uKind==1) r=max(abs(c.x)*.9+abs(c.y)*.42,abs(c.y)*1.02);
    float sh=abs(r-10.6)-.55, wz=mod(p.z,16.)-8.;
    float win=max(abs(wz)-5.2,(abs(a-.98)-.50)*10.);
    float v=max(max(sh,-win),-1.5-q.y);
    v=min(v,max(max(abs(r-9.9)-.28,abs(abs(wz)-7.3)-.35),-1.5-q.y));
    d=U(d,vec2(max(v,tz)*.8,13.));
  }
  // arches: finned rings, ice gates, or close-set glowing hoops
  float per=uKind==2?46.:(uKind==1?93.333:70.), az=mod(p.z,per)-per*.5, zc=p.z-az;
  if(!tun(zc)){
    vec2 c=vec2(p.x-cx(zc),p.y-cy(zc)+.8);
    float r=length(c),a=atan(c.x,c.y);
    if(uKind==1){ r=max(abs(c.x)*.82+abs(c.y)*.5,abs(c.y)); d=U(d,vec2(max(abs(r-9.6)-.55,abs(az)-1.4)*.8,14.)); }
    else {
      float R0=uKind==2?9.6:8.8, sp=uKind==2?21.:13.;
      d=U(d,vec2((length(vec2(r-R0,az))-.24)*.9,uKind==2?10.:2.));
      float lean=uKind==2?(c.x*sin(zc)>0.?1.:.25):1.;
      float f=max(max(R0-r,r-R0-(1.5+.45*cos(a*sp))*lean),abs(az+(r-R0)*.5)-.05-.03*cos(a*sp));
      d=U(d,vec2(f*.62,5.));
    }
  }
  if(!tun(zc)) d=U(d,vec2(bx(vec3(p.x-cx(zc),p.y-cy(zc)-5.85,az),vec3(2.7,.62,.08)),16.)); // sign hung from the arch
  // middle layer: stacks and drowned towers, ice blocks, or hexagonal columns with hanging lanterns
  float cell=uKind==2?34.:46., kz=floor(p.z/cell),sd=p.x>X?1.:-1.,id=kz*2.+sd*.5;
  float rz=(kz+.5)*cell,h=h1(id),rr=4.+h*5.,rh=9.+h1(id+7.)*24.;
  vec3 k=vec3(p.x-cx(rz)-sd*(17.+rr*1.35+h1(id+3.)*17.),p.y,p.z-rz);
  float st,m=4.;
  int lm=mark(id);
  if(lm>=0){ st=landmark(p,lm,id); m=19.; }
  else if(uKind==0&&h1(id+11.)>.30){
    rh=18.+h*36.; st=tower(k,id,rr*.80,rh); m=11.; if(E(27)){ if(st<1.4) st=(st-facade(gF,id).x*smoothstep(1.5,3.,p.y))*.85; else st-=.5; }
  } else if(uKind==1){
    k.x+=k.y*(h1(id+5.)-.5)*.7; rh=12.+h*30.;
    st=max(max(abs(k.x*.87+k.z*.5),abs(k.z*.87-k.x*.5))-rr*1.25*(.95-.45*clamp(k.y/rh,0.,1.)),k.y+k.x*.35-rh);
  } else if(uKind==2){
    vec2 a=abs(k.xz); float hx=max(a.x*.866+a.y*.5,a.y);
    float hx2=max(abs(k.x-3.4)*.866+abs(k.z+2.6)*.5,abs(k.z+2.6));
    st=min(max(hx-rr*.5,k.y-rh*1.5),max(hx2-rr*.42,k.y-rh*.8));
    vec3 l=vec3(p.x-cx(rz)-sd*(12.5+h*3.),p.y-cy(rz)-3.5-h*5.-sin(uTime+id)*.5,p.z-rz);
    d=U(d,vec2((length(l*vec3(1.,.72,1.))-.85)*.7,10.));
  } else st=max(length(k.xz)-rr*(1.-.42*clamp(k.y/rh,0.,1.)),k.y-rh);
  if(st<3.&&m<5.&&E(12)){
    float an=atan(k.x,k.z); vec2 e=uKind==1?vec2(k.x+k.z,k.y*.35)*.45:vec2(an*rr*.62,k.y*.20);
    float v=eros(e+id*9.);
    st-=(v-.34)*(uKind==0?7.5:uKind==1?3.2:1.6);
    if(uKind==0) st-=(smoothstep(.2,.5,abs(fract(k.y*.21+v*.6)-.5))-.5)*.55;      // harder and softer bands of rock
  } else if(st<3.&&m<5.) st-=(fbm(k.xy*vec2(.35,.9)*(uKind==0?1.:.5)+k.z*.5+id*9.)-.5)*(uKind==0?3.:uKind==1?1.5:.7);
  d=U(d,vec2(st*(m<5.&&E(12)?.55:.7),m));
  int a0=0,a1=1; float b0=1e3,b1=1e3;
  for(int i=0;i<6;i++){ float bs=length(p-uP[i].xyz-vec3(0.,0.,.7))-3.5-(i==0?uBrk*3.2:0.); if(bs<b0){ b1=b0; a1=a0; b0=bs; a0=i; } else if(bs<b1){ b1=bs; a1=i; } }
  for(int n=min(uMask,0);n<2;n++){ int i=n==0?a0:a1; float bs=n==0?b0:b1;
    if(bs>.5){ if(bs<d.x) d=vec2(bs,2.); }
    else { float ct; vec3 s=toC(p,i,ct); float cd=max(hull(s,uTyp[i])*(i==0&&uBrk>0.?.7:1.),ct); if(cd<d.x) d=vec2(cd,2.+float(i+1)*20.); }
  }
  int q0=0; b0=1e3; for(int i=0;i<3;i++){ float bs=length(p-uQ[i].xyz)-2.75; if(bs<b0){b0=bs;q0=i;} }
  if(b0>.4){ if(b0<d.x) d=vec2(b0,17.); }
  else { vec3 s=p-uQ[q0].xyz; s.xz=R(uQr[q0].x)*s.xz; s.xy=R(uQ[q0].w)*s.xy; s.yz=R(uQr[q0].y)*s.yz; vec2 b=barge(s,float(q0)); if(b.x<d.x) d=b; }
  return d;
}
`;
// Shadow map: the scene seen from the sun. Left half covers the road around the craft, right half the wider view.
const SHADOW_FS = k => COMMON + '#define uKind ' + k + '\n' + MAP_SRC + `
uniform vec3 uSC[2],uSR,uSU; uniform vec2 uSH; out vec4 o;
void main(){ gM=uMask; int c=gl_FragCoord.x<512.?0:1; vec2 q=vec2(gl_FragCoord.x-float(c)*512.,gl_FragCoord.y)/256.-1.;
  float D=c==0?110.:170.,e=c==0?.012:.12,t=0.,hit=-1000.; vec3 a=uSC[c]+(uSR*q.x+uSU*q.y)*(c==0?uSH.x:uSH.y)+uL*D;
  for(int i=0;i<90;i++){ vec3 p=a-uL*t; if(p.y<-1.||t>D*2.) break; float h=map(p).x; if(h<e){hit=D-t;break;} t+=min(h,9.); }
  o=vec4(hit,0.,0.,1.); }`;
const CRAFT_SRC = `
float box(vec3 q){return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.);}
float dart(vec3 p,float z0,float z1,float w0,float w1,float h0,float h1){ // long tapered body with cut corners
  float u=clamp((p.z-z0)/(z1-z0),0.,1.),k=u*u*(1.4-.4*u),w=mix(w0,w1,k),h=mix(h0,h1,k);
  vec2 a=abs(p.xy); float d=max(max(a.x-w,a.y-h),(a.x*h+a.y*w-1.42*w*h)/sqrt(w*w+h*h));
  return max(d,max(z0-p.z,p.z-z1))*.82;
}
vec2 craft(vec3 p,vec4 k){ // surfaces: 2 painted shell, 3 painted wing, 6 glass, 7 exhaust, 12 carbon, 14 bare metal
  p.x=abs(p.x); bool fg=E(26); float s=clamp(p.x/2.25,0.,1.);
  // pale upper shell over a carbon keel, with a groove where they meet
  vec3 a=p-vec3(0.,.05,0.); float h=dart(a,-1.9,k.x,k.y,.035,.29,.045);
  if(fg) h+=.030*smoothstep(.034,.012,abs(a.y+.05))*smoothstep(k.x*.8,k.x*.5,p.z);
  vec2 d=vec2(h,a.y<-.05?12.:2.);
  // hooded intakes on the shoulders
  vec3 q=p-vec3(k.y*.62+.09,.25,-.55); float c=box(abs(q-vec3(0.,.005,.62))-vec3(.092,.070,.34));
  d=U(d,vec2(max(dart(q,-1.15,.62,.05,.135,.03,.115),-c),c<.012?12.:2.));
  // low canopy, then a ribbed spine running back to the engine
  d=U(d,vec2(dart(p-vec3(0.,.30,0.),-1.1,.95,.23,.05,.17,.02),6.));
  float sp=dart(p-vec3(0.,.37,0.),-1.98,-.50,.045,.105,.035,.095); if(fg) sp+=.020*smoothstep(.30,.40,abs(fract(p.z*7.)-.5)); d=U(d,vec2(sp,12.));
  // side pods: open mouth with a centre cone, ribbed waist, skid below
  q=p-vec3(k.z,-.07,-.55); float zf=k.w*.5+.35,rr=length(q.xy); c=max(rr-.095,zf-.42-q.z);
  float pod=dart(q,-k.w*.5-.2,zf,.27,.150,.25,.125); if(fg) pod+=.022*smoothstep(.40,.45,abs(fract(q.z*1.6+.2)-.5));
  d=U(d,vec2(max(pod,-c),c<.012?12.:2.)); d=U(d,vec2(max(max(rr-.062*clamp((zf+.05-q.z)*2.6,0.,1.),zf-.45-q.z),q.z-zf-.05)*.8,14.));
  d=U(d,vec2(box(abs(q-vec3(0.,-.19,-.1))-vec3(.13,.10,k.w*.45)),12.));
  // nozzles: a hollow metal ring that narrows, with the burner set back inside
  float nz=q.z+k.w*.5+.35; d=U(d,vec2(max(abs(rr-.190-.14*nz)-.026,abs(nz)-.17)*.9,14.)); d=U(d,vec2(max(rr-.165,abs(nz-.09)-.02),7.));
  vec3 e=p-vec3(0.,.05,-1.95); float in0=box(abs(e)-vec3(k.y*.58,.080,.30)); d=U(d,vec2(max(box(abs(e)-vec3(k.y*.70,.135,.12)),-in0),14.));
  d=U(d,vec2(box(abs(e-vec3(0.,0.,.06))-vec3(k.y*.58,.080,.02)),7.));
  // swept wing, thick at the root and thin at the tip, with a separate flap; upright tip plate
  float zz=p.z+.55+s*.85,ch=mix(.95,.16,s),th=mix(.045,.020,s),fl=zz+ch*.52; if(fg) th-=.022*smoothstep(.040,.020,abs(fl));
  d=U(d,vec2(box(abs(vec3(p.x-1.1,p.y+.06+.16*s,zz))-vec3(1.12,th,ch))*.72,p.x>k.z+.24&&fl>0.?3.:12.));
  e=p-vec3(2.22,-.01,-1.42); e.z+=e.y*.55; d=U(d,vec2(box(abs(e)-vec3(.018,.19,.20-.35*abs(e.y+.05)))*.72,3.));
  // canards, and a splitter blade under the nose
  d=U(d,vec2(box(abs(vec3(p.x-.42,p.y-.03,p.z-k.x*.50+p.x*.55))-vec3(.40,.024,.17-.10*p.x))*.8,3.));
  if(fg) d=U(d,vec2(box(abs(vec3(p.x,p.y+.10,p.z-k.x*.42))-vec3(.25-.16*(p.z-k.x*.42),.014,.40))*.8,12.));
  // tapered tail fins with a blade between them
  e=p-vec3(k.z*.82,.46,-1.75); e.x-=e.y*.35; e.z+=e.y*.85; d=U(d,vec2(box(abs(e)-vec3(.024,.40,.42-.26*clamp(e.y+.4,0.,1.)))*.72,3.));
  d=U(d,vec2(box(abs(vec3(p.x,p.y-.68-.10*(p.z+2.1),p.z+2.1))-vec3(k.z*.88,.022,.17)),12.));
  if(fg){ // braces from hull to pod, and vanes under the tail
    d=U(d,vec2(max(min(length(vec2(p.y-.045,p.z+.02)),length(vec2(p.y-.045,p.z+.62)))-.034,p.x-k.z),14.));
    d=U(d,vec2(box(abs(vec3(p.x<k.y*.85?mod(p.x,.16)-.08:p.x-k.y*.85+.08,p.y+.22,p.z+1.85))-vec3(.014,.07,.26)),12.)); }
  return d;
}
`;
const HULL_FS = COMMON + 'int gM=0; bool E(int i){return ((gM>>i)&1)==1;} vec2 U(vec2 a,vec2 b){return a.x<b.x?a:b;}' + CRAFT_SRC + `
uniform float uZ; uniform vec4 uS[6]; out vec4 o;
void main(){ vec2 q=gl_FragCoord.xy; gM=q.x>80.?1<<26:0; int t=int(q.y/80.); o=vec4(craft(vec3(mod(q.x,80.)*.03,mod(q.y,80.)*.018-.42,uZ),uS[t]).x,0.,0.,1.); }`;
const SCENE_FS = k => COMMON + '#define uKind ' + k + '\n' + MAP_SRC + CRAFT_SRC + `
layout(location=0) out vec4 o; layout(location=1) out vec4 oN; layout(location=2) out vec4 oA;
uniform sampler2D uSign; uniform float uWet;
uniform sampler2D uSh; uniform vec3 uSC[2],uSR,uSU; uniform vec2 uSH;
// far layers: three skylines standing at 95, 210 and 430 metres each side, so they slide past at different rates
vec4 skyline(vec3 ro,vec3 rd,float tmax){
  for(int i=0;i<3;i++){
    float D=i==0?95.:(i==1?210.:430.), t=(sign(rd.x)*D-ro.x)/(abs(rd.x)<1e-4?1e-4:rd.x);
    if(t<=0.||t>tmax||t>2600.) continue;
    vec3 p=ro+rd*t; float sc=i==0?16.:(i==1?30.:64.), u=p.z/sc+sign(rd.x)*31.+float(i)*57.;
    float H=D*.055;
    if(uKind==0){ float c=floor(u*1.6),f=fract(u*1.6),a=abs(f-.5)*2.,ty=floor(h1(c+5.)*5.999),k=.5+3.0*h1(c)*step(.32,h1(c+3.));
      float sh=ty<1.?1.:ty<2.?1.-.42*f:ty<3.?.55+.45*(1.-a):ty<4.?(a<.35?1.:a<.7?.78:.55):ty<5.?.72+.28*sqrt(max(1.-a*a,0.)):(a<.28?.52:1.-.18*step(.5,f));
      H*=k*sh; H=max(H,D*.05*N(vec2(u*1.7,9.))*2.); }
    else if(uKind==1){ float c=N(vec2(u*1.1,3.)); H*=.5+3.6*c*c+.5*abs(fract(u*1.3)-.5); }
    else { float c=floor(u*2.6); H*=.7+3.4*h1(c)*h1(c+9.)+.6*N(vec2(u,5.)); }
    if(p.y<-1.||p.y>H) continue;
    float far=1.-exp(-t*(i==0?.0026:.0022));
    vec3 c=mix(uRock*(uHor*.4+uTop*.4)*(.45+.5*p.y/H),uHor*.82,clamp(far+.12*float(i),0.,.93));
    if(uKind!=1){ vec2 g=vec2(p.z*.8,p.y*.7); float w=step(.80,h1(dot(floor(g),vec2(1.7,9.3))))*step(.25,fract(g.x))*step(.35,fract(g.y));
      c+=(uKind==0?vec3(1.,.55,.25):vec3(.2,1.,.75))*w*exp(-t*.006)*(uKind==0?.35+uGlow*.25:.9); }
    return vec4(c,t);
  }
  return vec4(0.,0.,0.,-1.);
}
float wave(vec2 p){
  if(!E(1)) return 0.;
  float t=uTime;
  float h=sin(p.x*.21+p.y*.13+t*1.1)*.34+sin(-p.x*.17+p.y*.33+t*1.5)*.22;
  h+=(N(p*.55+t*1.1)-.5)*.75+(N(p*1.3-t*1.6)-.5)*.28;
  return h;
}
vec3 sky(vec3 d){
  if(!E(4)) return vec3(.42,.47,.5);
  float y=max(d.y,0.);
  float s=max(dot(d,uL),0.);
  vec3 c=mix(uHor,uTop,1.-exp(-y*4.2));
  c=mix(c,uHor*vec3(1.05,.92,.9),exp(-y*14.)*.6);
  if(E(14)){
    vec3 bR=vec3(.088,.203,.506); float bM=.16, am=1./(y+.10), g=.76;
    vec3 tau=bR*am*.35+bM*am*.25;
    vec3 sT=exp(-(bR*.35+bM*.2)/(max(uL.y,.05)+.10));
    float lum=dot(uSun,vec3(.3,.5,.2)), pM=(1.-g*g)/pow(1.+g*g-2.*g*s,1.5)*.25;
    vec3 white=mix(vec3(lum),uSun,.45)*(uGlow>0.?.16:1.);
    vec3 at=white*.36*sT*(bR*.75*(1.+s*s)+bM*min(pM,3.))/(bR+bM)*(1.-exp(-tau));
    c=mix(c,at,.62);
  }
  c+=uSun*(pow(s,6.)*.045+pow(s,48.)*.10+pow(s,420.)*.5);
  if(gVol) return c+uSun*7.*smoothstep(.9992,.9997,s);
  vec2 q=d.xz/(y+.16)*7.+uTime*.25;
  float cl=smoothstep(.62-uCloud,.92-uCloud*.6,fbm(q*vec2(.8,1.9)));
  float edge=smoothstep(.62-uCloud,.92-uCloud*.6,fbm(q*vec2(.8,1.9)+uL.xz*2.5));
  vec3 cc=mix(uTop*.55+uHor*.4,uHor*.8+uSun*.16*(.35+pow(s,4.)),clamp(1.-edge*.8,0.,1.));
  c=mix(c,cc,cl*smoothstep(.0,.14,d.y)*.85);
  c+=uSun*7.*smoothstep(.9992,.9997,s)*(1.-cl*.8);
  return c;
}
float N3(vec3 p){ float i=floor(p.z),f=p.z-i; f=f*f*(3.-2.*f); return mix(N(p.xy+i*vec2(37.3,17.7)),N(p.xy+(i+1.)*vec2(37.3,17.7)),f); }
float puff(vec3 p,bool fine){
  float h=(p.y-120.)/95.; if(h<0.||h>1.) return 0.;
  vec3 q=vec3(p.x+uTime*3.,p.z,p.y)*vec3(.0105,.0105,.022);
  float d=N3(q)*.62+N3(q*2.3+5.)*.27; if(fine) d+=(N3(q*5.6+9.)-.5)*.20+(N3(q*12.+3.)-.5)*.10;
  float shape=smoothstep(0.,.18,h)*smoothstep(1.,.35,h);
  return clamp((d*shape-(.455-uCloud*.75))*4.2,0.,1.);
}
vec3 clouds(vec3 ro,vec3 rd,vec3 bg,float j){
  if(rd.y<.03) return bg;
  float a=(120.-ro.y)/rd.y,b=min((215.-ro.y)/rd.y,a+900.),st=(b-a)/18.,T=1.; vec3 c=vec3(0.);
  float s=max(dot(rd,uL),0.), ph=.55+1.5*pow(s,8.)+.5*pow(s,2.);
  for(int i=0;i<18;i++){
    vec3 p=ro+rd*(a+st*(float(i)+j)); float d=puff(p,true);
    if(d>.01){
      float od=puff(p+uL*14.,false)*1.0+puff(p+uL*38.,false)*1.4, li=exp(-od*1.6)*(1.-.55*exp(-d*5.));
      float al=1.-exp(-d*min(st,24.)*.075);
      vec3 e=uSun*.30*li*ph+(uTop*.55+uHor*.35)*(.55+.45*clamp((p.y-120.)/95.,0.,1.));
      c+=T*al*e; T*=1.-al; if(T<.03)break;
    }
  }
  float far=exp(-a*.0011)*smoothstep(.03,.10,rd.y);
  return mix(bg,bg*T+c,far);
}
float occ(int c,vec2 q,float d){ // 1 when the map holds something nearer the sun than d
  q=clamp(q*.5+.5,.002,.998); return textureLod(uSh,vec2((q.x+float(c))*.5,q.y),0.).r-d; }
float shadow(vec3 p,bool fine,float j){
  if(!E(17)) return 1.;
  int c=0; vec3 l=p-uSC[0]; vec2 q=vec2(dot(l,uSR),dot(l,uSU))/uSH.x;
  if(max(abs(q.x),abs(q.y))>.96){ c=1; l=p-uSC[1]; q=vec2(dot(l,uSR),dot(l,uSU))/uSH.y; if(max(abs(q.x),abs(q.y))>.97) return 1.; }
  float d=dot(l,uL)+(c==0?.07:.75), H=c==0?uSH.x:uSH.y;
  if(!fine||!E(5)) return occ(c,q,d)>0.?0.:1.;
  // soft edges: the further away the blocker, the wider the blur
  float n=0.,sum=0.,a0=j*6.283; for(int i=0;i<7;i++){ float a=a0+float(i)*2.4,k=occ(c,q+vec2(cos(a),sin(a))*sqrt((float(i)+.5)/7.)*.7/H,d); if(k>0.){n+=1.;sum+=k;} }
  if(n<.5) return 1.; float w=clamp(sum/n*.045,c==0?.03:.25,1.3)/H, s=0.;
  for(int i=0;i<14;i++){ float a=a0+float(i)*2.4; s+=occ(c,q+vec2(cos(a),sin(a))*sqrt((float(i)+.5)/14.)*w,d)>0.?0.:1.; }
  return s/14.;
}
vec3 sign_(vec2 u,float row,float t){ if(row>.5&&row<1.5) u.x=fract(u.x-uTime*.35); return pow(textureLod(uSign,vec2(u.x,(u.y+row)*.25),clamp(log2(t*.10),0.,5.)).rgb,vec3(2.2))*2.2; }
// how much of the light at l is hidden from p by craft j (treated as a flat ellipsoid that turns with it)
float hid(vec3 p,vec3 l,int j){ vec3 a=p-uP[j].xyz,b=l-uP[j].xyz; if(dot(a,a)>120.) return 1.; a.xz=R(uYaw[j])*a.xz; b.xz=R(uYaw[j])*b.xz; a.xy=R(uP[j].w)*a.xy; b.xy=R(uP[j].w)*b.xy;
  vec3 k=1./vec3(1.5,.26,2.3); a*=k; b*=k; vec3 d=b-a; float u=clamp(-dot(a,d)/dot(d,d),0.,1.); return smoothstep(.70,1.20,length(a+d*u)); }
// direct light from lamp posts and engines, with moving shadows cast by every craft
vec3 lamps(vec3 p,vec3 n,vec3 rd,vec3 alb,float ro,float me,int own){
  int j0=0,j1=1; float e0=1e6,e1=1e6; for(int j=0;j<6;j++){ if(j==own) continue; vec3 q=p-uP[j].xyz; float e=dot(q,q); if(e<e0){e1=e0;j1=j0;e0=e;j0=j;} else if(e<e1){e1=e;j1=j;} } // the two nearest craft
  vec3 sum=vec3(0.); float ni=uGlow>0.?1.:.30, zc=floor(p.z/14.)*14.+7.;
  for(int i=0;i<10;i++){ vec3 l,c; int skip=-1;
    if(i<4){ float z=zc+(i<2?0.:(p.z>zc?14.:-14.)),sd=i%2==0?1.:-1.; if(gapD(z)>0.) continue; float x=sd*(hw(z)-.25); l=vec3(cx(z)+x,cy(z)+x*bank(z)+1.15,z); c=(uKind==0?vec3(1.,.55,.22):uKind==1?vec3(.45,.8,1.):vec3(.15,1.,.72))*5.5; }
    else { skip=i-4; l=uP[skip].xyz+vec3(0.,.0,-2.9); c=uFin[skip]*(2.6+(skip==0?uBoost*6.:0.)); }
    vec3 d=l-p; float d2=dot(d,d); if(d2>170.) continue; d/=sqrt(d2); float nl=max(dot(n,d),0.); if(nl<=0.) continue;
    float at=(1.-smoothstep(60.,170.,d2))/(1.+d2*.30), sh=1.;
    if(E(24)) for(int n=0;n<2;n++){ int j=n==0?j0:j1; if(j!=skip) sh*=hid(p,l,j); }
    float a=max(ro*ro,.03),nh=max(dot(n,normalize(d-rd)),0.),k=nh*nh*(a*a-1.)+1.;
    sum+=c*ni*at*sh*nl*(alb*(1.-me)+mix(vec3(.04),alb,me)*min(a*a/(3.14*k*k),30.)*.8); }
  return sum;
}
float deck(vec2 q){ // height for the deck's normal map: plates, seams, grain
  vec2 g=abs(fract(q*vec2(.38,.16))-.5);
  return -.10*smoothstep(.47,.5,max(g.x,g.y*1.0))+N(q*9.)*.035+N(q*2.)*.10;
}
void main(){
  gM=maskAt(gl_FragCoord.x);
  vec2 uv=(gl_FragCoord.xy*2.-uRes)/uRes.y;
  vec3 ro=uRo,rd=uCam*normalize(vec3(uv,uFoc)),col=vec3(0.),thr=vec3(1.);
  float T0=400.; bool own=false; oN=vec4(0.); oA=vec4(0.);
  float dith=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
  for(int b=0;b<2;b++){
    float t=.05,m=0.; vec2 h;
    int lim=b==0?110:46; float far=b==0?300.:130.;
    for(int i=0;i<110;i++){ if(i>=lim)break;
      h=map(ro+rd*t); if(h.x<.0008*t+.002){m=h.y;break;}
      t+=min(h.x,9.); if(t>far)break;
    }
    if(rd.y<-.0005&&ro.y>.8){
      float ts=-ro.y/rd.y;
      for(int i=0;i<4;i++){vec3 q=ro+rd*ts; ts+=(q.y-wave(q.xz)*smoothstep(170.,20.,ts))/max(-rd.y,.12)*.8;}
      if(ts>0.&&ts<520.&&(m<.5||ts<t)){t=ts;m=9.;}
    }
    if(b==0){T0=m>.5?t:400.;}
    vec4 sl=skyline(ro,rd,m>.5?t:1e5); if(sl.w>0.){ if(b==0)T0=min(sl.w,399.); col+=thr*sl.rgb; break; }
    gVol=b==0&&E(15)&&E(4); vec3 bg=sky(rd); if(gVol) bg=clouds(ro,rd,bg,dith); gVol=false;
    if(m<.5){col+=thr*bg;break;}
    vec3 p=ro+rd*t,n,alb=vec3(.5),emi=vec3(0.),sc=vec3(0.); float gl=40.,sp=.25,F0=.04,wet=0.,thin=0.;
    int craftId=-1; if(m>19.5){craftId=int(m/20.+.01)-1;m=mod(m+.01,20.); if(b==0)own=true;}
    float ao=1.,cr=.4,cm=0.; vec3 ng=vec3(0.,1.,0.);
    bool sea=abs(m-9.)<.5;
    if(sea){
      float e=.06+t*.006,fd=smoothstep(170.,20.,t);
      float w0=wave(p.xz); n=vec3(w0-wave(p.xz+vec2(e,0.)),e/max(fd,.04),w0-wave(p.xz+vec2(0.,e)));
      if(E(2)){float k=.35*fd,a0=N(p.xz*4.+uTime*3.);n.xz+=vec2(a0-N(p.xz*4.+uTime*3.+vec2(.5,0.)),a0-N(p.xz*4.+uTime*3.+vec2(0.,.5)))*k*e*3.;}
      n=normalize(n);
      alb=uSea; F0=.03; gl=260.; sp=1.6; wet=1.;
      float crest=smoothstep(.15,.95,w0);
      if(E(7)) sc=uSea*6.+vec3(.0,.12,.10); sc*=crest*.9;
      alb=mix(alb,vec3(.75),smoothstep(.55,.95,w0+N(p.xz*2.4)*.4-.12)*.5*fd);
    } else {
      // edge direction (4 samples) and ambient occlusion (5) share one loop, which keeps the program small
      vec3 ns=vec3(0.); float e0=.002+t*.0006,aq=0.,as=1.; vec2 wl=vec2(0.); n=vec3(0.,1.,0.);
      for(int i=min(uMask,0);i<9;i++){ if(i>3&&!E(3)) break; vec3 k=.5773*(2.*vec3((((i+3)>>1)&1),((i>>1)&1),(i&1))-1.); float d=.02+.17*float(i-3); float h0=map(i<4?p+k*e0:p+n*d).x;
        if(i<4){ ns+=k*h0; if(i==3){ n=normalize(ns); wl=gF; } } else { aq+=(d-h0)*as; as*=.72; } }
      ao=clamp(1.-1.05*aq,.08,1.); vec3 l=vec3(0.),o=n; mat3 M=mat3(1.);
      if(craftId>=0){ float ct,e=.003+t*.0004; vec3 g=vec3(0.),w=n; for(int i=min(uMask,0);i<5;i++){ vec3 k=i<4?.5773*(2.*vec3((((i+3)>>1)&1),((i>>1)&1),(i&1))-1.):vec3(0.); vec2 c=craft(toC(p+k*e,craftId,ct),uShp[craftId]); if(i<4) g+=k*c.x; else m=c.y; }
        n=normalize(g+w*1e-5); if(dot(n,w)<.2) n=w; l=toC(p,craftId,ct); for(int i=min(uMask,0);i<3;i++){ vec3 a=vec3(i==0,i==1,i==2); M[i]=(toC(p+a*.01,craftId,ct)-l)*100.; } o=M*n; }
      ng=n;
      if(m<1.5){
        vec2 q=vec2(p.x-cx(p.z),p.z);
        float fade=smoothstep(70.,8.,t);
        if(E(2)){float e=.05,d0=deck(q);n=normalize(n+vec3(d0-deck(q+vec2(e,0.)),0.,d0-deck(q+vec2(0.,e)))/e*.55*fade);}
        float g=fbm(q*vec2(.5,.35));
        alb=mix(vec3(.055,.085,.095),vec3(.13,.15,.15),g);
        wet=0.; if(E(25)){ wet=smoothstep(.36,.62,fbm(q*vec2(.32,.12)+9.)); wet=mix(wet,.62+.38*wet,uWet);
          if(uWet>.5&&t<40.){ vec2 g=q*3.,c0=floor(g),f=fract(g)-.5; float hh=h1(dot(c0,vec2(3.7,9.1))),a=fract(uTime*1.3+hh),d=length(f); n.xz+=f/max(d,.05)*sin((d-a*.5)*45.)*exp(-abs(d-a*.5)*16.)*(1.-a)*.16*smoothstep(40.,8.,t); n=normalize(n); } } // rain rings
        alb*=1.-.45*wet; F0=mix(.035,.09,wet); gl=mix(26.,300.,wet); sp=mix(.2,1.5,wet);
        float ax=abs(q.x);
        alb=mix(alb,vec3(.85,.78,.68),smoothstep(.06,.0,abs(ax-hw(q.y)+.8)-.13));
        float cur=abs(q.x-sin(q.y*.09)*2.6)-.42;               // the current band
        float dash=smoothstep(.1,.25,abs(fract(q.y*.11-uTime*.8)-.5));
        emi+=mix(uFin[0],vec3(1.,.8,.55),.25)*smoothstep(.10,.0,cur)*(.25+.7*dash)*(.35+.65*smoothstep(-.42,-.2,cur));
        float gz=gapD(q.y);
        if(gz>0.){ float st=step(.5,fract((q.y+ax*1.2)*.5)),e=step(hw(q.y)-.95,ax); alb=mix(alb,mix(vec3(.9,.86,.78),vec3(.85,.07,.03),st),e); emi+=vec3(1.,.10,.04)*e*st*.9; }
        { float k=floor(q.y/uRy.x),l=q.y-k*uRy.x-uRy.y,b=step(abs(q.x-debX(k)),1.5)*step(-46.,l)*step(l,-4.); emi+=vec3(1.,.09,.03)*b*step(.72,fract(l*.16))*(1.2+.8*sin(uTime*9.)); }
        // cross bars give the eye something to count
        alb=mix(alb,vec3(.62,.60,.56),step(hw(q.y)-2.0,ax)*step(ax,hw(q.y)-1.25)*step(.5,fract(q.y*.25)));
        // boost strip: ripples of light running forward, like a wave drawn up a beach
        float pk=floor(q.y/uPd.x),lx=q.x-padX(pk),l=q.y-pk*uPd.x-uPd.y;
        if(l>-1.&&l<17.&&abs(lx)<2.0){
          float in0=smoothstep(1.75,1.6,abs(lx))*smoothstep(0.,.3,l)*smoothstep(16.,15.4,l);
          float arc=fract((l+lx*lx*.8)*.25-uTime*1.6);
          float g2=smoothstep(.55,.62,arc)*smoothstep(1.,.93,arc);
          alb=mix(alb,vec3(.02,.05,.03),in0);
          emi=mix(emi,vec3(.55,1.,.08)*(.05+1.7*g2),in0); wet*=1.-in0;
          emi+=vec3(.55,1.,.08)*1.5*smoothstep(.09,.0,abs(abs(lx)-1.82))*step(0.,l)*step(l,16.);
        }
      } else if(craftId>=0){
        vec4 k=uShp[craftId]; float ax=abs(l.x),nr=smoothstep(30.,9.,t),ci=float(craftId); vec3 team=pow(uFin[craftId],vec3(1.35))*.46+.004,carbon=vec3(.020,.022,.026),steel=vec3(.40,.385,.37);
        F0=.05; gl=90.; sp=.8;
        if(m>6.5&&m<7.5){ // exhaust: white-hot middle, blue shoulder, dark turbine blades
          float r=ax<k.z*.55?max(ax/(k.y*.58),abs(l.y-.05)/.08):length(vec2(ax-k.z,l.y+.07))/.165,sw=ax<k.z*.55?smoothstep(.36,.46,abs(fract(ax*9.)-.5)):smoothstep(.10,.35,abs(fract(atan(l.y+.07,ax-k.z)*1.432)-.5))*step(.28,r);
          float hot=(1.+uBoost*2.2*step(ci,.5))*(.92+.08*sin(uTime*43.+ci*2.)); alb=vec3(.02); cr=.5;
          emi=(mix(vec3(.10,.34,1.),vec3(1.,.93,.84),smoothstep(.75,.0,r))*mix(3.6,.55,smoothstep(.1,1.,r))+uFin[craftId]*.8*smoothstep(.5,1.,r))*hot*(ax<k.z*.55?1.-.75*(1.-sw)*0.-.8*sw:.35+.65*sw);
        } else {
          // body panels: staggered plates, each with its own tone and shine
          vec2 q=abs(o.y)>.5?vec2(ax,l.z):vec2(l.y+.1,l.z),sz=abs(o.y)>.5?vec2(.34,.56):vec2(.24,.56); if(m>2.5&&m<3.5) sz=vec2(.52,.40);
          vec2 g=q/sz; g.y+=.37*floor(g.x); vec2 c0=floor(g),f=(.5-abs(fract(g)-.5))*sz; float e=min(f.x,f.y),id=h1(dot(c0,vec2(3.7,11.3))+ci*5.),seam=smoothstep(.020,.007,e)*nr,edge=smoothstep(.10,.0,e)*nr;
          float grime=N(vec2(l.x*13.+l.y*9.,l.z*1.3)),fine=N(l.xz*31.+l.y*17.),front=smoothstep(.25,.8,o.z);
          if(m>13.5){ // bare metal, blued and browned by heat towards the tail
            float ht=smoothstep(-.6,-2.1,l.z); alb=mix(steel,mix(vec3(.36,.22,.13),vec3(.17,.19,.30),smoothstep(.35,.65,fract(l.z*3.1+.2*grime))),ht*.8); cm=.95; cr=.27+.22*fine; F0=.3;
            alb*=1.-.45*smoothstep(.4,.8,grime)*ht;
          } else if(m>11.5){ // carbon: a woven sheen, dusty low down
            float wv=step(.5,fract(l.x*9.+l.z*9.))*nr; alb=carbon*(.8+.7*wv)+.018*smoothstep(.0,-.3,l.y)*grime; cr=.30+.16*wv+.14*fine; cm=.0; F0=.05; if(abs(l.y-.68)<.12&&l.z<-2.2) emi+=vec3(1.,.03,.015)*2.2*step(abs(fract(ax*3.2)-.5),.28); // tail lights along the blade
          } else if(m>5.5){ // canopy: smoked glass in a frame, instruments glowing low inside
            float fr0=smoothstep(.028,.016,min(abs(l.z+.28),min(abs(l.z-.34),ax))); alb=mix(vec3(.008,.012,.016),carbon*1.5,fr0); F0=.09; cr=mix(.035,.4,fr0); emi+=vec3(.05,.35,.42)*(1.-fr0)*smoothstep(.40,.33,l.y)*smoothstep(-.1,.4,l.z)*.25;
          } else {
            vec3 pale=vec3(.33,.32,.30)*(.78+.40*id); float tm=0.,wh=0.; bool wing=m>2.5;
            if(wing){ // wing: team colour, carbon leading edge, pale stripe, number; dark underneath
              float s0=clamp(ax/2.25,0.,1.),zz=(l.z+.55+s0*.85)/mix(.95,.16,s0); alb=team*(.82+.3*id);
              if(l.y<.02||ax>1.6){ alb=mix(alb,carbon*2.,smoothstep(.70,.74,zz)); wh=smoothstep(.030,.018,abs(ax-1.72)-.045)+smoothstep(.030,.018,abs(ax-1.88)-.015); alb=mix(alb,vec3(.50,.48,.44),clamp(wh,0.,1.)*step(zz,.70)); if(o.y<-.3) alb=carbon*2.2; }
              else { alb=mix(alb,carbon*2.2,step(.5,fract((l.z+l.y*1.6)*2.4))*step(.62,l.y)); } }
            else { alb=id<.20?carbon*2.6:id<.36?vec3(.15,.155,.16):pale;
              float pod=step(k.z-.30,ax);
              if(pod>.5) tm=smoothstep(.015,.0,abs(l.z+.18)-.20); else { int lv=craftId%3; tm=lv==0?smoothstep(.015,.0,abs(l.z-.62+ax*1.5)-.24):lv==1?smoothstep(.015,.0,abs(ax-.13)-.055):smoothstep(.015,.0,abs(l.z+1.15+ax*.6)-.42); tm=max(tm,smoothstep(k.x*.66,k.x*.66+.02,l.z)); wh=lv==0?smoothstep(.02,.0,abs(l.z-1.0+ax*1.5)-.045):0.; }
              alb=mix(alb,team,tm); alb=mix(alb,vec3(.46,.44,.41),wh); if(l.z>k.x*.90){ alb=steel; cm=.9; }
              if(pod>.5) alb=mix(alb,vec3(.75,.50,.03)*mix(.12,1.,step(.5,fract((l.z+l.y)*7.))),smoothstep(.01,.0,abs(l.z+.50)-.035)*nr);                    // hazard tape by the hot section
              for(int i=min(uMask,0);i<2;i++){ vec2 h=vec2(ax-(i==0?k.y*.55:k.z),l.z+(i==0?1.35:.95))/vec2(.10,.17); if(o.y>.4&&abs(h.x)<1.&&abs(h.y)<1.) alb=mix(alb,carbon,.9*step(.45,fract(h.y*2.5))); } }   // louvred vents
            if(wing&&o.y>.3&&l.y<.1&&ax>k.z+.30){ // race number, drawn as bars
              vec2 u=vec2((l.x>0.?1.:-1.)*(ax-k.z-.56),l.z+.95+.1*ax)/vec2(.15,.24); int nn=craftId==0?7:craftId*2+1,b=nn==7?7:nn==3?79:nn==5?109:nn==9?111:nn==1?6:79; // bars lit, from the top round to the middle
              float w=.0; if(abs(u.x)<1.2&&abs(u.y)<1.2) for(int i=min(uMask,0);i<7;i++) if(((b>>i)&1)==1){ vec2 a=i==0?vec2(0.,1.):i==1?vec2(.8,.5):i==2?vec2(.8,-.5):i==3?vec2(0.,-1.):i==4?vec2(-.8,-.5):i==5?vec2(-.8,.5):vec2(0.); vec2 z=abs(u-a)-(i==0||i==3||i==6?vec2(.92,.16):vec2(.18,.58)); w=max(w,smoothstep(.05,.0,max(z.x,z.y))); }
              alb=mix(alb,vec3(.66,.64,.60),w); if(abs(u.x)<1.35&&abs(u.y)<1.3) seam=0.; }
            cr=.30+.16*id; cm=max(cm,.0);
            // use: chipped front edges, soot blown back from the engines, dirt in the seams
            float chip=smoothstep(.70,.78,fine*.55+grime*.35+front*.32); alb=mix(alb,steel*.8,chip*nr); cm=mix(cm,.9,chip*nr); cr=mix(cr,.36,chip);
            alb*=1.-.55*smoothstep(.45,.85,grime)*smoothstep(.6,-1.6,l.z); alb*=1.-.35*edge*smoothstep(.3,.7,grime+.2); cr+=.25*smoothstep(.5,.8,grime);
          }
          if(m<3.5||m>13.5){ alb*=1.-.80*seam; if(E(2)){ vec2 a=(fract(g)-.5)*2.; vec3 bv=abs(o.y)>.5?vec3(a.x*sign(l.x)*step(f.x,f.y),0.,a.y*step(f.y,f.x)):vec3(0.,a.x*step(f.x,f.y),a.y*step(f.y,f.x)); n=normalize(n+(bv*M)*.30*smoothstep(.035,.012,e)*nr); } }
          if(!E(16)) cr=.35;
        }
      } else if(m<2.5){
        alb=vec3(.82,.76,.67); F0=.07;gl=120.;sp=1.;
      } else if(m<3.5||(m>4.5&&m<5.5)){
        vec3 f=uFin[0]; thin=1.;
        alb=f*.75; sp=.6; gl=60.;
        float a=fract(atan(p.x-cx(p.z),p.y-cy(p.z)+.8)*13./6.283);
        float rib=smoothstep(.30,.48,abs(a-.5)); alb*=1.-.35*rib;
        float back=max(dot(-n,uL),0.)+max(dot(n,uL),0.)*.35;
        if(E(7)) sc=f*f*(.30+1.5*back+1.4*pow(max(dot(rd,uL),0.),3.))*(1.-.55*rib);
        emi+=f*uGlow*(.5+.5*rib);
      } else if(m<4.5){
        float g=fbm(p.xz*.7+p.y*1.7);
        if(E(12)){ float b=fract(p.y*.21+g*.5); g=mix(g,b,.45)*mix(.7,1.25,clamp(n.y*.5+.5,0.,1.)); }
        alb=uRock*(.55+.8*g); sp=.12;gl=18.; if(uKind==2) emi+=vec3(.05,.9,.65)*smoothstep(.72,.95,N(p.xy*vec2(1.4,.5)+p.z))*smoothstep(26.,2.,p.y)*.7;
        if(E(2)){vec2 a=p.xy*1.6+p.z,c2=p.zy*1.6+p.x;n=normalize(n+vec3(N(a)-.5,N(a+9.)-.5,N(c2)-.5)*(uKind==1?.35:1.1)*smoothstep(150.,20.,t));}
        alb*=mix(.35,1.,smoothstep(.3,2.4,p.y+g));
        if(uKind==1){sp=.9;gl=90.;F0=.05;
          if(E(7)){float th=clamp(map(p+uL*1.6).x+1.9,0.,2.)*.5; sc=vec3(.05,.42,.58)*(.18+th*.9+pow(max(dot(rd,uL),0.),4.)*.6);}}
      } else if(m<6.5){alb=vec3(.015,.03,.035);F0=.12;gl=400.;sp=3.;}
      else if(m<8.5){alb=vec3(.72,.66,.58);gl=80.;sp=.6; if(abs(abs(p.x-cx(p.z))-hw(p.z)-.05)<.35&&gapD(p.z)<=0.) emi=(uKind==0?vec3(1.,.55,.22):uKind==1?vec3(.35,.8,1.):vec3(.15,1.,.72))*3.2*smoothstep(1.25,1.05,abs(mod(p.z,14.)-7.)); }
      else if(m<10.5){emi=(uKind==0?vec3(1.,.55,.22)*2.4:uKind==1?vec3(.35,.8,1.)*1.6:vec3(.15,1.,.72)*3.0);}
      else if(m<11.5){ // drowned tower
        float kz=floor(p.z/46.),sd=p.x>cx(p.z)?1.:-1.,id=kz*2.+sd*.5,h=h1(id),H=18.+h*36.,hy=p.y/H,pc=floor(h1(id+31.)*5.999),ty=floor(h1(id+23.)*7.999);
        float g=fbm(p.xz*.6+p.y*.5);
        vec3 pa=pc<1.?vec3(.50,.22,.14):pc<2.?vec3(.60,.55,.47):pc<3.?vec3(.16,.33,.34):pc<4.?vec3(.55,.38,.16):pc<5.?vec3(.24,.26,.33):vec3(.62,.36,.33);
        alb=pa*(.55+.7*g);
        vec2 ce=vec2(cx((kz+.5)*46.)+sd*(17.+(4.+h*5.)*1.35+h1(id+3.)*17.),(kz+.5)*46.),rv=p.xz-ce;
        vec4 fa=facade(wl,id); vec2 w=vec2(fa.w*91.,fa.w*37.); float wi=fa.z;
        alb*=fa.y<.5?1.:fa.y<1.5?1.12:fa.y<2.5?.62:.86; if(fa.y>.5&&fa.y<1.5&&fa.x>.2) alb=mix(alb,pa*1.5,.5);
        wi*=step(abs(n.y),.6)*smoothstep(170.,50.,t)*step(hy,.97);
        alb=mix(alb,vec3(.05,.07,.08),wi*.85); F0=mix(.04,.3,wi); gl=140.; sp=.4+wi;
        vec3 li=h1(id+41.)>.35?vec3(1.,.5,.2):vec3(.35,.85,1.);
        emi+=li*(.55+.45*fract(fa.w*7.3))*wi*step(.66-.12*uGlow/(uGlow+1.),fract(fa.w*53.7+h))*(1.3+uGlow*.6);
        if(E(22)&&h1(id+53.)>.3&&(ty<1.||(ty>1.5&&ty<3.5)||ty>5.5)){ vec2 sg=vec2(dot(rv,normalize(vec2(-n.z,n.x)+1e-4)),p.y-H*.42)/vec2(6.4,1.6); // unlit sign on the wall
          if(abs(sg.x)<.5&&abs(sg.y)<.5&&abs(n.y)<.5){ emi=sign_(sg+.5,floor(h1(id+59.)*3.999),t)*1.5+.01; alb=vec3(0.); F0=.0; } }
        if(h1(id+43.)>.5) emi+=(h1(id+47.)>.5?vec3(1.,.30,.16):vec3(.15,.95,.80))*smoothstep(.012,.0,abs(hy-.80))*2.2;   // glowing crown
        alb=mix(alb,vec3(.07,.13,.07),smoothstep(9.,1.,p.y+g*9.-3.)*.75);                                             // weed above the waterline
        alb*=mix(.35,1.,smoothstep(.3,2.8,p.y+g));
      }
      else if(m>18.5){ // landmark: its colour comes from its own grid
        float ce=uKind==2?34.:46.,id=floor(p.z/ce)*2.+(p.x>cx(p.z)?.5:-.5),g; int lm=max(mark(id),0); vec3 k=mspace(p-n*.1,lm,id,g); float hy=k.y/MH[lm].y;
        alb=pow(min(textureLod(uPaint,muv(k,lm,vec3(64.,96.,64.)),0.).rgb*2.,1.),vec3(2.2))*.72; float gr=fbm(p.xy*.9+p.z*.8); alb*=.70+.6*gr; sp=.3; gl=30.;
        if(E(2)){ vec2 a=p.xy*1.3+p.z,c2=p.zy*1.3+p.x; n=normalize(n+vec3(N(a)-.5,N(a+9.)-.5,N(c2)-.5)*(lm==0&&hy>-.55?.15:.55)*smoothstep(150.,20.,t)); }
        if(uKind==1) alb=mix(alb,vec3(.62,.74,.80),smoothstep(.35,.75,n.y+gr*.3)*.9);                                       // snow on ledges and decks
        if(lm==0&&hy>.66&&hy<.84&&length(k.xz)<9.) emi+=vec3(1.,.72,.30)*(1.4+uGlow*2.)*(.6+.4*pow(.5+.5*sin(uTime*2.1+atan(k.x,k.z)),6.)*3.);   // the lamp turns
        if(lm==1&&uGlow>0.&&hy>.25&&hy<.62&&k.z<-13.) emi+=vec3(1.,.55,.22)*step(.55,h1(dot(floor((k.zy+k.xx*.7)*.45),vec2(3.1,7.7))))*step(abs(n.y),.4)*1.1;            // cabin lights left on
        if(lm==2){ vec2 nk=R(h1(id+3.)*6.283)*n.xz; vec2 w=vec2(abs(nk.x)>abs(nk.y)?k.z:k.x,k.y)/vec2(3.6,4.4),f=abs(fract(w)-.5),c0=floor(w); // window openings cut into the walls
          float wi=smoothstep(.30,.26,f.x)*smoothstep(.33,.29,f.y)*step(abs(n.y),.55)*step(hy,.86)*smoothstep(170.,60.,t),r=h1(dot(c0,vec2(3.1,7.7))+id+step(abs(nk.x),abs(nk.y))*17.);
          alb=mix(alb,vec3(.03,.045,.05),wi*.9); F0=mix(.04,.2,wi); emi+=mix(vec3(1.,.5,.2),vec3(.3,.85,1.),step(.93,r))*wi*step(.74-.1*step(.01,uGlow),r)*(.45+uGlow*1.0)*(.5+.5*fract(r*31.)); }
        alb=mix(alb,vec3(.06,.10,.06),smoothstep(5.,1.,p.y+gr*5.-2.)*(uKind==1?.2:.7)); alb*=mix(.35,1.,smoothstep(.3,2.8,p.y+gr)); }
      else if(m>16.5){ int j=0; for(int i=1;i<3;i++) if(length(p-uQ[i].xyz)<length(p-uQ[j].xyz)) j=i; vec3 l=p-uQ[j].xyz; l.xz=R(uQr[j].x)*l.xz;
        if(m<17.5){ alb=j==0?vec3(.72,.50,.10):j==1?vec3(.16,.34,.42):vec3(.62,.60,.55); alb*=.7+.5*N(l.xz*9.+l.y*5.); alb=mix(alb,vec3(.06),step(.5,fract((l.z+l.x)*1.6))*step(l.y,-.02)*.8); F0=.05; sp=.5; }
        else { float ind=uQr[j].w; emi=vec3(1.,.05,.02)*(1.2+5.*uQr[j].z); if(abs(ind)>.5&&l.x*ind>0.) emi=vec3(1.,.5,.05)*6.*step(.5,fract(uTime*2.6)); } }
      else if(m>15.5){ alb=vec3(.02); vec2 u=vec2(p.x-cx(p.z),p.y-cy(p.z)-5.85)/vec2(5.4,1.24)+.5; if(E(22)&&rd.z>0.){ float k=floor(p.z/(uKind==2?46.:uKind==1?93.333:70.)); emi=sign_(clamp(u,.005,.995),mod(k,4.),t)*1.35; } F0=.0; }
      else if(m>14.5){emi=vec3(1.,.08,.03)*(3.+3.*sin(uTime*11.));}
      else if(m<12.5){alb=vec3(.035,.04,.045);gl=60.;sp=.7;F0=.06;}
      else { // tunnel shell and ice gates
        float g=fbm(p.xz*.5+p.y*1.1); alb=uRock*(.5+.6*g); sp=.3; gl=30.;
        float a=abs(p.x-cx(p.z)); vec2 e=vec2(fract(p.z/16.),p.y-cy(p.z));
        if(uKind==1){ sp=1.;gl=120.;F0=.06; if(E(7)) sc=vec3(.05,.42,.58)*(.35+.5*pow(max(dot(rd,uL),0.),2.)); }
        else if(m<13.5) emi+=(uKind==0?vec3(1.,.45,.16):vec3(.12,1.,.7))*smoothstep(.16,.0,abs(e.y-1.2))*1.6;
      }
    }
    vec3 sp0=p+n*(.03+t*.001)+(thin>.5?uL*.35:vec3(0.));
    float sh=shadow(sp0,b==0,dith);
    float nl=max(dot(n,uL),0.);
    float ro_=.6,me=0.;
    if(sea) ro_=.09; else if(craftId>=0){ ro_=cr; me=cm; } else if(m<1.5) ro_=mix(.72,.07,wet); else if(m<2.5){ro_=.26;me=craftId>=0?.22:.2;} else if(m<3.5||(m>4.5&&m<5.5)) ro_=.42;
    else if(m<4.5) ro_=uKind==1?.16:.88; else if(m<6.5){ro_=.04;} else if(m>7.5&&m<8.5){ro_=.26;me=1.;} else if(m>10.5&&m<11.5) ro_=F0>.15?.08:.8; else if(m>11.5&&m<12.5) ro_=.34; else if(m>18.5) ro_=.72; else if(m>16.5) ro_=.36; else if(m>12.5) ro_=uKind==1?.14:.62;
    bool P=E(13);
    if(E(16)){ // roughness map: wear, scuffs, damp and polish vary the shine across each surface
      if(m<1.5){ vec2 q=vec2(p.x-cx(p.z),p.z); float worn=smoothstep(1.3,.2,abs(abs(q.x)-1.9)); ro_=clamp(ro_-.24*worn*N(q*vec2(1.2,.12))+(N(q*vec2(9.,1.4))-.5)*.30,.05,.95); }
      else if(craftId>=0) {}
      else if(m<2.5||(m>7.5&&m<8.5)) ro_=clamp(ro_-.10+N(vec2(p.z*3.,p.y*20.))*.45,.08,.95);
      else if(m>3.5&&m<4.5) ro_=clamp(ro_+(fbm(p.xy*1.3+p.z)-.5)*(uKind==1?.7:.5)-.35*smoothstep(2.5,.2,p.y),.06,.98);
      else if(m>10.5&&m<11.5) ro_=clamp(ro_+(N(p.xy*.9+p.z*.9)-.45)*(F0>.15?.25:.4),.04,.98);
    } else if(m<1.5) ro_=.45;
    vec3 amb=E(4)?mix(uHor*.45+uSea*.6,uTop*.75+uHor*.35,n.y*.5+.5):vec3(.36);
    vec3 c=alb*(P?1.-me*.92:1.)*(uSun*nl*sh*.42+amb*ao*.95);
    c+=sc*(uSun*.22*mix(.25,1.,sh)+amb*.35);
    vec3 H=normalize(uL-rd),f0=mix(vec3(max(F0,.03)),alb,me); float nv=max(dot(n,-rd),.02),nh=max(dot(n,H),0.);
    if(P){ float a=max(ro_*ro_,.012),a2=a*a,dn=nh*nh*(a2-1.)+1.,D=a2/(3.1416*dn*dn),kk=(ro_+1.)*(ro_+1.)*.125,G=1./((nl*(1.-kk)+kk)*(nv*(1.-kk)+kk)*4.);
      c+=min(uSun*(f0+(1.-f0)*pow(1.-max(dot(H,uL),0.),5.))*D*G*nl*1.3,vec3(14.))*sh; }
    else c+=uSun*sp*pow(nh,gl)*sh*(gl*.004+.05);
    if(E(23)&&t<75.&&!sea) c+=lamps(p+n*.03,n,rd,alb,ro_,me,craftId);
    if(E(23)&&craftId>=0&&!(m>6.5&&m<7.5)){ // the craft's own light rig: key over the camera's shoulder, cooler fill from the other side, rim from sky and sun
      float day=uGlow>0.?.62:1.; vec3 kd=normalize(uCam*vec3(-.55,.85,-.60)),fd=normalize(uCam*vec3(.85,.25,-.35)),kc=vec3(1.12,1.07,1.0)*day,fc2=mix(uTop*1.2,vec3(.24,.33,.44),.6)*day;
      float kn=max(dot(n,kd),0.),a=max(ro_*ro_,.03),hh=max(dot(n,normalize(kd-rd)),0.),k=hh*hh*(a*a-1.)+1.,rim=pow(1.-nv,3.)*smoothstep(-.35,.6,n.y);
      c+=alb*(1.-me)*(kc*kn+fc2*max(dot(n,fd),0.))*ao+f0*kc*kn*min(a*a/(3.14*k*k),12.)*.5*ao+(uHor*.9+uSun*.14)*rim*ao*.8; }
    if(E(21)&&craftId>=0&&m<3.5&&cm<.5){ // clear coat: a thin gloss layer over the paint, smooth even where the paint is scuffed
      vec3 h2=normalize(uL-rd); float n2=max(dot(ng,h2),0.),q=n2*n2*(.0004-1.)+1.,f=.05+.95*pow(1.-max(dot(ng,-rd),0.),5.); vec3 e=min(sky(reflect(rd,ng)*vec3(1.,reflect(rd,ng).y<0.?-.35:1.,1.)),vec3(4.));
      c=c*(1.-f*.7)+e*f*mix(.45,1.,ao)+min(uSun*.0004/(3.14*q*q)*f*1.2,vec3(9.))*max(dot(ng,uL),0.)*sh; }
    vec3 v=reflect(rd,n);
    vec3 fr=P?f0+(max(vec3(1.-ro_),f0)-f0)*pow(1.-nv,5.):vec3(F0+(1.-F0)*pow(1.-nv,5.));
    if(sea) fr=min(fr,vec3(.72)); else if(m<1.5) fr*=.25+.75*wet;
    c+=emi;
    vec3 fg=1.-exp(-pow(t*uFog,1.4)*(E(14)?vec3(.72,.95,1.30):vec3(1.)));
    vec3 fc=E(4)?mix(uHor*.85,sky(normalize(vec3(rd.x,.06,rd.z))),.55):vec3(.42,.47,.5);
    bool mir=(m<1.5||sea)&&b==0&&t<140.;
    if(b==0){ float fade=1.-max(fg.x,max(fg.y,fg.z)), k=max(fr.x,max(fr.y,fr.z))*smoothstep(.75,.1,ro_)*1.3; if(mir) k=E(6)?(m<1.5?.16*(1.-ro_):0.):k; else if(craftId>=0||m>7.5&&m<8.5) k=max(k,.34*(1.-ro_)); oN=vec4(n,clamp(k,0.,.85)*fade); oA=vec4(alb*(1.-me*.7)*ao,fade); }
    if(mir&&E(6)){
      col+=thr*mix(c*(1.-fr),fc,fg); thr*=fr*(1.-fg);
      v.y=abs(v.y)+.004; ro=p+n*.05+vec3(0.,.04,0.); rd=normalize(v);
    } else {
      vec3 env=sky(normalize(vec3(v.x,abs(v.y),v.z)));
      if(mir) env=mix(env,amb,.7);
      env=min(env,vec3(6.)); if(P) env=mix(env,amb*1.25,smoothstep(.05,.75,ro_));
      col+=thr*mix(c*(1.-fr)+env*fr*mix(.4,1.,ao),fc,fg); break;
    }
  }
  if(E(9)){
    vec3 rv=uCam*normalize(vec3(uv,uFoc)); float far=min(T0,95.),st=far/9.,acc=0.;
    float ph=.10+1.25*pow(max(dot(rv,uL),0.),5.);
    for(int i=0;i<9;i++){ vec3 q=uRo+rv*st*(float(i)+dith);
      float d=(.35+1.1*N(q.xz*.35+vec2(q.y*.6,uTime)))*exp(-max(q.y,0.)*.055);
      acc+=d*shadow(q,false,0.); }
    col=col*(1.-.10*min(far/95.,1.))+uSun*acc/9.*far*.0016*ph;
  }
  o=vec4(min(col,vec3(30.)),own?-T0:T0);
}`;

const GI_FS = COMMON + `
uniform sampler2D uTex,uNor,uAlb,uOld; uniform vec3 uRoP,uOwn; uniform mat3 uCamP; uniform float uFocP,uFrame; out vec4 o;
vec3 ray(vec2 u){ return uCam*normalize(vec3((u*2.-1.)*vec2(uRes.x/uRes.y,1.),uFoc)); }
void main(){
  vec2 u=(floor(gl_FragCoord.xy)*2.+1.)/uRes; vec4 c=textureLod(uTex,u,0.),n=textureLod(uNor,u,0.); float T=abs(c.a); o=vec4(0.,0.,0.,T); if(T>180.||textureLod(uAlb,u,0.).a<.02) return;
  vec3 p=uRo+ray(u)*T,g=vec3(0.); float j=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))+uFrame*.618034), base=clamp(2.6*uFoc/T*.5,.010,.20);
  for(int i=0;i<20;i++){ float k=float(i)+j,an=k*2.39996+uFrame*1.7,R=i%2==0?base:min(base*3.2,.5); vec2 q=u+vec2(cos(an)*uRes.y/uRes.x,sin(an))*R*sqrt(k/20.); if(q.x<0.||q.x>1.||q.y<0.||q.y>1.) continue;
    vec4 s=textureLod(uTex,q,0.); float t=abs(s.a); if(t>180.) continue; vec3 d=uRo+ray(q)*t-p; float l2=dot(d,d); d/=sqrt(l2+1e-4);
    vec3 L=min(s.rgb+textureLod(uAlb,q,0.).rgb*textureLod(uOld,q,0.).rgb,vec3(5.)); // includes light that has already bounced
    g+=L*max(dot(n.xyz,d),0.)*clamp(dot(textureLod(uNor,q,0.).xyz,-d)+.2,0.,1.)*smoothstep(i%2==0?30.:260.,0.,l2); }
  g*=11./20.;
  vec3 w=(p-(c.a<0.?uOwn:vec3(0.))-uRoP)*uCamP; if(w.z>.2){ vec2 q=w.xy*uFocP/vec2(uRes.x/uRes.y,1.)/w.z*.5+.5; if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.){ vec4 h=textureLod(uOld,q,0.); if(abs(h.a-length(w))<.06*T+.08) g=mix(g,h.rgb,.86); } }
  o.rgb=min(g,vec3(4.));
}`;
const LIGHT_FS = COMMON + `
uniform sampler2D uTex,uNor,uAlb,uGi; out vec4 o;
vec3 ray(vec2 u){ return uCam*normalize(vec3((u*2.-1.)*vec2(uRes.x/uRes.y,1.),uFoc)); }
vec2 scr(vec3 p,out float z){ vec3 v=(p-uRo)*uCam; z=v.z; return v.xy*uFoc/vec2(uRes.x/uRes.y,1.)/max(v.z,.01)*.5+.5; }
void main(){
  int m=maskAt(gl_FragCoord.x); vec2 u=gl_FragCoord.xy/uRes; vec4 c=texelFetch(uTex,ivec2(gl_FragCoord.xy),0),n=texelFetch(uNor,ivec2(gl_FragCoord.xy),0),a=texelFetch(uAlb,ivec2(gl_FragCoord.xy),0); o=c;
  float T=abs(c.a); if(a.a<.02||T>180.) return;
  vec3 rd=ray(u),p=uRo+rd*T; float j=fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))); vec3 col=c.rgb;
  if(((m>>18)&1)==1){ // blend the four nearest half-size results that lie on the same surface
    ivec2 g=(ivec2(gl_FragCoord.xy)-1)/2,lim=textureSize(uGi,0)-1; vec3 sum=vec3(0.); float w=1e-4;
    for(int i=-1;i<3;i++)for(int k=-1;k<3;k++){ vec4 q=texelFetch(uGi,clamp(g+ivec2(i,k),ivec2(0),lim),0); float e=exp(-abs(q.a-T)/(T*.02+.02)); sum+=q.rgb*e; w+=e; }
    col+=sum/w*(a.rgb+.02)*a.a;
  }
  if(((m>>19)&1)==1&&n.a>.015){ // follow the reflected ray across the picture until it passes behind something
    vec3 v=reflect(rd,n.xyz); float t=.16+.10*j,last=0.;
    for(int i=0;i<30;i++){ vec3 w=p+n.xyz*.04+v*t; float z; vec2 q=scr(w,z); if(z<.2||q.x<0.||q.x>1.||q.y<0.||q.y>1.) break;
      float dz=length(w-uRo)-abs(textureLod(uTex,q,0.).a);
      if(dz>.05&&dz<.35+(t-last)*1.4){ float lo=last,hi=t; for(int k=0;k<4;k++){ float h=(lo+hi)*.5; vec3 w2=p+n.xyz*.04+v*h; q=scr(w2,z); if(length(w2-uRo)>abs(textureLod(uTex,q,0.).a)) hi=h; else lo=h; }
        vec2 e=smoothstep(vec2(0.),vec2(.08),q)*smoothstep(vec2(0.),vec2(.08),1.-q); col=mix(col,min(textureLod(uTex,q,0.).rgb,vec3(5.)),n.a*e.x*e.y*smoothstep(60.,25.,t)); break; }
      last=t; t=t*1.17+.10; }
  }
  o.rgb=col;
}`;
// Instancing: one gull, stored once and drawn hundreds of times in a single call
const INST_VS = COMMON + `
uniform vec3 uL,uSun,uHor,uSea; uniform float uFog; out vec3 vC; out float vD;
float h(float n){return fract(sin(n*12.9898+4.1)*43758.5453);}
void main(){ int id=gl_InstanceID,v=gl_VertexID; float i=float(id); vec3 l=vec3(0.),n=vec3(0.,1.,0.),p,c;
  { // gulls, in loose flocks that circle ahead
    float f=floor(i/22.),L=420.,z=mod(h(f+3.)*L-uRo.z,L)-20.+uRo.z,sd=h(f+9.)>.5?1.:-1.,a=uTime*(.25+.15*h(f))+h(i)*2.4+f;
    vec3 o=vec3(cx(z)+sd*(15.+14.*h(f+5.)),13.+15.*h(f+7.),z)+vec3(cos(a)*(6.+5.*h(i+1.)),h(i+2.)*5.+sin(uTime*.7+i),sin(a)*(6.+5.*h(i+3.)));
    float fl=sin(uTime*(7.+3.*h(i))+i)*.45+.15,s=.42+.2*h(i+4.); vec2 dir=vec2(-sin(a),cos(a));
    int t=v/3,k=v%3; float g=t%2==0?1.:-1.;
    if(t<2) l=k==0?vec3(0.,0.,.35):k==1?vec3(0.,0.,-.25):vec3(g*.9,fl*.8,.12); else if(t<4) l=k==0?vec3(g*.9,fl*.8,.12):k==1?vec3(g*.45,fl*.4,-.18):vec3(g*1.7,fl*.8-abs(fl)*.35,-.25); else l=vec3(0.);
    p=o+s*vec3(l.x*dir.y+l.z*dir.x,l.y,-l.x*dir.x+l.z*dir.y); c=vec3(.85,.86,.88)*(t<2?1.:.55); n=vec3(0.,1.,0.);
  }
  vC=c*(uSun*.30*max(dot(n,uL),.12)+uHor*.45); vec3 w=(p-uRo)*uCam; float D=length(p-uRo); vD=D; float f=1.-exp(-pow(D*uFog,1.4)); vC=mix(vC,uHor*.85,f);
  gl_Position=vec4(w.xy*uFoc/vec2(uRes.x/uRes.y,1.),0.,w.z); }`;
const INST_FS = COMMON + `
uniform sampler2D uTex; in vec3 vC; in float vD; out vec4 o;
void main(){ if(((maskAt(gl_FragCoord.x)>>20)&1)==0||vD>abs(texelFetch(uTex,ivec2(gl_FragCoord.xy),0).a)) discard; o=vec4(vC,vD); }`;

const PART_VS = COMMON + `
uniform vec4 uP[3]; uniform float uV,uSkim; uniform vec3 uFin0,uMote; uniform vec4 uBst,uJet; uniform float uFire,uBsz;
out vec3 vC; out float vD,vA,vL;
mat2 R(float a){float c=cos(a),s=sin(a);return mat2(c,-s,s,c);}
float h(float n){return fract(sin(n*12.9898+4.1)*43758.5453);}
void main(){
  float i=float(gl_VertexID); vec3 p; float s; vA=1.; vL=0.;
  if(i<420.){ // spray thrown up behind the craft
    float life=.32+.4*h(i),a=fract(uTime/life+h(i+.3)); float sd=h(i+.7)>.5?1.:-1.;
    float age=a*life; p=uP[0].xyz+vec3(sd*(.5+1.1*h(i+2.)),-.35,-2.2);
    p+=vec3(sd*(1.+4.*h(i+3.)),(1.6+3.4*h(i+4.))*(.5+uSkim),-uV*.42*(.5+h(i+5.)))*age; p.y-=5.*age*age;
    s=.030+.05*h(i+6.); vC=mix(vec3(1.),uMote,.4)*.75; vA=(1.-a)*(.30+.6*uSkim);
  } else if(i<560.){ // embers from the two jets
    float a=fract(uTime*3.+h(i)); float an=h(i+2.)*6.283,rr=.13*sqrt(h(i+3.))*(1.-.6*a);
    p=vec3((h(i+1.)>.5?1.:-1.)*uJet.x+cos(an)*rr,-.07+sin(an)*rr,-1.0-abs(uJet.y)*.5-a*(1.5+uBoost*3.5)); // out of the two nozzles, turned with the craft
    p.yz=R(-uJet.w)*p.yz; p.xy=R(-uP[0].w)*p.xy; p.xz=R(-uJet.z)*p.xz; p+=uP[0].xyz;
    s=(.034+uBoost*.03)*(1.-a)+.01; vC=mix(vec3(1.,.9,.7),uFin0,a)*2.4; vA=uJet.y<0.?0.:(1.-a)*.55;
  } else if(i>=2000.){ // burst: uBst = place and age
    float a=uBst.w,an=h(i)*6.283,sp=h(i+1.),life=.6+1.5*h(i+2.); vec3 v=vec3(cos(an)*(2.+9.*sp),0.,sin(an)*(2.+9.*sp));
    v.y=uFire>.5?(h(i+3.)*11.-1.5):(7.+13.*h(i+3.))*(1.-sp*.55); v*=uBsz; if(uFire<.5)v.xz*=.45;
    p=uBst.xyz+v*a*(uFire>.5?1.-.18*a:1.)+vec3(0.,(uFire>.5?-3.6:-7.5)*a*a,0.); float k=clamp(1.-a/life,0.,1.);
    s=(uFire>.5?.05+.16*h(i+4.):.07+.15*h(i+4.))*(uFire>.5?.4+k:1.); vC=uFire>.5?mix(vec3(1.,.16,.03),vec3(1.,.8,.4),k*k)*3.2:mix(vec3(.85,1.,1.),uMote,.35)*.75; vA=(uFire>.5?k*k:k)*.6*step(0.,a);
  } else if(i>=1000.){ // speed streaks
    float k=floor((i-1000.)*.5),e=mod(i,2.),a=h(k)*6.283,rr=3.2+9.*h(k+1.),L=70.;
    float z=mod(h(k+2.)*L-uRo.z*1.0-uTime*uV*.35,L)+1.;
    float zz=uRo.z+z; p=vec3(uRo.x+cos(a)*rr*1.5,uRo.y+abs(sin(a))*rr*.8-.6,zz+e*(.6+uV*.028+uBoost*4.));
    p.x+=cx(zz)-cx(uRo.z); s=.01; vL=1.; vC=mix(uMote,vec3(1.),.4); vA=(.07+.55*uBoost)*smoothstep(L,L*.5,z)*(1.-e*.8);
  } else { // sea mist hanging in the air
    vec3 b=vec3(46.,16.,60.),q=vec3(h(i),h(i+1.),h(i+2.))*b+vec3(sin(uTime+i),uTime*.6,0.);
    p=mod(q-uRo,b)-b*.5+uRo; s=.022+.03*h(i+5.); vC=uMote*1.6; vA=.65*smoothstep(30.,12.,length(p-uRo));
  }
  vec3 v=(p-uRo)*uCam; vD=v.z;
  gl_Position=v.z<.3?vec4(3.,3.,3.,1.):vec4(v.xy*uFoc/vec2(uRes.x/uRes.y,1.)/v.z,0.,1.);
  gl_PointSize=clamp(s*uFoc*uRes.y/max(v.z,.3),1.2,uRes.y*.05);
}`;
const PART_FS = COMMON + `
uniform sampler2D uTex; in vec3 vC; in float vD,vA,vL; out vec4 o;
void main(){ if(((maskAt(gl_FragCoord.x)>>8)&1)==0) discard;
  float t=abs(texelFetch(uTex,ivec2(gl_FragCoord.xy),0).a), soft=clamp((t-vD)*1.5,0.,1.);
  if(vL>.5){o=vec4(vC*vA*soft,0.);return;}
  float r=length(gl_PointCoord-.5)*2.; o=vec4(vC*vA*soft*pow(max(1.-r,0.),1.4),0.); }`;

const POST_FS = COMMON + `
uniform sampler2D uTex,uDep; uniform vec3 uVel,uLift,uGain; uniform float uSat; out vec4 o;
vec3 aces(vec3 x){return clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){
  int m=maskAt(gl_FragCoord.x); vec2 u=gl_FragCoord.xy/uRes; vec4 c=texture(uTex,u); float d=texture(uDep,u).a;
  vec3 col=c.rgb;
  if(((m>>11)&1)==1&&d>0.){
    vec2 a=vec2(uRes.x/uRes.y,1.); vec3 v=vec3((u*2.-1.)*a/uFoc,1.); v=normalize(v)*min(d,300.);
    vec3 w=v+uVel*uCam; vec2 pu=(w.xy/max(w.z,.2)*uFoc/a)*.5+.5; vec2 dv=clamp(pu-u,-.075,.075);
    float n=1.,j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))-.5;
    for(int i=1;i<10;i++){vec2 q=u+dv*((float(i)+j)/9.); if(texture(uDep,q).a>0.){col+=texture(uTex,q).rgb;n+=1.;}}
    col/=n;
  }
  // cheap glow from bright neighbours
  if(uBoost>.02&&((m>>11)&1)==1&&d>0.){ vec2 q=u-vec2(.5,.56); float k=uBoost*.16*smoothstep(.12,.6,length(q)); vec3 a=col; for(int i=1;i<7;i++)a+=texture(uTex,u-q*k*float(i)/6.).rgb; col=a/7.; }
  vec3 g=vec3(0.); for(int i=0;i<10;i++){float a=float(i)*2.4,r=.006+.0045*float(i);g+=max(texture(uTex,u+vec2(cos(a),sin(a)*uRes.x/uRes.y)*r).rgb-1.1,0.)*.0+clamp(texture(uTex,u+vec2(cos(a),sin(a)*uRes.x/uRes.y)*r*.7).rgb-1.1,0.,1.2);} col+=min(g*.03,vec3(.6));
  if(((m>>10)&1)==1){
    col*=1.08; col=aces(col); float l=dot(col,vec3(.21,.72,.07));
    col=mix(vec3(l),col,uSat); col=col*mix(uLift,uGain,smoothstep(.0,.75,l)); col=mix(col,col*col*(3.-2.*col),.38);
    vec2 q=u-.5; col*=1.-dot(q,q)*.62;
    // film: warm halo round highlights, cool shadows against warm lights, fine grain
    col+=min(g*vec3(.016,.005,.0015),vec3(.16,.05,.02)); col=mix(col,vec3(.018,.026,.034),.022*(1.-l)); float gr=fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.9898,78.233))+fract(uTime)*61.)*43758.5453)-.5; col+=gr*.045*sqrt(max(l,0.))*(1.-l*.7);
  } else col=aces(col*.8);
  o=vec4(pow(max(col,0.),vec3(1./2.2)),1.);
}`;

// Track layouts. bend: [main wavelength factor, slow drift factor, hill factor, corner shape (0 = smooth, above 0 = straights joined by quick side-steps)]
// wide: [half width, how much it varies, how often, how far boost strips stray]; rough: [repeat, wreckage at, open edge at, half its length]; tube: [repeat, middle, half length]; pads: [repeat, start]
const LAYOUTS = [
  { trk:[26,14,1.5,.20],   bend:[.0150,.0047,.0210,0],   wide:[7.0,.6,.011,2.6], rough:[230,100,190,40], tube:[560,390,78],  pads:[140,54] },
  { trk:[44,12,7,.30],     bend:[.0095,.0031,.0165,0],   wide:[7.5,.4,.007,3.2], rough:[310,110,235,55], tube:[930,560,120], pads:[190,60] },
  { trk:[12.5,6,2.2,.40],  bend:[.0360,.0093,.0310,0],   wide:[6.9,.3,.019,2.2], rough:[190,66,142,34],  tube:[410,255,48],  pads:[110,38] },
  { trk:[13,12,.8,.16],    bend:[.0165,.0057,.0290,.21], wide:[7.0,.6,.023,2.8], rough:[270,90,205,36],  tube:[700,330,58],  pads:[160,72] }
];
const MOODS = [
  { L:[-.34,.27,.86], sun:[6.2,3.5,1.9], top:[.10,.29,.44], hor:[.92,.50,.36], sea:[.008,.10,.105], rock:[.40,.25,.20], kind:0,  glow:0,   fog:.0043, cloud:.055, lift:[.86,1.02,1.10], gain:[1.06,1.0,.93], sat:1.16 },
  { L:[.42,.50,.76],  sun:[4.6,4.3,3.8], top:[.07,.24,.52], hor:[.56,.74,.84], sea:[.004,.10,.15],  rock:[.55,.74,.82], kind:1,  glow:0,   fog:.0040, cloud:.05, lift:[.88,1.0,1.10],  gain:[1.03,1.01,.98], sat:1.10 },
  { L:[-.20,.42,.88], sun:[1.5,2.0,2.7], top:[.012,.03,.06], hor:[.13,.12,.21], sea:[.002,.022,.032], rock:[.10,.10,.13], kind:2, glow:2.2, fog:.0075, cloud:.20, lift:[.92,.98,1.16], gain:[1.06,1.0,.95], sat:1.22, wet:.85 },
  { L:[-.40,.46,.80], sun:[1.0,1.35,1.95], top:[.007,.018,.042], hor:[.105,.080,.125], sea:[.002,.018,.028], rock:[.16,.12,.12], kind:0, glow:1.7, fog:.0052, cloud:.13, lift:[.88,1.0,1.18], gain:[1.10,1.0,.90], sat:1.24, wet:1 }
];
// skew: how much wider a craft reaches across the road where the road runs most sideways
MOODS.forEach((m, i) => { Object.assign(m, LAYOUTS[i]); const [a, b] = m.trk, [f, g, , q] = m.bend; m.skew = Math.hypot(1, a*f*(1 + 3*q) + b*g); });
const norm = v => { const l = Math.hypot(...v); return v.map(x => x / l); };
const cross = (a, b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
let K = MOODS[0]; // the course in use; these match the shader's versions
const sway = z => { const t = z*K.bend[0]; return Math.sin(t) + K.bend[3]*Math.sin(3*t); };
const cx = z => sway(z)*K.trk[0] + Math.sin(z*K.bend[1])*K.trk[1];
const dcx = z => { const t = z*K.bend[0]; return (Math.cos(t) + 3*K.bend[3]*Math.cos(3*t))*K.bend[0]*K.trk[0] + Math.cos(z*K.bend[1])*K.bend[1]*K.trk[1]; };
const cy = z => 2.3 + K.trk[2] + Math.sin(z*K.bend[2])*K.trk[2];
const bank = z => { const t = z*K.bend[0]; return (Math.sin(t) + 2*K.bend[3]*Math.sin(3*t))*K.trk[3]; };
const dbank = z => { const t = z*K.bend[0]; return (Math.cos(t) + 6*K.bend[3]*Math.cos(3*t))*K.bend[0]*K.trk[3]; };
const mod = (a, b) => ((a % b) + b) % b;
const tun = z => Math.abs(mod(z, K.tube[0]) - K.tube[1]) < K.tube[2];
const gapD = z => tun(z) ? 0 : Math.max(0, K.rough[3] - Math.abs(mod(z, K.rough[0]) - K.rough[2]));
const hw = z => K.wide[0] + K.wide[1] * Math.sin(z*K.wide[2] + 1);
const debZ = k => k*K.rough[0] + K.rough[1], nearDeb = z => Math.round((z - K.rough[1]) / K.rough[0]); // where wreckage k lies; the nearest one
const debX = k => Math.sign(Math.sin(k*1.7 + .6)) * (hw(debZ(k)) - 1.8);
const dcy = z => Math.cos(z*K.bend[2])*K.bend[2]*K.trk[2];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const TOP = .19, DEB = 1.62; // road surface height above its centre line; radius that contains the wreckage
// distance to where the rails start again (0 = rails here), looking up to 45 m ahead
const railIn = z => { for (let d = 0; d < 45; d += 1.5) if (gapD(z + d) <= 0) return d; return 45; };
const padX = k => Math.sin(k*2.4)*K.wide[3];
// nose length, hull width, pod offset, pod length: Petrel, Skua, Tern, Gannet
// then two seen only in traffic: a stubby courier and a long scout
const SHAPES = [[3.3,.40,.92,1.7],[3.75,.30,.68,2.4],[2.7,.34,1.24,1.1],[2.7,.58,1.10,2.2],[2.2,.62,.96,2.7],[4.0,.26,1.12,1.4]];

// Collision outline: points on the drawn shape (nose, canards, swept wing edge, wingtips, pods, tail).
const HULLS = SHAPES.map(([kx, ky, kz, kw]) => {
  const p = [[0,.10,kx],[0,0,kx],[.05,-.06,kx*.75],[.16,-.12,kx*.5],[ky,-.24,-.4],[ky,-.24,-1.9],[.82,.0,kx*.5-.31],[.82,.0,kx*.5-.61],[.4,0,kx*.5-.05]];
  for (const u of [.3,.45,.6,.75,.9,1]) { const x = 2.25*u, y = -.105 - .16*u, z = -.55 - .85*u, h = .95 + (.16 - .95)*u; p.push([x,y,z+h],[x,y,z-h],[x,y+.08,z+h]); }
  const a = kw*.5 + .35; p.push([kz+.10,-.17,-.55+a],[kz+.27,-.32,-.55-a],[kz-.27,-.32,-.55-a],[kz+.2,-.32,-.55],[kz+.18,-.37,-.65+kw*.45],[kz-.18,-.37,-.65+kw*.45],[kz+.18,-.37,-.65-kw*.45],[kz-.18,-.37,-.65-kw*.45],[kz,-.07,-1.08-kw*.5]);
  p.push([kz*.88,.71,-2.28],[kz*.82+.17,.88,-2.5],[kz*.82+.1,.88,-1.9],[kz*.82-.17,.06,-1.2],[kz*.82-.17,.06,-2.1]);
  for (const x of [kz-.2, kz+.2]) p.push([x,-.28,-1.07-kw*.5],[x,.12,-1.07-kw*.5]); p.push([ky*.7,.19,-2.08],[ky*.7,-.09,-2.08],[ky*.85,-.30,-2.12],[ky*.85,-.30,-1.58],[.32,-.12,kx*.42-.4],[.19,-.12,kx*.42+.4],[ky*.62+.23,.37,.08],[2.24,-.21,-1.55],[2.24,.19,-1.72]);
  p.push([0,.71,-2.28],[0,.71,-1.92],[0,.48,-1.1],[ky*.7,.35,-1.9],[0,.35,-1.9],[0,-.25,-1.9],[0,-.25,-.4],[0,-.18,kx*.3],[0,.46,-.3],[0,.33,.95],[0,.26,kx*.4]); // points along the line where the hull splits
  return p.flatMap(([x,y,z]) => [[x || .001,y,z],[-x || -.001,y,z]]);
});
HULLS.push([-1, 1].flatMap(g => [[.93,-.34],[.93,.36],[.82,1.05]].flatMap(([x, y]) => [-2.06,-1,0,1,2.02].map(z => [g*x, y, z]))));
const BARGE = SHAPES.length;
const turn = (a, b, t) => { const c = Math.cos(t), n = Math.sin(t); return [c*a - n*b, n*a + c*b]; }; // undoes the shader's R(t)
// outline in world space for a pose {p, yaw, roll, pit}; brk opens the two broken halves
const outline = (q, type, brk = 0) => HULLS[type].map(([x, y, z]) => {
  if (brk > 0) { const g = x > 0 ? 1 : -1; [x, y] = turn(x, y, g*brk*2.2); [x, z] = turn(x, z, g*brk*.4); x += g*brk*1.2; }
  [y, z] = turn(y, z, q.pit); [x, y] = turn(x, y, q.roll); [x, z] = turn(x, z, q.yaw); return [q.p[0]+x, q.p[1]+y, q.p[2]+z];
});
const across = w => w[0] - cx(w[2]); // sideways place on the road
const above = w => w[1] - cy(w[2]) - across(w)*bank(w[2]) - TOP; // height over the road surface

class Scene {
  constructor(canvas) {
    this.cv = canvas;
    this.state = { z: 118, x: .4, vx: 0, steer: 0, skim: 0, skimHold: false, charge: .62, t: 3, mask: 536870911, maskL: 536870911, split: -1, mood: 0, cam: 'race', boost: 0, type: 0, hits: 0, mode: 'run', mt: 0, hull: 1, ramp: 1, auto: true, bt: 9, bst: [0,0,0], fire: 1, bsz: 1, falls: 0, wrecks: 0, place: 3, fp: [0,0,0], fv: [0,0,0], roll: 0, pit: 0, spin: 0, brk: 0, want: '', lead: 0, cap: 200, bumps: 0, rv: null, tr: null, fin: [1.0,.27,.09] };
    this.w = 720;
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) throw new Error('This browser cannot draw the live scene (WebGL 2 is missing).');
    this.par = gl.getExtension('KHR_parallel_shader_compile');
    this.sets = {}; this.pr = { light: this.make(FULL_VS, LIGHT_FS), gi: this.make(FULL_VS, GI_FS), inst: this.make(INST_VS, INST_FS), part: this.make(PART_VS, PART_FS), post: this.make(FULL_VS, POST_FS) };
    const n = new Uint8Array(256*256*4); let s = 7;
    for (let i = 0; i < n.length; i++) { s = (s*1103515245 + 12345) & 0x7fffffff; n[i] = s >> 16; }
    this.noise = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.noise);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, n);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    this.sign = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.sign); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, Scene.signs()); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.vol = [0, 1].map(k => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, t); gl.texImage3D(gl.TEXTURE_3D, 0, k ? gl.RGB8 : gl.R8, 1, 1, 1, 0, k ? gl.RGB : gl.RED, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]), 0); return t; });
    this.hul = gl.createTexture(); gl.bindTexture(gl.TEXTURE_3D, this.hul); gl.texStorage3D(gl.TEXTURE_3D, 1, gl.R16F, 160, 480, 210);
    for (const [w, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_3D, w, v);
    this.pr.hull = this.make(FULL_VS, HULL_FS);
    this.frame = 0; gl.bindVertexArray(gl.createVertexArray());
    this.size();
  }
  static signs() { // four sign faces, painted here: no outside pictures
    const c = document.createElement('canvas'), W = c.width = 1024, H = 256; c.height = H * 4; const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle';
    [['#04141a', '#ff6a2c', 'SALTWAKE'], ['#0b1a05', '#b6ff2e', ''], ['#1a0410', '#ff4f9a', 'KEEP LOW'], ['#031522', '#4fe3ff', 'TIDE  +2.4 m']].forEach(([bg, fg, t], i) => { const y = i * H;
      g.fillStyle = bg; g.fillRect(0, y, W, H); g.strokeStyle = g.fillStyle = fg; g.lineWidth = 10; if (t) { g.strokeRect(16, y + 16, W - 32, H - 32); g.font = '800 150px system-ui,sans-serif'; g.fillText(t, W / 2, y + H / 2 + 8, W - 110); }
      else for (let x = 0; x < 4; x++) { g.beginPath(); const a = x * 256 + 50; g.moveTo(a, y + 40); g.lineTo(a + 70, y + 40); g.lineTo(a + 150, y + 128); g.lineTo(a + 70, y + 216); g.lineTo(a, y + 216); g.lineTo(a + 80, y + 128); g.fill(); } });
    return c;
  }
  make(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    p.sh = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([k, src]) => { const s = gl.createShader(k); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); return s; });
    gl.linkProgram(p); return p;
  }
  // each course has its own scene and shadow programs; the first one shown is built first
  build(kind) { return this.sets[kind] || (this.sets[kind] = { scene: this.make(FULL_VS, SCENE_FS(kind)), shadow: this.make(FULL_VS, SHADOW_FS(kind)) }); }
  async finish(p) {
    const gl = this.gl;
    while (this.par && !gl.getProgramParameter(p, this.par.COMPLETION_STATUS_KHR)) await new Promise(r => setTimeout(r, 60));
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(p.sh.map(s => gl.getShaderInfoLog(s)).join('') || gl.getProgramInfoLog(p));
    p.u = new Proxy({}, { get: (o, k) => k in o ? o[k] : (o[k] = gl.getUniformLocation(p, k)) });
  }
  async course(kind) { const q = this.build(kind); return q.wait || (q.wait = Promise.all([this.finish(q.scene), this.finish(q.shadow)]).then(() => { q.ok = true; })); }
  async hulls() { // six craft side by side, each with and without the fine parts, one slice at a time
    const gl = this.gl, p = this.pr.hull; await this.finish(p); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.useProgram(p); gl.uniform4fv(p.u['uS'], SHAPES.flat()); gl.viewport(0, 0, 160, 480); gl.disable(gl.BLEND);
    for (let z = 0; z < 210; z++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.hul, 0, z); if (!z && gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('This graphics chip cannot store the craft shapes.'); gl.uniform1f(p.u.uZ, -2.75 + (z + .5) * 6.9 / 210); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f);
  }
  async models() { // unpack the landmark grids: distances first, then colours at half the detail
    if (typeof MODELS === 'undefined') return; const gl = this.gl, [x, y, z] = MODELS.size, n = MODELS.n, raw = Uint8Array.from(atob(MODELS.data), c => c.charCodeAt(0));
    const a = new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()), cut = x * y * z * n; gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    [[gl.R8, gl.RED, 1, a.subarray(0, cut)], [gl.RGB8, gl.RGB, 2, a.subarray(cut)]].forEach(([i, f, q, d], k) => { gl.bindTexture(gl.TEXTURE_3D, this.vol[k]); gl.texImage3D(gl.TEXTURE_3D, 0, i, x / q, y / q, z / q * n, 0, f, gl.UNSIGNED_BYTE, d);
      for (const [w, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_3D, w, v); });
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  }
  async ready() { await Promise.all([this.models(), this.hulls(), ...Object.values(this.pr).map(p => this.finish(p)), this.course(MOODS[this.state.mood].kind)]); }
  tex(w, h) { const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, w, h);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; }
  size() {
    const gl = this.gl, w = Math.round(this.w), h = Math.round(w * 1080 / 2424);
    this.cv.width = w; this.cv.height = h;
    (this.fb || []).forEach(f => { gl.deleteFramebuffer(f.f); gl.deleteTexture(f.t); });
    this.fb = [0, 1].map(() => {
      const t = gl.createTexture(), f = gl.createFramebuffer();
      gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, w, h);
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      return { t, f };
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb[0].f); (this.gb || []).forEach(t => gl.deleteTexture(t));
    this.gb = [1, 2].map(k => { const t = this.tex(w, h); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + k, gl.TEXTURE_2D, t, 0); return t; });
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2]);
    (this.gi || []).forEach(f => { gl.deleteFramebuffer(f.f); gl.deleteTexture(f.t); }); this.old = null;
    this.gi = [0, 1].map(() => { const t = this.tex(w + 1 >> 1, h + 1 >> 1), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f }; });
    if (!this.sm) { const t = this.tex(1024, 512), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); this.sm = { t, f }; }
  }
  step(dt) { // physics runs in small fixed slices, so nothing can jump through anything
    const s = this.state, n = Math.max(1, Math.ceil(dt * 120)); K = MOODS[s.mood];
    for (let i = 0; i < n; i++) this.slice(dt / n);
  }
  slice(dt) {
    const s = this.state, race = s.cam === 'race';
    s.t += dt; s.bt += dt;
    if (!race && s.mode !== 'run') this.recover();
    s.lead = s.mode === 'run' ? Math.max(0, s.lead - dt * 9) : Math.min(45, s.lead + dt * 16);
    if (!s.rv || Math.abs(s.rv[0].z - s.z) > 500) this.populate();
    this.others(dt);
    if (s.mode !== 'run') return this.tumble(dt);
    s.ramp = Math.min(1, s.ramp + dt / 1.6);
    let speed = race ? (64 + s.skim * 8 + s.boost * 36) * (.25 + .75 * s.ramp) : 18;
    const demo = !s.steer && s.want !== 'crash', me = this.box(), list = this.boxes(me), k0 = Math.floor(s.z / K.pads[0]), l0 = s.z - k0 * K.pads[0] - K.pads[1], plan = this.plan({ ...me, v: speed, t: s.goal }, padX(l0 > 16 ? k0 + 1 : k0), speed, list); s.goal = plan.x;
    s.cap = demo ? Math.min(speed, s.cap + 34 * dt, Math.max(plan.v, s.cap - 60 * dt)) : speed; speed = this.speed = Math.min(speed, s.cap);
    // forward: the nose stops at whatever is in front
    let nz = s.z + speed * dt; for (const b of list) if (Math.abs(b.x - s.x) < b.w + me.w && s.z + me.f <= b.z - b.r + .05 && nz + me.f > b.z - b.r) { nz = b.z - b.r - me.f; this.bump(speed - b.v, b, 0); s.cap = Math.min(s.cap, b.v); if (race) s.ramp = Math.min(s.ramp, clamp((b.v / 64 - .25) / .75, 0, 1)); s.boost = 0; }
    s.z = nz; s.boost = Math.max(0, s.boost - dt / 1.5);
    const k = Math.floor(s.z / K.pads[0]), l = s.z - k * K.pads[0] - K.pads[1], px = padX(l > 16 ? k + 1 : k);
    if (race && l > 0 && l < 16 && Math.abs(s.x - px) < 1.9) { if (s.boost < .5 && s.pad !== k) { s.pad = k; s.hits++; s.hull = Math.min(1, s.hull + .08); } s.boost = 1; }
    const dk = Math.ceil((s.z - K.rough[1]) / K.rough[0]), dl = debZ(dk) - s.z, dx = debX(dk), W = hw(s.z);
    let want = race && s.steer ? s.steer : clamp((s.goal - s.x) * .34, -.8, .8);
    if (race && s.want === 'fall') { const g = s.x < 0 ? -1 : 1; want = railIn(s.z) > 28 && railIn(s.z - 3) > 0 ? g * 1.3 : clamp((g * (W - 2.8) - s.x) * .7, -1, 1); } // keep to one side, then go over as soon as that edge is open
    if (race && s.want === 'crash') want = clamp((dx - s.x) * (dl > 0 && dl < 90 ? .7 : 0), -1.2, 1.2);
    s.vx += (want * 11 - s.vx) * Math.min(1, dt * 5);
    let nx = s.x + s.vx * dt; for (const b of list) if (this.beside(me, b, s.z) && Math.abs(nx - b.x) < b.w + me.w) { const g = Math.sign(s.x - b.x) || 1; nx = b.x + g * (b.w + me.w); if (g * s.vx < -1.5) this.bump(Math.abs(s.vx) * 1.5, b, g); if (g * s.vx < 0) s.vx *= -.2; }
    s.x = nx;
    s.skim += ((s.skimHold ? 1 : 0) - s.skim) * Math.min(1, dt * 6);
    s.charge = s.skimHold ? Math.min(1, s.charge + dt * .28) : Math.max(.12, s.charge - dt * .02);
    const open = race && railIn(s.z - 3) > 0 ? railIn(s.z) : 0; // open edge beside the whole craft
    if (open > 25 && Math.abs(s.x) > W + .25) return this.fall();
    const c = this.pose(s.z, s.x, s.vx, s.type, this.hover());
    // rails: the outermost point stops, not the middle. Past an open edge the wing may hang over until the rails near.
    const push = this.railPush(c, s.type, open > 0 ? .11 * Math.max(0, open - 4) : 0);
    if (push) { const hit = Math.max(0, -Math.sign(push) * s.vx); s.x += push; if (hit) s.vx = Math.sign(push) * Math.min(6, hit * .45);
      if (race && hit > 2.5) { s.hull -= .022 * hit; this.burst([c.p[0] - Math.sign(push) * 2.2, c.p[1], c.p[2] - 1.4], 1, .32); if (s.hull <= 0) return this.wreck(); } }
    // wreckage: nose or body ends the run, a wing is knocked aside
    const h = this.debrisHit(this.pose(s.z, s.x, s.vx, s.type, this.hover()), s.type);
    if (h) {
      if (race && h.body) { for (let i = 0; i < 40 && this.debrisHit(this.pose(s.z, s.x, 0, s.type, this.hover()), s.type); i++) s.z -= .1; s.vx = 0; return this.wreck(true); }
      s.x += h.push; s.vx = Math.sign(h.push) * Math.max(3, Math.abs(s.vx) * .5);
      if (race && s.bt > .5) { s.hull -= .22; s.ramp = Math.min(s.ramp, .7); this.burst(h.at, 1, .45); if (s.hull <= 0) return this.wreck(true); }
    }
    // if a rail pushed us into a neighbour, the neighbour gives way
    if (push || h) for (const b of list) { const o = b.w + me.w - Math.abs(s.x - b.x); if (o > 0 && this.beside(me, b, s.z)) this.giveWay(b, Math.sign(b.x - s.x) || 1, o); }
  }
  hover() { const s = this.state; return .42 - s.skim * .27 + Math.sin(s.t * 2.1) * .04; }
  // a craft lying along the road: rolled with the banking, pitched with the slope, lifted until its lowest point has the wanted clearance
  pose(z, x, vx, type, clear) {
    const q = { p: [cx(z) + x, cy(z) + x * bank(z) + 1, z], roll: Math.atan(bank(z)) - vx * .035, yaw: -(Math.atan(dcx(z)) + vx * .022), pit: -Math.atan(dcy(z) + x * dbank(z)) };
    q.p[1] += clear - Math.min(...outline(q, type).map(above)); return q;
  }
  railPush(q, type, extra = 0) { let a = 0, b = 0; for (const w of outline(q, type)) { const x = across(w), m = hw(w[2]) - .18 + extra; a = Math.max(a, x - m); b = Math.max(b, -m - x); } return b - a; }
  debrisHit(q, type) {
    const k = nearDeb(q.p[2]), z = debZ(k); if (Math.abs(q.p[2] - z) > 7) return null;
    const x = debX(k), pts = outline(q, type); let push = 0, body = false, at = null;
    pts.forEach((w, i) => { const dz = w[2] - z, ex = across(w) - x; if (dz * dz + ex * ex < DEB * DEB && above(w) < 1.9) { const need = Math.sqrt(DEB * DEB - dz * dz) - Math.abs(ex) + .02; if (!at || need > Math.abs(push)) { push = need; at = w; } if (Math.abs(HULLS[type][i][0]) < 1) body = true; } });
    // always clear towards the open side of the road
    if (!at) return null; const side = -Math.sign(x); let far = 0; for (const w of pts) { const dz = w[2] - z; if (Math.abs(dz) < DEB && above(w) < 1.9) far = Math.max(far, side > 0 ? x + Math.sqrt(DEB*DEB - dz*dz) - across(w) : across(w) - x + Math.sqrt(DEB*DEB - dz*dz)); }
    return { push: side * (far + .02), body, at };
  }
  // ---- other craft. Everyone is a box on the road: middle z and x, speed v, reach forward f and back r, half width w
  rivalType(i) { const t = this.state.type; if (i > 1) return i === 2 ? 4 : i === 3 ? 5 : t > 1 ? 0 : 3; return i ? (t === 2 ? 3 : 2) : (t === 1 ? 0 : 1); }
  box() { const s = this.state; return { me: 1, z: s.z, x: s.x, v: this.speed || 60, f: SHAPES[s.type][0] + .15, r: 2.65, w: 2.45 * K.skew }; }
  populate() {
    const s = this.state; this.speed = this.speed || 60;
    s.rv = [0, 1].map(i => ({ z: s.z + 14 + i * 14, x: i ? 1.8 : -1.8, vx: 0, v: 60, f: 3.9, r: 2.65, w: 2.45 * K.skew, i }));
    // free-running craft: a courier and a scout you catch up with, and one quicker than you that comes past from behind
    for (const [i, pace] of [[2, 46], [3, 54], [4, 80]]) s.rv.push({ z: -1e4 - i * 99, x: 0, vx: 0, v: pace, f: 3.9, r: 2.65, w: 2.45 * K.skew, i, pace, side: 1, free: 1, brake: 0 });
    s.tr = [0, 1, 2].map(i => ({ z: 0, x: 0, vx: 0, v: 30, f: 2.15, r: 2.15, w: 1.05 * K.skew, side: i % 2 ? 1 : -1, pace: 30 + i * 4, brake: 0, ind: 0, traffic: 1 }));
    s.tr.forEach((a, i) => { a.z = -2e4 - i * 99; }); s.tr.forEach((a, i) => this.enter(a, s.z + 70 + i * 75)); this.enter(s.rv[2], s.z + 110); this.enter(s.rv[3], s.z + 175); this.enter(s.rv[4], s.z - 62, -1);
  }
  enter(a, z, dir = 1) { // join the road far ahead, clear of wreckage and of everyone else
    const s = this.state; for (let n = 0; n < 40; n++) { const k = debZ(nearDeb(z)); if (Math.abs(z - k) < 14 || [...s.rv, ...s.tr].some(b => b !== a && Math.abs(b.z - z) < 16)) z += 7 * dir; else break; }
    a.z = z; a.side = Math.sin(z * 1.37) > 0 ? 1 : -1; a.x = a.side * (hw(z) - a.w - .4); a.vx = 0; a.v = a.pace || 60; a.t = undefined; a.ind = 0; const d = debX(nearDeb(z)); if (Math.sign(d) === a.side && Math.abs(z - debZ(nearDeb(z))) < 40) a.x = -a.x;
  }
  boxes(skip) {
    const s = this.state, l = [...s.rv, ...s.tr]; if (!skip.me) { if (s.mode === 'run') l.push(this.box()); else if (s.mode === 'wreck') l.push({ me: 1, z: s.fp[2], x: across(s.fp), v: 0, f: 4.6, r: 4.6, w: 3.9 }); }
    return l.filter(b => b !== skip);
  }
  beside(a, b, z) { return z + a.f > b.z - b.r && z - a.r < b.z + b.f; }
  // choose a line and a safe speed: weighs every gap against how soon something in it would be reached
  plan(a, want, vmax, list) {
    let W = 99; for (let d = -4; d <= 32; d += 6) W = Math.min(W, hw(a.z + d)); const lim = W - a.w - .32, k = Math.floor((a.z - K.rough[1] - 4) / K.rough[0]), wr = [k, k + 1, k + 2].map(j => ({ z: debZ(j), x: debX(j), v: 0, f: DEB, r: DEB, w: DEB, still: 1 })), all = [...list, ...wr];
    const c = [want, a.x, -lim, lim]; for (const b of all) if (Math.abs(b.z - a.z) < 220) c.push(b.x - b.w - a.w - .5, b.x + b.w + a.w + .5);
    const hurry = a.traffic && list.some(b => !b.traffic && b.z < a.z && b.z > a.z - 110); // someone faster is coming: stay on your own side
    let best = a.x, low = 1e9;
    for (let x of c) { x = clamp(x, -lim, lim); let cost = Math.abs(x - want) * (a.traffic ? .5 : .2) + Math.abs(x - a.x) * .12 + (a.traffic && x * a.side < 0 && hurry ? 14 : 0) - (a.t !== undefined && Math.abs(x - a.t) < .4 ? .5 : 0);
      for (const b of all) { const gap = b.z - b.r - a.z - a.f, near = Math.abs(x - b.x) < a.w + b.w + .25, side = Math.sign(a.x - b.x) || 1;
        if (this.beside(a, b, a.z)) { if (Math.abs(x - b.x) < a.w + b.w + .1 || Math.sign(x - b.x) !== side) cost += 900; }
        else if (gap > 0) { const t = gap / Math.max(vmax - b.v, .5); if (near && (t < 4 || gap < 12)) cost += b.still ? 20 + 1100 / (gap + 8) : 500 / (gap + 8); if (gap < 9 && Math.sign(x - b.x) !== side && Math.abs(a.x - b.x) > a.w + b.w) cost += 40; }
        else { const g2 = a.z - a.r - b.z - b.f; if (near && Math.abs(a.x - b.x) > a.w + b.w && g2 < 1.2 + Math.max(0, b.v - vmax) * 1.6) cost += 60; } } // do not pull out in front of someone faster
      if (cost < low) { low = cost; best = x; } }
    let v = vmax; const lo = Math.min(a.x, best) - a.w, hi = Math.max(a.x, best) + a.w;
    for (const b of all) { const gap = b.z - b.r - a.z - a.f; if (gap > -.2 && gap < 130 && b.x + b.w + .1 > lo && b.x - b.w - .1 < hi) { const now = Math.abs(a.x - b.x) < a.w + b.w + .12, end = Math.abs(best - b.x) < a.w + b.w + .12; if (now || end) v = Math.min(v, Math.sqrt(b.v * b.v + 2 * 24 * Math.max(0, gap - 2.5))); } }
    return { x: best, v };
  }
  move(a, dt, want, vmax, lat, list) {
    const q = this.plan(a, want, vmax, list), was = a.v; a.t = q.x; a.v = Math.max(0, a.v + clamp(q.v - a.v, -48 * dt, 24 * dt));
    a.vx += (clamp((q.x - a.x) * 2.6, -lat, lat) * Math.min(1, .5 + a.v / 25) - a.vx) * Math.min(1, dt * 6); list = [...list, this.scrap(a.z)];
    let z = a.z + a.v * dt; for (const b of list) if (Math.abs(b.x - a.x) < b.w + a.w && a.z + a.f <= b.z - b.r + .05 && z + a.f > b.z - b.r) { z = Math.max(a.z, b.z - b.r - a.f); a.v = Math.min(a.v, b.v); } a.z = z;
    const lim = hw(a.z) - a.w - .22; let x = clamp(a.x + a.vx * dt, -lim, lim); for (const b of list) if (this.beside(a, b, a.z) && Math.abs(x - b.x) < b.w + a.w) { x = b.x + (Math.sign(a.x - b.x) || 1) * (b.w + a.w); a.vx = 0; }
    if (x === a.x || !list.some(b => this.beside(a, b, a.z) && Math.abs(x - b.x) < b.w + a.w - .001 && Math.abs(a.x - b.x) >= b.w + a.w - .001)) a.x = x; // never step out of one craft's way into another
    if (a.traffic) { a.brake += ((q.v < was - 2 ? 1 : 0) - a.brake) * Math.min(1, dt * 8); a.ind = Math.abs(q.x - a.x) > .7 ? Math.sign(q.x - a.x) : 0; }
  }
  others(dt) {
    const s = this.state, v0 = s.cam === 'race' ? Math.max(62, s.mode === 'run' ? this.speed : 0) : this.speed || 18; // rivals hold race pace even when you are slow
    for (const a of s.rv) { if (a.free) { this.cruise(a, dt); continue; } if (a.z < s.z - 45) { this.enter(a, s.z + 210); a.v = 60; }
      a.f = SHAPES[this.rivalType(a.i)][0] + .15; const aim = s.z + (a.i ? 27 + Math.sin(s.t * .3) * 3 : 13.5 + Math.sin(s.t * .5) * 2) + s.lead;
      this.move(a, dt, a.i ? 1.8 + Math.sin(s.t * .5 + 2) * 1.2 : -1.8 + Math.sin(s.t * .7) * .7, clamp(v0 + (aim - a.z) * .8, 26, 125), 9, this.boxes(a)); }
    for (const a of s.tr) { if (a.z < s.z - 32) this.enter(a, Math.max(s.z + 285, ...s.tr.map(b => b.z + 55)));
      this.move(a, dt, a.side * (hw(a.z) - 1.42), a.pace, 4.5, this.boxes(a)); }
  }
  cruise(a, dt) { // each has its own pace and favourite side, and passes or waits like everyone else
    const s = this.state, race = s.cam === 'race', quick = a.pace > 70; a.f = SHAPES[this.rivalType(a.i)][0] + .15;
    if (quick ? a.z > s.z + 230 || a.z < s.z - 120 : a.z > s.z + 420) this.enter(a, s.z - 62, -1); else if (!quick && a.z < s.z - 40) this.enter(a, s.z + 215 + a.i * 12);
    const pass = quick && a.z < s.z + 8 && s.mode === 'run'; // the quick one picks whichever side you leave open
    this.move(a, dt, pass ? (s.x > 0 ? -3.4 : 3.4) : a.side * 2.6 + Math.sin(s.t * .4 + a.i * 2) * .7, race ? a.pace + Math.sin(s.t * .23 + a.i) * 4 : 16 + a.i * 2, 8, this.boxes(a));
  }
  bump(hit, b, g) { const s = this.state; if (s.cam !== 'race' || hit < 3 || s.bt < .5) return; s.bumps++; s.hull = Math.max(.05, s.hull - Math.min(.3, hit * .007)); this.burst(g ? [cx(s.z) + s.x - g * 2.3, cy(s.z) + 1, s.z] : [cx(s.z) + s.x, cy(s.z) + 1, s.z + 3], 1, .4); if (b.traffic && !g) b.v = Math.min(60, b.v + hit * .4); }
  scrap(z) { const k = nearDeb(z); return { z: debZ(k), x: debX(k), v: 0, f: DEB, r: DEB, w: DEB, still: 1 }; } // wreckage as a box
  giveWay(b, g, o) { // a shoved craft slides over, but never into wreckage or a third craft; if there is no room, the player drops back instead
    const s = this.state, d = this.scrap(b.z), rest = this.boxes(b).filter(c => !c.me), lim = hw(b.z) - b.w - .22, free = (x, z) => ![d, ...rest].some(c => this.beside(b, c, z) && Math.abs(x - c.x) < b.w + c.w);
    const x = clamp(b.x + g * (o + .02), -lim, lim); if (free(x, b.z)) b.x = x; if (Math.abs(b.x - s.x) >= b.w + this.box().w) return;
    const f = this.box().f, z = s.z + f + b.r + .02; if (b.z <= s.z) s.z = b.z + b.f + 2.67; else if (free(b.x, z)) b.z = z; else s.z = b.z - b.r - f - .02;
  }
  rivalPose(i) { if (!this.state.rv) this.populate(); const v = this.state.rv[i], t = this.rivalType(i), q = this.pose(v.z, v.x, v.vx, t, .40), a = this.railPush(q, t); return a ? this.pose(v.z, v.x += a, v.vx, t, .40) : q; }
  bargePose(i) { const v = this.state.tr[i]; return this.pose(v.z, v.x, v.vx, BARGE, .34); }
  burst(p, fire, size) { const s = this.state; s.bst = [...p]; s.fire = fire; s.bsz = size; s.bt = 0; }
  leave(mode) { // hand over from driving to free flight
    const s = this.state, c = this.pose(s.z, s.x, s.vx, s.type, this.hover()), a = Math.atan(dcx(s.z)), v = mode === 'fall' ? 17 : 11, out = Math.sign(s.x) || 1;
    s.mode = mode; s.mt = 0; s.want = ''; s.fp = c.p; s.roll = c.roll; s.pit = c.pit; s.yaw0 = c.yaw; s.boost = 0; s.skimHold = false; s.sank = false; s.out = out;
    s.fv = [Math.sin(a) * v, mode === 'fall' ? 2.6 : 5.2, Math.cos(a) * v]; if (mode === 'fall') s.fv[0] += out * Math.max(6.5, Math.abs(s.vx) * .7); s.spin = -out; s.place = Math.min(8, s.place + (mode === 'fall' ? 1 : 2));
  }
  go(i) { // change course: start on its own road, past the first wreckage, with everyone placed again
    const s = this.state; s.mood = i; K = MOODS[i]; if (s.mode !== 'run') this.recover(); Object.assign(s, { z: K.rough[1] + 18, x: 0, vx: 0, boost: 0, goal: undefined, cap: 200, want: '', ramp: .6, lead: 0 }); this.speed = 60; this.populate();
  }
  stage(want) { // the demo buttons: move to just before an open edge or some wreckage, with the road clear
    const s = this.state; K = MOODS[s.mood]; if (s.mode !== 'run') this.recover(); const [D, wz, gz, gh] = K.rough; let z = Math.floor(s.z / D) * D + (want === 'fall' ? gz - gh - 33 : wz - 90); do z += D; while (want === 'fall' && [38, 50, 65, 33 + gh].some(d => gapD(z + d) <= 0));
    s.z = z; s.x = want === 'fall' ? hw(z) - 3.6 : 0; s.vx = 0; s.ramp = .8; s.hull = 1; s.cap = 200; s.goal = undefined; this.populate(); s.tr.forEach((a, i) => { a.z = -1e4 - i * 99; }); s.tr.forEach((a, i) => this.enter(a, z + 190 + i * 70)); s.rv.forEach(a => { if (a.free && a.pace < 70) { a.z = -1e4 - a.i * 99; this.enter(a, z + 170 + a.i * 30); } }); s.want = want;
  }
  fall() { this.leave('fall'); this.state.falls++; }
  wreck(block) { this.leave('wreck'); const s = this.state; s.wrecks++; s.hull = 0; s.block = !!block; if (block) s.fv = [0, 4.6, -3]; this.burst(s.fp, 1, 1); }
  flying() { const s = this.state; return { p: s.fp, yaw: s.yaw0, roll: s.roll, pit: s.pit }; }
  tumble(dt) {
    const s = this.state, v = s.fv, p = s.fp, sea = s.mode === 'fall'; s.mt += dt; this.speed = 5; s.z += (s.block ? 0 : 9) * Math.exp(-s.mt * 1.6) * dt;
    v[1] -= (sea ? 7.5 : 9) * dt; for (let i = 0; i < 3; i++) p[i] += v[i] * dt;
    if (sea) {
      s.roll += s.spin * 1.5 * dt; s.pit += .55 * dt;
      // the inner wing swings up over the edge: hold it above the road until it is clear, then keep the whole craft outside
      let inner = 99, up = 0; for (const w of outline(this.flying(), s.type)) { const o = across(w) * s.out - hw(w[2]); inner = Math.min(inner, o); if (o < .12) up = Math.max(up, .05 - above(w)); }
      if (inner > .15) s.clear = 1; else if (s.mt < .02) s.clear = 0;
      if (s.clear) { const need = railIn(p[2]) < 12 ? 1.1 : .15; if (inner < need) p[0] += s.out * Math.min(need - inner, 14 * dt); const far = Math.max(9.8, hw(p[2]) + 3.4); if (Math.abs(across(p)) > far) { v[0] = dcx(p[2]) * v[2]; p[0] = cx(p[2]) + s.out * far; } }
      else if (up > 0) { p[1] += up; v[1] = Math.max(v[1], 0); }
      v[2] = Math.min(v[2], this.archRoom(p[2]) * 3); // stop short of an arch or the tunnel wall
      if (p[1] < .25 && !s.sank) { s.sank = true; this.burst([p[0], .2, p[2]], 0, 1); v[0] *= .15; v[2] *= .15; v[1] = -2.2; }
    } else {
      v[0] *= 1 - dt * .9; v[2] *= 1 - dt * 1.6; s.brk = 1 - Math.exp(-s.mt * 2.1);
      s.roll += (Math.atan(bank(p[2])) - s.roll) * Math.min(1, dt * 3); s.pit += (-Math.atan(dcy(p[2])) - s.pit) * Math.min(1, dt * 3);
      const dz = debZ(nearDeb(p[2])); let a = 0, b = 0, up = 0, back = 0;
      for (const w of outline(this.flying(), s.type, s.brk)) { const x = across(w), m = hw(w[2]) - .18; a = Math.max(a, x - m); b = Math.max(b, -m - x); up = Math.max(up, .04 - above(w)); if (s.block || p[2] < dz) back = Math.max(back, w[2] - (dz - DEB)); }
      if (a || b) { p[0] += a && b ? (b - a) / 2 : b - a; v[0] *= -.3; }
      if (back > 0 && back < 7) { p[2] -= back; v[2] = Math.min(v[2], 0); }
      if (a || b || back > 0) { up = 0; for (const w of outline(this.flying(), s.type, s.brk)) up = Math.max(up, .04 - above(w)); }
      if (up > 0) { p[1] += up; v[1] = v[1] < -1.5 ? -v[1] * .3 : Math.max(0, v[1]); }
    }
    if (s.mt > (sea ? 3.4 : 2.9)) this.recover();
  }
  archRoom(z) { const per = K.kind === 2 ? 46 : K.kind === 1 ? 93.333 : 70, a = (Math.floor((z + 4) / per - .5) + 1.5) * per, [T, tc, th] = K.tube, t = Math.floor((z + T - tc + th + 2) / T) * T + tc - th + 6; return Math.max(0, Math.min(tun(a) ? 99 : a - z - 5.6, t > z - 1 ? t - z - 5.6 : 99)); }
  recover() { // back in the middle of the road, clear of wreckage, slower and with a fresh hull after a crash
    const s = this.state; if (s.hull <= 0) s.hull = 1; s.mode = 'run'; s.x = 0; s.vx = 0; s.brk = 0; s.pit = 0; s.ramp = 0; s.bt = 9; s.want = ''; s.block = false; s.clear = 0; s.cap = 200;
    const [D, wz, gz, gh] = K.rough, l = mod(s.z, D) - wz; if (l > -40 && l < 12) s.z += 12 - l; if (gapD(s.z) > 0) s.z += gh + 5 - (mod(s.z, D) - gz);
    if (s.rv) { s.rv.forEach((a, i) => { if (Math.abs(a.z - s.z) < 14) { a.z = -1e4; this.enter(a, s.z + 40 + i * 20); } }); s.tr.forEach(a => { if (a.z > s.z - 40 && a.z < s.z + 32) { a.z = -1e4; this.enter(a, s.z + 285); } }); }
  }
  draw() {
    const gl = this.gl, s = this.state, m = K = MOODS[s.mood], w = this.cv.width, h = this.cv.height, set = this.build(m.kind); if (!set.ok) { this.course(m.kind); return false; }
    const lost = s.cam === "race" && s.mode !== "run", home = this.pose(s.z, clamp(s.x, -3.5, 3.5), 0, s.type, .42);
    const me = lost ? { ...this.flying(), p: [...s.fp] } : this.pose(s.z, s.x, s.vx, s.type, this.hover()), rq = [0, 1, 2, 3, 4].map(i => this.rivalPose(i)), tq = [0, 1, 2].map(i => this.bargePose(i));
    const all = [me, ...rq], P = lost ? home.p : me.p, yaw = Math.atan(dcx(s.z));
    let ro, ta, foc = 1.55, up = [0, 1, 0];
    const rel = (r, u, f) => [P[0] + r * Math.cos(yaw) + f * Math.sin(yaw), P[1] + u, P[2] - r * Math.sin(yaw) + f * Math.cos(yaw)];
    if (lost) { // the camera stays by the road and watches
      const side = Math.sign(s.x) || 1, e = 1 - Math.exp(-s.mt * 2), sk = s.mode === 'wreck' ? .16 * Math.exp(-s.mt * 3) : 0;
      ro = rel(s.mode === 'fall' ? side * e * 1.6 : -side * e * 2.2, 2.5 + e * (s.mode === 'fall' ? 1.6 : .4) + Math.sin(s.t * 71) * sk, -6.4); ta = [s.fp[0], Math.max(.2, s.fp[1]) + .1, s.fp[2]]; ta[0] += Math.sin(s.t * 57) * sk; foc = 1.3; }
    else if (s.cam === 'race') { // close, low and wide; boost pulls the camera back and widens the view
      const e = s.boost * s.boost * (3 - 2 * s.boost), j = (.012 + e * .05), sh = f => Math.sin(s.t * f) * j;
      ro = rel(-s.x * .22 + sh(47), 2.75 - s.skim * .5 - e * .35 + sh(61), -6.3 - e * .3); const az = s.z + 14; ta = [cx(az) + s.x * .55, cy(az) + .05, az];
      foc = 1.24 - s.skim * .08 - e * .26; up = norm([-bank(s.z) * .9 + s.vx * .012, 1, 0]); }
    else if (s.cam === 'title') { ro = rel(5.2, 1.5, 7.4); ta = rel(3.2, 1.3, 0); foc = 1.45; }
    else if (s.cam === 'craft') { s.boost = 0; const a = .25 + Math.sin(s.t * .35) * .55; ro = rel(Math.sin(a) * 6.4, 2.7, Math.cos(a) * 6.4); const f = rel(0, .1, 0); ta = f; foc = 2.0; const d = norm([ta[0]-ro[0],0,ta[2]-ro[2]]); ta = [ta[0] - d[2] * 1.25, ta[1], ta[2] + d[0] * 1.25]; }
    else if (s.cam === 'course') { ro = rel(-15, 15, -24); ta = rel(9, -1, 26); foc = 1.35; }
    else { ro = rel(-3.6, 1.5, -6.4); ta = rel(4.4, .9, 3.5); foc = 1.5; }
    const f = norm([ta[0]-ro[0], ta[1]-ro[1], ta[2]-ro[2]]), r = norm(cross(up, f)), u = cross(f, r);
    const cam = [...r, ...u, ...f];
    const common = p => { gl.useProgram(p); gl.uniform2f(p.u.uRes, w, h); gl.uniform3fv(p.u.uRo, ro); gl.uniformMatrix3fv(p.u.uCam, false, cam); gl.uniform1f(p.u.uFoc, foc); gl.uniform1f(p.u.uTime, s.t); gl.uniform1f(p.u.uSplit, s.split); gl.uniform1i(p.u.uMask, s.mask); gl.uniform1i(p.u.uMaskL, s.maskL); gl.uniform4fv(p.u.uTrk, m.trk); gl.uniform4fv(p.u.uLay, m.bend); gl.uniform4fv(p.u.uWid, m.wide); gl.uniform4fv(p.u.uRy, m.rough); gl.uniform4f(p.u.uTn, ...m.tube, 0); gl.uniform2fv(p.u.uPd, m.pads); gl.uniform1f(p.u.uBoost, s.boost); gl.uniform1f(p.u.uBrk, lost && s.mode === "wreck" ? Math.max(.001, s.brk) : 0); gl.uniform4f(p.u.uBst, ...s.bst, s.bt); gl.uniform1f(p.u.uFire, s.fire); gl.uniform1f(p.u.uBsz, s.bsz); };
    gl.viewport(0, 0, w, h); gl.disable(gl.BLEND);
    const pos = all.flatMap(c => [...c.p, c.roll]);
    // sun's view, moved in whole texels so shadow edges do not crawl
    const L = norm(m.L), sr = norm(cross([0, 1, 0], L)), su = cross(L, sr), half = [15, 105], dot = (a, b) => a[0]*b[0] + a[1]*b[1] + a[2]*b[2];
    const mid = [6, 70].map((ahead, i) => { const z = P[2] + ahead, c = [cx(z), cy(z), z], q = half[i] / 256, a = Math.round(dot(c, sr) / q) * q, b = Math.round(dot(c, su) / q) * q, d = dot(c, L); return [0, 1, 2].map(k => sr[k]*a + su[k]*b + L[k]*d); });
    const world = p => { common(p); gl.uniform4fv(p.u['uP'], pos); gl.uniform4fv(p.u['uShp'], [...SHAPES[s.type], ...rq.flatMap((q, i) => SHAPES[this.rivalType(i)])]); gl.uniform1fv(p.u['uYaw'], all.map(c => c.yaw)); gl.uniform1fv(p.u['uPit'], all.map(c => c.pit)); gl.uniform4fv(p.u['uQ'], tq.flatMap(c => [...c.p, c.roll])); gl.uniform4fv(p.u['uQr'], tq.flatMap((c, i) => [c.yaw, c.pit, s.tr[i].brake, s.tr[i].ind])); gl.uniform3fv(p.u.uL, L);
      gl.uniform3fv(p.u['uSC'], mid.flat()); gl.uniform3fv(p.u.uSR, sr); gl.uniform3fv(p.u.uSU, su); gl.uniform2fv(p.u.uSH, half); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.noise); gl.uniform1i(p.u.uNoise, 0); this.vol.forEach((t, i) => { gl.activeTexture(gl.TEXTURE4 + i); gl.bindTexture(gl.TEXTURE_3D, t); }); gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_3D, this.hul); gl.uniform1i(p.u.uHul, 6); gl.uniform1fv(p.u['uTyp'], [s.type, ...rq.map((q, i) => this.rivalType(i))]); gl.uniform1i(p.u.uVol, 4); gl.uniform1i(p.u.uPaint, 5); gl.activeTexture(gl.TEXTURE0); };
    let p = set.shadow; gl.bindFramebuffer(gl.FRAMEBUFFER, this.sm.f); gl.viewport(0, 0, 1024, 512); world(p); if ((s.mask | s.maskL) >> 17 & 1) gl.drawArrays(gl.TRIANGLES, 0, 3); gl.viewport(0, 0, w, h);
    p = set.scene; world(p); gl.uniform3fv(p.u['uFin'], [...s.fin, .05,.62,.60, .95,.62,.10, .90,.10,.34, .46,.24,1.0, .25,.80,.22]);
    gl.uniform3fv(p.u.uSun, m.sun); gl.uniform3fv(p.u.uTop, m.top); gl.uniform3fv(p.u.uHor, m.hor); gl.uniform3fv(p.u.uSea, m.sea); gl.uniform3fv(p.u.uRock, m.rock);
    gl.uniform1f(p.u.uGlow, m.glow); gl.uniform1f(p.u.uFog, m.fog); gl.uniform1f(p.u.uCloud, m.cloud);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.sm.t); gl.uniform1i(p.u.uSh, 1); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.sign); gl.uniform1i(p.u.uSign, 2); gl.uniform1f(p.u.uWet, m.wet ?? .1); gl.activeTexture(gl.TEXTURE0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb[0].f); gl.drawArrays(gl.TRIANGLES, 0, 3);
    const put = (list) => { list.forEach(([n, t], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(p.u[n], i); }); gl.activeTexture(gl.TEXTURE0); }, seen = [['uTex', this.fb[0].t], ['uNor', this.gb[0]], ['uAlb', this.gb[1]]];
    const view = { ro, cam, foc, own: me.p }, was = this.old || view; this.old = view; this.frame = (this.frame + 1) % 1024; this.gi.reverse();
    p = this.pr.gi; common(p); put([...seen, ['uOld', this.gi[1].t]]); gl.uniform3fv(p.u.uRoP, was.ro); gl.uniformMatrix3fv(p.u.uCamP, false, was.cam); gl.uniform1f(p.u.uFocP, was.foc); gl.uniform3fv(p.u.uOwn, me.p.map((v, i) => v - was.own[i])); gl.uniform1f(p.u.uFrame, this.frame);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.gi[0].f); gl.viewport(0, 0, w + 1 >> 1, h + 1 >> 1); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.viewport(0, 0, w, h);
    p = this.pr.light; common(p); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb[1].f); put([...seen, ['uGi', this.gi[0].t]]); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindTexture(gl.TEXTURE_2D, this.fb[0].t);
    p = this.pr.inst; common(p); gl.uniform3fv(p.u.uL, L); gl.uniform3fv(p.u.uSun, m.sun); gl.uniform3fv(p.u.uHor, m.hor); gl.uniform1f(p.u.uFog, m.fog); gl.uniform1i(p.u.uTex, 0); gl.drawArraysInstanced(gl.TRIANGLES, 0, 12, 220);
    p = this.pr.part; common(p); gl.uniform4fv(p.u['uP'], pos); gl.uniform1f(p.u.uV, this.speed || 64); gl.uniform1f(p.u.uSkim, s.skim);
    gl.uniform3fv(p.u.uFin0, s.fin); gl.uniform4f(p.u.uJet, SHAPES[s.type][2], SHAPES[s.type][3] * (s.brk > 0 ? -1 : 1), all[0].yaw, all[0].pit); gl.uniform3fv(p.u.uMote, m.hor); gl.bindTexture(gl.TEXTURE_2D, this.fb[0].t); gl.uniform1i(p.u.uTex, 0);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.drawArrays(gl.POINTS, 0, 1000); if (s.mode === "run") gl.drawArrays(gl.LINES, 1000, 360); if (s.bt < 2.4) gl.drawArrays(gl.POINTS, 2000, 700); gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    p = this.pr.post; common(p);
    gl.bindTexture(gl.TEXTURE_2D, this.fb[1].t); gl.uniform1i(p.u.uTex, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.fb[0].t); gl.uniform1i(p.u.uDep, 1); gl.activeTexture(gl.TEXTURE0);
    const sh = (this.speed || 64) / 72; gl.uniform3f(p.u.uVel, Math.sin(yaw) * sh, 0, Math.cos(yaw) * sh);
    gl.uniform3fv(p.u.uLift, m.lift); gl.uniform3fv(p.u.uGain, m.gain); gl.uniform1f(p.u.uSat, m.sat);
    gl.drawArrays(gl.TRIANGLES, 0, 3); return true;
  }
}
