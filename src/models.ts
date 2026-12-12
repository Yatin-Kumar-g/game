import * as T from 'three';

// Shared primitive batches keep the draw count independent of the size of a wave.
const shapes = {
  block: new T.BoxGeometry(),
  shell: new T.SphereGeometry(.5, 12, 8),
  rock: new T.DodecahedronGeometry(.5),
  tube: new T.CylinderGeometry(.5, .5, 1, 12),
  spike: new T.ConeGeometry(.5, 1, 8),
  ring: new T.TorusGeometry(.43, .07, 6, 20),
};
type Shape = keyof typeof shapes;
const surface = new T.MeshStandardMaterial({ roughness: .74, flatShading: true });
const glow = new T.MeshBasicMaterial();
const pose = new T.Object3D();
const color = new T.Color();

export class ModelBatch {
  private batches = new Map<string,T.InstancedMesh>();
  private parent = new T.Matrix4();
  private stack: T.Matrix4[] = [];
  private depth = 0;
  constructor(private scene: T.Scene) {}

  begin() {
    for (const batch of this.batches.values()) batch.count = 0;
  }

  end() {
    for (const batch of this.batches.values()) {
      batch.instanceMatrix.needsUpdate = true;
      if (batch.instanceColor) batch.instanceColor.needsUpdate = true;
    }
  }

  // Local joint transforms are reused from one frame to the next.
  joint(x:number,y:number,z:number,rx=0,ry=0,rz=0,scale=1) {
    const saved = this.stack[this.depth++] ?? new T.Matrix4();
    this.stack[this.depth-1] = saved.copy(this.parent);
    pose.position.set(x,y,z);
    pose.rotation.set(rx,ry,rz);
    pose.scale.setScalar(scale);
    pose.updateMatrix();
    this.parent.multiply(pose.matrix);
  }

  back() { this.parent.copy(this.stack[--this.depth]); }

  part(shape: Shape, tint:number, x:number,y:number,z:number,
       w:number,h:number,d:number,rx=0,ry=0,rz=0,lit=true) {
    const key = shape + (lit ? 'lit' : 'bright');
    let batch = this.batches.get(key);
    if (!batch) {
      batch = new T.InstancedMesh(shapes[shape],lit ? surface : glow,2048);
      batch.frustumCulled = false;
      batch.count = 0;
      this.batches.set(key,batch);
      this.scene.add(batch);
    }
    pose.position.set(x,y,z);
    pose.scale.set(w,h,d);
    pose.rotation.set(rx,ry,rz);
    pose.updateMatrix();
    pose.matrix.premultiply(this.parent);
    batch.setMatrixAt(batch.count,pose.matrix);
    batch.setColorAt(batch.count++,color.setHex(tint));
  }
}

const dark = 0x13263f;
const ivory = 0xfff4df;
const mint = 0x64fff2;
const sides = [-1,1];

export function diver(m:ModelBatch, suit:number, tier:number, weapon:number, t:number, turn:number, recoil:number) {
  const lean = Math.sin(t*3)*.015;
  m.part('shell',0x213551,0,.016,0,1.12,.025,.74);
  for (const side of sides) {
    m.joint(side*.17,.63,0,side*.09,0,side*.12);
    m.part('tube',dark,0,-.24,0,.23,.51,.23);
    m.part('tube',suit,0,-.37,0,.25,.16,.26);
    m.part('shell',dark,0,-.54,-.07,.30,.21,.47);
    m.part('block',ivory,0,-.6,-.07,.27,.07,.4);
    m.back();
  }
  m.joint(0,.64+lean,0,-.10,-turn*.27,-turn*.14);
  m.part('shell',dark,0,.29,0,.69,.81,.50);
  m.part('shell',suit,0,.43,0,.80,.58,.58);
  m.part('tube',dark,0,.62,0,.50,.15,.50);
  m.part('shell',ivory,0,.95,0,.85,.83,.82);
  m.part('shell',suit,0,1.04,0,.865,.68,.84);
  m.part('shell',dark,0,.95,-.13,.88,.48,.75);
  m.part('block',dark,0,.94,.39,.47,.15,.07);
  m.part('block',mint,0,.94,.43,.29,.04,.03,0,0,0,false);
  m.part('block',dark,0,.35,.29,.46,.52,.21);
  for (const side of sides) {
    m.part('tube',ivory,side*.40,.94,0,.25,.10,.25,0,0,Math.PI/2);
    m.part('tube',dark,side*.405,.94,0,.17,.13,.17,0,0,Math.PI/2);
    m.part('shell',tier ? 0xffbb46 : ivory,side*.155,.35,.39,.21,.53,.22);
    m.part('tube',dark,side*.155,.33,.39,.22,.13,.23);
    m.part('block',mint,side*.155,.33,.51,.11,.04,.02,0,0,0,false);
    m.joint(side*.39,.48,0,.12+recoil*.11,0,side*.16);
    m.part('shell',suit,0,0,0,.32,.34,.39);
    m.part('shell',dark,0,-.18,-.13,.25,.32,.5,.82);
    m.part('shell',ivory,0,-.24,-.33,.26,.27,.27);
    if (tier===2) m.part('spike',0xffcc59,0,.16,0,.18,.32,.19);
    m.back();
  }
  m.joint(.43,.32,-.45+recoil*.12,recoil*.12);
  m.part('block',dark,0,0,0,.28,.29,.70);
  m.part('block',ivory,0,.1,0,.31,.17,.49);
  m.part('tube',0x2f5168,0,0,-.39,.20,.61+weapon*.11,.20,Math.PI/2);
  m.part('block',mint,0,.20,0,.1,.038,.34,0,0,0,false);
  if (recoil>.45) m.part('spike',0xffed93,0,0,-.88,.29,.45,.29,-Math.PI/2,0,0,false);
  m.back();
  m.back();
}

