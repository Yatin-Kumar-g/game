import * as T from 'three';
import { formation, itemLane, SIGHT, type RoadItem, type Run, type RunEvent } from './game';
import { diver, leviathan, ModelBatch, reefCrawler } from './models';
import { LANE, METRE, Ocean } from './ocean';

type Particle = {
  x:number; y:number; z:number; vx:number; vy:number; vz:number;
  age:number; life:number; color:number; size:number;
};
type Shot = RunEvent & { born:number };

export class Battlefield {
  private scene = new T.Scene();
  private camera = new T.PerspectiveCamera(60,1,.1,250);
  private renderer: T.WebGLRenderer;
  private ocean = new Ocean(this.scene);
  private models = new ModelBatch(this.scene);
  private particles: Particle[] = [];
  private shots: Shot[] = [];
  private labels = new Map<string,T.Sprite[]>();
  private lastTime = 0;
  private turn = 0;
  private recoil = 0;
  private time = 0;
  laneWidth = 100;

  constructor(host: HTMLElement, canvas:HTMLCanvasElement, context:WebGL2RenderingContext,
              private getRun:()=>Run, updateHud:()=>void) {
    this.renderer = new T.WebGLRenderer({canvas,context,antialias:true});
    this.renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));
    host.appendChild(canvas);
    const resize = () => {
      const w = Math.max(1,host.clientWidth), h = Math.max(1,host.clientHeight);
      this.renderer.setSize(w,h);
      this.camera.aspect = w/h;
      const scale = Math.max(1,.70/this.camera.aspect);
      this.camera.position.set(0,8.4*scale,11*scale);
      this.camera.rotation.x = -.34;
      this.camera.updateProjectionMatrix();
      this.camera.updateMatrixWorld();
      this.laneWidth = new T.Vector3(LANE,0,0).project(this.camera).x*w/2;
    };
    new ResizeObserver(resize).observe(host);
    resize();
    this.renderer.setAnimationLoop(now => {
      const dt = Math.max(0, Math.min(.05,(now-this.lastTime)/1000));
      this.lastTime = now;
      const run = this.getRun();
      run.tick(dt);
      this.draw(run,run.state === 'paused' ? 0 : dt);
      updateHud();
    });
  }

  clearEffects() {
    this.particles.length = this.shots.length = 0;
    this.turn = this.recoil = 0;
  }

  show(event: RunEvent) {
    if (event.kind === 'shot') {
      this.shots.push({...event,born:this.time});
      this.recoil = 1;
      return;
    }
    const colors: Partial<Record<RunEvent['kind'],number>> = {
      energy:0x89ffae, coin:0xffd557, form:0x65fff1, hit:0xff6647,
      break:0xffaf45, win:0xffdd6d,
    };
    const tint = colors[event.kind];
    if (!tint) return;
    const count = event.kind === 'form' || event.kind === 'win' ? 44 : 15;
    for (let i=0;i<count && this.particles.length<360;i++) {
      const angle = Math.random()*Math.PI*2;
      const speed = 1 + Math.random()*3;
      this.particles.push({
        x:event.lane*LANE,y:.8,z:(this.getRun().distance-event.at)*METRE,
        vx:Math.sin(angle)*speed,vy:Math.random()*5+1,vz:Math.cos(angle)*speed,
        life:.37+Math.random()*.45,age:0,color:i%4 ? tint : 0xfff5df,size:.07+Math.random()*.14,
      });
    }
  }

  private label(value:string,x:number,y:number,z:number,size:number) {
    let pool = this.labels.get(value);
    if (!pool) {
      pool = [];
      this.labels.set(value,pool);
    }
    let sprite = pool.find(entry=>!entry.visible);
    if (!sprite) {
      const c = document.createElement('canvas');
      c.width = 384;
      c.height = 160;
      const ctx = c.getContext('2d')!;
      ctx.font = '900 ' + (value.length>4 ? '52' : '112') + 'px Arial';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.strokeStyle = '#102c44';
      ctx.lineWidth = 14;
      ctx.strokeText(value,192,85);
      ctx.fillStyle = '#fffce6';
      ctx.fillText(value,192,85);
      const map = new T.CanvasTexture(c);
      map.colorSpace = T.SRGBColorSpace;
      sprite = new T.Sprite(new T.SpriteMaterial({map,depthWrite:false,fog:false}));
      this.scene.add(sprite);
      pool.push(sprite);
    }
    sprite.visible = true;
    sprite.position.set(x,y,z);
    sprite.scale.set(size*2.4,size,1);
  }

  private draw(run:Run,dt:number) {
    this.time += dt;
    for (const pool of this.labels.values()) for (const sprite of pool) sprite.visible = false;
    const m = this.models;
    m.begin();
    this.ocean.draw(m,run,this.camera);
    for (const item of run.road) {
      const distance = item.at-run.distance;
      if (distance>SIGHT) break;
      if (item.passed || distance<0) continue;
      const x = itemLane(item,run.time)*LANE;
      const z = -distance*METRE;
      m.joint(x,0,z);
      this.item(item,run,x,z);
      m.back();
    }
    if (run.fightingBoss && run.bossTimer>0) {
      const x = run.bossLane*LANE;
      m.part('block',0xff5647,x,.065,-10,2.68,.025,26,0,0,0,false);
      for (let i=0;i<9;i++) {
        m.part('block',0xffca73,x,.09,-i*3+this.time*8%3,2.64,.025,.22,0,0,0,false);
      }
    }
    this.turn = T.MathUtils.damp(this.turn,T.MathUtils.clamp((run.lane-run.position)*3+run.direction,-1,1),10,dt);
    this.recoil = Math.max(0,this.recoil-dt*8);
    const scale = (.92+run.energy*.003) * (run.squad>1 ? .69 : 1);
    let index=0;
    for (const member of formation(run.position,run.squad)) {
      m.joint(member.lane*LANE,0,member.row*1.12,0,0,0,scale);
      diver(m,run.form.color,run.formIndex,run.weapon,this.time+index++,this.turn,this.recoil);
      m.back();
    }
    this.effects(run,dt);
    m.end();
    this.renderer.render(this.scene,this.camera);
  }

  private item(item:RoadItem,run:Run,x:number,z:number) {
    const m = this.models;
    const t = this.time + item.at;
    const hover = 1.03+.14*Math.sin(t*3);
    switch (item.kind) {
      case 'drone':
        reefCrawler(m,t,item.maxHp>=6);
        m.part('block',0x432845,0,1.47,0,1.24,.12,.12);
        m.part('block',0xff8962,0,1.47,.07,1.22*item.hp/item.maxHp,.11,.04,0,0,0,false);
        break;
      case 'boss':
        leviathan(m,t,run.fightingBoss ? 1-run.bossTimer/1.65 : 0);
        m.part('block',0x2e1e50,0,5.85,0,6,.34,.24);
        m.part('block',0xff6472,0,5.85,.13,6*item.hp/item.maxHp,.3,.06,0,0,0,false);
        this.label('LEVIATHAN',x,6.7,z,2);
        break;
      case 'double':
      case 'recruit': {
        const tint = item.kind==='double' ? 0x71edff : 0x74ffad;
        for (const side of [-1,1]) {
          m.part('block',0x113754,side*1.26,1.12,0,.19,2.2,.26);
          m.part('block',tint,side*1.26,1.13,.14,.09,2.18,.04,0,0,0,false);
        }
        m.part('block',0x115968,0,1.87,0,2.55,1.12,.19);
        m.part('block',tint,0,2.45,0,2.75,.11,.28,0,0,0,false);
        m.part('block',tint,0,.08,0,2.58,.07,.36,0,0,0,false);
        this.label(item.kind==='double' ? '×2' : '+2',x,1.9,z+.2,1.34);
        break;
      }
      case 'gun':
        m.part('ring',0xffc245,0,hover+.44,0,2.1,2.1,2.1,-.23);
        m.part('tube',0x1b3048,0,hover+.44,0,1.85,.15,1.85,Math.PI/2-.23);
        m.part('block',0xffd45c,0,hover+.78,.19,1.05,.23,.18);
        m.part('block',0xffd45c,-.28,hover+.57,.19,.23,.36,.18,0,0,-.25);
        this.label(String(item.hp),x,hover+.09,z+.29,1.04);
        break;
      case 'coin':
        m.joint(0,hover,0,-.25,t*3);
        m.part('tube',0xffb21c,0,0,0,1.02,.21,1.02,Math.PI/2);
        for (const side of [-1,1]) {
          m.part('ring',0xffee82,0,0,side*.11,.93,.93,.93);
          m.part('rock',0xffe568,0,0,side*.13,.34,.62,.12);
        }
        m.back();
        break;
      case 'food':
        m.part('shell',0x237653,0,hover,0,1.15,1.15,1.15);
        m.part('block',0xc0ffbf,0,hover,.56,.72,.19,.14,0,0,0,false);
        m.part('block',0xc0ffbf,0,hover,.56,.19,.72,.14,0,0,0,false);
        break;
      case 'cell':
        m.part('rock',0x36caff,0,hover,0,.84,1.54,.84,0,t*2);
        m.part('ring',0x8bffff,0,hover,0,1.4,1.4,1.4,t,0,0,false);
        break;
      case 'crate':
      case 'barrier':
        m.part('block',0xf68042,0,.69,0,2.35,1.38,.88);
    }
  }

  private effects(run:Run,dt:number) {
    this.shots = this.shots.filter(shot=>this.time-shot.born<.16);
    for (const shot of this.shots) {
      const t = (this.time-shot.born)/.16;
      const x = T.MathUtils.lerp(shot.lane*LANE+.27,(shot.targetLane ?? shot.lane)*LANE,t);
      const start = (shot.at-run.distance)*.28;
      const z = T.MathUtils.lerp(-start-.38,(run.distance-(shot.beamEnd ?? shot.at))*METRE,t);
      this.models.part('shell',0x8bfff8,x,.92,z,.105,.11,1.35,0,0,0,false);
      this.models.part('shell',0xfff8cf,x,.92,z-.46,.14,.14,.42,0,0,0,false);
    }
    this.particles = this.particles.filter(p => {
      p.age += dt;
      if (p.age>=p.life) return false;
      p.vy -= 10*dt;
      p.x += p.vx*dt;
      p.y += p.vy*dt;
      p.z += p.vz*dt;
      const size = p.size*(1-p.age/p.life);
      this.models.part('rock',p.color,p.x,p.y,p.z,size,size*1.4,size,p.age*9,0,0,false);
      return true;
    });
  }
}
