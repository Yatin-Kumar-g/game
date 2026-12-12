import { drawDiver } from './diver';
import Phaser from 'phaser';
import { FINISH, itemLane, Run, SIGHT, type RoadItem, type RunEvent } from './game';

const HEIGHT = 570;
const HORIZON = 179;
const GROUND = 475;

type Effect = RunEvent & { born: number };
const effectColors = { coin: 0xffce65, energy: 0x7cf4ab, hit: 0xff765c, break: 0xffa35d, form: 0x82f9ee };

export class RoadScene extends Phaser.Scene {
  private art!: Phaser.GameObjects.Graphics;
  private width = 960;
  private effects: Effect[] = [];
  private clock = 0;
  private labels: Phaser.GameObjects.Text[] = [];
  private used = 0;
  private turn = 0;

  constructor(private getRun: () => Run, private onReady: () => void) { super('road'); }

  create() {
    this.art = this.add.graphics();
    this.onReady();
  }

  show(event: RunEvent) {
    this.effects.push({ ...event, born: this.clock });
  }

  clearEffects() { this.effects = []; }

  update(_time: number, delta: number) {
    const run = this.getRun();
    this.clock += Math.min(delta, 50);
    run.tick(Math.min(delta / 1000, 0.05));
    const ratio = Math.max(0.1, this.scale.height / HEIGHT);
    this.width = this.scale.width / ratio;
    this.art.setScale(ratio).clear();
    this.landscape(run);
    this.road(run);
    this.used = 0;
    this.drawNear(run);
    for (let i = this.used; i < this.labels.length; i++) this.labels[i].setVisible(false);
    this.drawEffects(run);
  }

  private polygon(color: number, points: number[], alpha = 1) {
    const vertices: Phaser.Math.Vector2[] = [];
    for (let i = 0; i < points.length; i += 2) vertices.push(new Phaser.Math.Vector2(points[i], points[i + 1]));
    this.art.fillStyle(color, alpha).fillPoints(vertices, true);
  }

  private project(lane: number, depth: number) {
    const closeness = Math.max(0, Math.min(1.12, 1 - depth / SIGHT));
    const perspective = closeness ** 2;
    const roadWidth = 30 + this.width * 0.44 * perspective;
    return {
      x: this.width / 2 + (lane / 1.5) * roadWidth,
      y: HORIZON + (GROUND - HORIZON) * perspective,
      size: 0.08 + perspective * 0.92,
    };
  }

  private landscape(run: Run) {
    const g = this.art;
    const width = this.width;
    const sky = [0x465ccb, 0x6539aa, 0x221553][run.sector];
    const sea = [0x087cac, 0x12599e, 0x27367d][run.sector];
    g.fillStyle(sky).fillRect(0,0,width,HEIGHT);
    for (let i = 0; i < 36; i++) {
      g.fillStyle(0x86e2f4, i / 44).fillRect(0,i*5,width,5);
    }
    g.fillStyle(0xffd7ac,.18).fillCircle(width*.68,108,56);
    g.fillStyle(0xffddbb).fillCircle(width*.68,108,38);
    for (const side of [-1,1]) {
      for (let i = 0; i < 7; i++) {
        const x = width * (.5 + side * (.23 + i * .05));
        const h = 32 + 42 * Math.abs(Math.cos(i * 4 + side));
        this.polygon(0x384991,[x-28,HORIZON,x-6,HORIZON-h,x+20,HORIZON]);
        this.polygon(0x7784db,[x-6,HORIZON-h,x+20,HORIZON,x+4,HORIZON]);
      }
    }
    g.fillStyle(sea).fillRect(0,HORIZON,width,HEIGHT);
    for (let i = 0; i < 100; i++) {
      const depth = ((i * 13.37 - run.distance) % 140 + 140) % 140 - 15;
      const p = this.project(0,depth);
      const x = (i * 173.1 + Math.sin(run.time + i) * 7) % width;
      g.fillStyle(0x76fff2,.14 + .2 * Math.sin(i)**2)
        .fillEllipse(x,p.y, (25 + i%6*14)*p.size, 3*p.size);
    }
    g.lineStyle(2,0xafffff,.8).lineBetween(0,HORIZON,width,HORIZON);
  }

