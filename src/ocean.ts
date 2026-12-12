import * as T from 'three';
import { ModelBatch } from './models';
import type { Run } from './game';

export const LANE = 3.2;
export const METRE = .51;
const navy = 0x284664;
const ice = 0xaafff6;
const gold = 0xffad3b;

export class Ocean {
  private water = new T.ShaderMaterial({
    uniforms: { clock: {value:0}, deep:{value:new T.Color()}, shallow:{value:new T.Color()} },
    vertexShader: `
      uniform float clock;
      varying vec3 world;
      void main() {
        world = (modelMatrix * vec4(position,1.)).xyz;
        world.y += .10 * sin(world.z * 1.5 + clock * 2.) + .07 * cos(world.x + clock);
        gl_Position = projectionMatrix * viewMatrix * vec4(world,1.);
      }`,
    fragmentShader: `
      uniform float clock;
      uniform vec3 deep, shallow;
      varying vec3 world;
      void main() {
        vec2 uv = world.xz;
        float swell = sin(uv.y*1.6+clock+sin(uv.x*.8))+cos(uv.x*.5-clock*.6);
        float ripples = sin(uv.y*5.+clock*2.+cos(uv.x*1.6+clock)) + sin(uv.x*1.3 + uv.y*3.+clock);
        float crest = smoothstep(1.65,1.94,ripples);
        vec3 sea = mix(deep,shallow,.54+swell*.18);
        sea += crest*vec3(.63,.79,.79);
        sea = mix(sea,vec3(.55,.87,.94),smoothstep(30.,112.,-uv.y));
        gl_FragColor=vec4(sea,1.);
        #include <colorspace_fragment>
      }`,
  });
  private sky = new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,
    uniforms:{ zenith:{value:new T.Color()}, horizon:{value:new T.Color()} },
    vertexShader:`varying vec3 dir;
      void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec3 dir;
      uniform vec3 zenith,horizon;
      void main(){
        vec3 ray=normalize(dir);
        vec3 c=mix(horizon,zenith,smoothstep(-.04,.29,ray.y));
        float r=length(ray-normalize(vec3(.16,.093,-1.)));
        c+=vec3(.65,.38,.13)*exp(-r*13.);
        c=mix(c,vec3(1.,.93,.67),1.-smoothstep(.047,.049,r));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
  });
  private dome = new T.Mesh(new T.SphereGeometry(165,32,18),this.sky);
  constructor(scene:T.Scene) {
    const sea = new T.Mesh(new T.PlaneGeometry(300,180,80,110),this.water);
    sea.rotation.x = -Math.PI/2;
    sea.position.set(0,-.92,-60);
    scene.add(sea,this.dome,new T.HemisphereLight(0xfff9ec,0x9bb9ef,1.85));
    const key = new T.DirectionalLight(0xffedce,2.2);
    key.position.set(-12,19,8);
    scene.add(key);
    scene.fog = new T.FogExp2(0xaedff2,.014);
  }

  draw(m:ModelBatch,run:Run,camera:T.Camera) {
    const sector = run.sector;
    this.dome.position.copy(camera.position);
    this.sky.uniforms.zenith.value.setHex([0x2483dd,0x6056bc,0x242252][sector]);
    this.sky.uniforms.horizon.value.setHex([0xbef6ff,0xffc99d,0xb887d7][sector]);
    this.water.uniforms.deep.value.setHex([0x006fa6,0x15539d,0x183586][sector]);
    this.water.uniforms.shallow.value.setHex([0x19d9cf,0x3abfce,0x4950b1][sector]);
    this.water.uniforms.clock.value = run.time;
    for (let i=0;i<7;i++) {
      const x = (i-3)*10 + Math.sin(run.time*.1+i)*1.6;
      for (let j=0;j<4;j++) {
        m.part('shell',0xfffaff,x+2.7*j,11+Math.sin(i*13)*3+Math.sin(j)*1.3,-67,9,2.7+j%2,5);
      }
    }
    for (const side of [-1,1]) {
      for (let i=0;i<6;i++) {
        const z = ((run.distance*.095+i*16+(side+1)*4)%96)-82;
        const x = side*(11+Math.abs(Math.sin(i*35))*6);
        m.joint(x,-.9,z,0,i*1.78);
        this.island(m,i,run.time);
        m.back();
      }
    }
    this.bridge(m,run);
  }

  private island(m:ModelBatch,index:number,t:number) {
    m.part('shell',0x87eadd,0,0,0,12,.5,10);
    m.part('rock',0xf3c581,0,.2,0,10,2,8);
    m.part('rock',0x49b587,0,.63,0,8,1.85,6);
    m.part('rock',0x417996,1.6,1,-1,4,4.5,3.8);
    m.part('rock',0x268879,1.7,2.6,-1,3.4,1.75,3.5);
    if (index%3===1) {
      m.part('tube',0xf4e8cd,-1.1,3,0,1.65,4.7,1.65);
      m.part('tube',0xe84e41,-1.1,3.6,0,1.68,1.2,1.68);
      m.part('tube',navy,-1.1,5.35,0,2.2,.25,2.2);
      m.part('tube',0xffdc82,-1.1,5.95,0,1.35,1,1.35,0,0,0,false);
      m.part('spike',0xe74940,-1.1,6.9,0,2.2,1.1,2.2);
    } else {
      m.joint(-1.4,1,.4,0,0,.23);
      m.part('tube',0x945e3d,0,1.5,0,.37,3.4,.37);
      for (let a=0;a<7;a++) {
        m.joint(0,3.1,0,.25+.1*Math.sin(t*1.7+a),a*.898);
        m.part('rock',a%2 ? 0x36ad65 : 0x87cf55,0,.18,1.05,1.15,.37,3.55);
        m.back();
      }
      m.back();
    }
  }

  private bridge(m:ModelBatch,run:Run) {
    m.part('block',navy,0,-.47,-32,10.1,.8,88);
    for (let i=0;i<22;i++) {
      const z = 8 - i*4 + (run.distance*METRE)%4;
      m.part('block',0x466d83,0,-.08,z,9.5,.15,3.94);
      for (const side of [-1,1]) {
        const edge = side*4.94;
        m.part('block',0x7191a0,side*4.35,-.02,z,.7,.06,3.92);
        m.part('block',0xd5f1ee,side*1.6,.013,z,.055,.02,1.78);
        m.part('block',navy,edge,.13,z,.35,.42,3.98);
        m.part('block',ice,edge,.36,z,.16,.055,3.85,0,0,0,false);
        m.part('block',gold,side*4.59,.06,z,.12,.07,3.94);
        m.part('block',navy,edge,.42,z-1.8,.46,.98,.42);
        m.part('block',gold,edge,.84,z-1.8,.49,.21,.46);
        m.part('block',ice,edge,.98,z-1.8,.35,.09,.35,0,0,0,false);
      }
    }
    for (const at of [180,360,600]) {
      const z = (run.distance-at)*METRE;
      if (z < -65 || z>7) continue;
      for (let i=0;i<20;i++) {
        m.part('block',i%2 ? ivoryStripe : navy,(i-9.5)*.46,.036,z,.46,.025,.5);
      }
    }
  }
}
const ivoryStripe = 0xf9ffef;