export function reefCrawler(m:ModelBatch,t:number, armored:boolean) {
  const red = armored ? 0xbb51a1 : 0xf04c4f;
  m.part('shell',0x203754,0,.018,0,1.37,.025,.88);
  m.joint(0,.47+.055*Math.sin(t*12),0,0,0,.07*Math.sin(t*6));
  for (const side of sides) {
    for (let i=0;i<3;i++) {
      m.joint(side*.42,-.04,i*.24-.28,Math.sin(t*10+i*2+side)*.5,0,side*.64);
      m.part('spike',0x7d3355,0,-.22,0,.22,.58,.24,Math.PI);
      m.back();
    }
    m.joint(side*.54,.03,.32,Math.sin(t*7+side)*.28,0,side*.3);
    m.part('shell',red,0,.05,.16,.42,.49,.45);
    m.part('spike',0xffad61,0,.26,.25,.23,.38,.26,.55);
    m.back();
  }
  m.part('rock',red,0,.10,0,1.42,1.06,1.22);
  m.part('shell',0x392146,0,.12,.45,1.05,.43,.38);
  for (const side of sides) {
    m.part('shell',0xffeb80,side*.20,.15,.63,.22,.14,.10,0,0,side*.33,false);
    m.part('spike',0xffbf7c,side*.32,.59,0,.25,.53,.25,0,0,-side*.4);
  }
  m.back();
}

export function leviathan(m:ModelBatch,t:number,charge:number) {
  const pulse = .16*Math.sin(t*2.9);
  m.joint(0,2.6+pulse,0);
  for (const side of sides) {
    for (let arm=0;arm<3;arm++) {
      m.joint(side*.85,-.32,arm*.66-.7,0,side*(arm-1)*.48,side*(1.08+arm*.41));
      for (let j=0;j<6;j++) {
        const r = .91-.108*j;
        m.joint(0,-.49,0,.16,0,side*(Math.sin(t*3+j*.6+arm)*.28-.09+charge*.11));
        m.part('shell',0x9341ad,0,0,0,r,1,r);
        m.part('shell',0xff8eb4,0,0,r*.45,r*.44,r*.5,r*.24);
      }
      for (let j=0;j<7;j++) m.back();
    }
    m.part('spike',0xf5a953,side*1.13,1.25,0,.74,1.95,.88,0,0,-side*.54);
  }
  m.part('shell',0x74369c,0,.16,0,3.82,4.35,3.33);
  m.part('shell',0x321c5b,0,-.12,1.18,3.26,1.75,1.12);
  for (const side of sides) {
    m.part('shell',0xffb855,side*.67,.03,1.7,.82,.4,.24,0,0,side*.28,false);
    m.part('shell',0x221634,side*.67,.03,1.82,.12,.33,.11);
  }
  m.part('rock',0x81fbff,0,1.05,1.5,.56,.83,.54,0,t,0,false);
  m.back();
}