  private road(run: Run) {
    const g = this.art;
    for (const lane of [-1.5, 1.5]) {
      const a = this.project(lane,SIGHT);
      const b = this.project(lane,-15);
      g.lineStyle(4,0x83ffff,.55).lineBetween(a.x,a.y,b.x,b.y);
    }
    for (const lane of [-.5, .5]) {
      for (let mark = -1; mark < 12; mark++) {
        const depth = mark * 12 - run.distance % 12;
        if (depth < -15 || depth > SIGHT) continue;
        const a = this.project(lane, depth);
        const b = this.project(lane, depth + 5);
        g.lineStyle(Math.max(1, 4 * a.size), 0x93ffff, .57).lineBetween(a.x, a.y, b.x, b.y);
      }
    }
    for (const distance of [180, 360, FINISH]) {
      const depth = distance - run.distance;
      if (depth > SIGHT || depth < -10) continue;
      const left = this.project(-1.5, depth);
      const right = this.project(1.5, depth);
      const cell = (right.x - left.x) / 22;
      for (let i = 0; i < 22; i++) {
        const h = Math.max(1, left.size * 7);
        g.fillStyle(i % 2 ? 0xe8d3a6 : 0x202628).fillRect(left.x + i * cell, left.y - h, cell + .5, h * 2);
        g.fillStyle(i % 2 ? 0x202628 : 0xe8d3a6).fillRect(left.x + i * cell, left.y + h, cell + .5, h);
      }
    }
    for (let index = 10; index >= 0; index--) {
      const depth = index * 13 - run.distance % 13;
      if (depth < -5 || depth > SIGHT) continue;
      for (const lane of [-1.64, 1.64]) {
        const p = this.project(lane, depth);
        g.fillStyle(0x174774).fillRect(p.x - 3 * p.size, p.y - 27 * p.size, 6 * p.size, 29 * p.size);
        g.fillStyle(0x72fcf1).fillRect(p.x - 3 * p.size, p.y - 26 * p.size, 6 * p.size, 8 * p.size);
      }
    }
  }

  private drawNear(run: Run) {
    for (let index = run.road.length - 1; index >= 0; index--) {
      const item = run.road[index];
      const depth = item.at - run.distance;
      if (item.passed || depth > SIGHT || depth < 0) continue;
      const p = this.project(itemLane(item, run.time), depth);
      this.item(item, p.x, p.y, p.size, run.time);
    }
    const player = this.project(run.position, 0);
    const size = 0.86 + run.energy * 0.005;
    this.runner(player.x, player.y, size, run);
  }

  private item(item: RoadItem, x: number, y: number, s: number, time: number) {
    const g = this.art;
    const bob = Math.sin(time * 5 + item.at) * 5 * s;
    if (item.kind === 'gun') {
      const radius = 14 + 19 * s;
      const cy = y - radius - 10*s + bob;
      g.fillStyle(0x072546).fillCircle(x,cy,radius);
      g.lineStyle(2,0xffce64).strokeCircle(x,cy,radius);
      const unit = radius / 16;
      g.fillStyle(0xffce64).fillRect(x-9*unit,cy-9*unit,18*unit,5*unit)
        .fillRect(x-7*unit,cy-5*unit,5*unit,6*unit);
      const label = this.labels[this.used] ?? this.add.text(0,0,'',{
        fontFamily:'Arial',fontStyle:'bold',color:'#ffffff'
      }).setOrigin(.5);
      this.labels[this.used++] = label;
      label.setVisible(true).setText(String(item.hp)).setFontSize(Math.max(13,radius*.78*this.art.scaleX))
        .setPosition(x*this.art.scaleX,(cy+radius*.43)*this.art.scaleY);
      return;
    }
    if (item.kind === 'coin' || item.kind === 'food' || item.kind === 'cell') {
      const color = { coin: 0xffc85c, food: 0x8af6a1, cell: 0x72e5ff }[item.kind];
      g.fillStyle(0x101618, .35).fillEllipse(x, y + 2 * s, 33 * s, 9 * s);
      y += bob - 24 * s;
      g.fillStyle(color, .17).fillCircle(x, y, 25 * s);
      g.fillStyle(0x233738).fillCircle(x, y, 15 * s);
      g.lineStyle(2.5 * s, color).strokeCircle(x, y, 14 * s);
      if (item.kind === 'coin') {
        g.lineStyle(2 * s, color).strokeEllipse(x, y, 10 * s, 17 * s);
      } else if (item.kind === 'food') {
        g.fillStyle(color).fillRoundedRect(x - 2 * s, y - 8 * s, 4 * s, 16 * s, s)
          .fillRoundedRect(x - 8 * s, y - 2 * s, 16 * s, 4 * s, s);
      } else {
        this.polygon(color, [x, y - 10 * s, x + 6 * s, y, x, y + 10 * s, x - 6 * s, y]);
      }
      return;
    }
    g.fillStyle(0x131918, .55).fillEllipse(x, y + 2 * s, 69 * s, 13 * s);
    if (item.kind === 'barrier') {
      g.fillStyle(0x232629).fillRect(x - 29 * s, y - 26 * s, 6 * s, 27 * s)
        .fillRect(x + 23 * s, y - 26 * s, 6 * s, 27 * s);
      g.fillStyle(0xf3714d).fillRoundedRect(x - 35 * s, y - 37 * s, 70 * s, 24 * s, 4 * s);
      for (let i = -26; i < 25; i += 12) {
        this.polygon(0x462d2b, [x + i * s, y - 35 * s, x + (i + 5) * s, y - 35 * s,
          x + (i - 2) * s, y - 16 * s, x + (i - 7) * s, y - 16 * s]);
      }
    } else if (item.kind === 'crate') {
      g.fillStyle(0x624732).fillRoundedRect(x - 25 * s, y - 44 * s, 50 * s, 44 * s, 4 * s);
      g.lineStyle(3 * s, 0xcd9962).strokeRoundedRect(x - 22 * s, y - 42 * s, 44 * s, 39 * s, 4 * s)
        .lineBetween(x - 20 * s, y - 5 * s, x + 20 * s, y - 40 * s)
        .lineBetween(x - 20 * s, y - 40 * s, x + 20 * s, y - 5 * s);
    } else {
      y += bob - 26 * s;
      g.fillStyle(0x15252a).fillRoundedRect(x - 32 * s, y - 9 * s, 64 * s, 19 * s, 6 * s);
      g.fillStyle(0x7d7887).fillRoundedRect(x - 23 * s, y - 17 * s, 46 * s, 34 * s, 7 * s);
      g.fillStyle(0x263035).fillRoundedRect(x - 17 * s, y - 8 * s, 34 * s, 15 * s, 4 * s);
      for (let i = 0; i < item.maxHp; i++) {
        g.fillStyle(i < item.hp ? 0xff775d : 0x6a474b).fillRect(x + (i * 6 - item.maxHp * 3) * s, y - 3 * s, 5 * s, 5 * s);
      }
    }
  }

  private runner(x: number, y: number, s: number, run: Run) {
    const g = this.art;
    this.turn += (Math.max(-1,Math.min(1,(run.lane-run.position)*4 + run.direction)) - this.turn) * .18;
    g.fillStyle(0x80fff5,.35).fillEllipse(x,y+4,82*s,22*s);
    g.fillStyle(0x142749).fillEllipse(x,y,71*s,15*s);
    g.lineStyle(2,run.form.color).strokeEllipse(x,y,71*s,15*s);
    drawDiver(g,x,y,s,run.form.color,run.formIndex,this.turn,run.weapon);
  }

  private drawEffects(run: Run) {
    const g = this.art;
    this.effects = this.effects.filter(event => this.clock - event.born < (event.kind === 'shot' ? 120 : 480));
    for (const event of this.effects) {
      const age = this.clock - event.born;
      const p = this.project(event.lane, event.at - run.distance);
      if (event.kind === 'shot') {
        const target = this.project(event.lane, (event.beamEnd ?? event.at) - run.distance);
        g.lineStyle(9, 0x68f5e8, .20 * (1 - age / 120))
          .lineBetween(p.x + 27, p.y - 69, target.x, target.y - 23 * target.size);
        g.lineStyle(2, 0xd0fff3, 1 - age / 120)
          .lineBetween(p.x + 27, p.y - 69, target.x, target.y - 23 * target.size);
        continue;
      }
      const color = effectColors[event.kind as keyof typeof effectColors];
      if (color === undefined) continue;
      const scale = age / 480;
      g.lineStyle(3 * (1 - scale), color, .9 - scale * .7)
        .strokeCircle(p.x, p.y - 37 * p.size, (12 + 58 * scale) * p.size);
      for (let particle = 0; particle < 9; particle++) {
        const angle = particle * Math.PI * 2 / 9;
        g.fillStyle(color, 1 - scale).fillCircle(
          p.x + Math.cos(angle) * scale * 70 * p.size,
          p.y - 37 * p.size + Math.sin(angle) * scale * 70 * p.size,
          (3 - 2 * scale) * p.size,
        );
      }
    }
  }
}
