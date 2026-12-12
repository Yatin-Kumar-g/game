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
    this.drawNear(run);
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
    const palette = [
      { top: 0x5d654f, glow: 0xf1bf77, far: 0x9e8363, near: 0x715749, ground: 0x775b43 },
      { top: 0x57566b, glow: 0xe6a585, far: 0x8b6a6d, near: 0x654652, ground: 0x6d5049 },
      { top: 0x313e57, glow: 0xc7868b, far: 0x68566d, near: 0x4f3b56, ground: 0x584853 },
    ][run.sector];
    for (let y = 0; y < HORIZON + 23; y += 3) {
      const c = Phaser.Display.Color.Interpolate.ColorWithColor(
        Phaser.Display.Color.ValueToColor(palette.top), Phaser.Display.Color.ValueToColor(palette.glow), HORIZON + 23, y);
      g.fillStyle(Phaser.Display.Color.GetColor(c.r, c.g, c.b)).fillRect(0, y, width, 4);
    }
    g.fillStyle(palette.glow, 0.18).fillCircle(width * 0.74, 88, 66);
    g.fillStyle(0xffd59b, 0.88).fillCircle(width * 0.74, 88, 38);
    this.polygon(palette.far, [0, 169, width * .10, 116, width * .18, 123, width * .30, 169, width * .43, 142,
      width * .52, 169, width * .62, 140, width * .75, 153, width * .86, 104, width * .95, 122, width, 142, width, 204, 0, 204]);
    this.polygon(palette.near, [0, 131, width * .093, 137, width * .12, 166, width * .24, 171, width * .36, 204,
      0, 231]);
    this.polygon(palette.near, [width, 129, width * .90, 132, width * .86, 162, width * .76, 166, width * .61, 204, width, 241]);
    g.fillStyle(palette.ground).fillRect(0, HORIZON + 16, width, HEIGHT);
    for (let index = 0; index < 32; index++) {
      const d = ((index * 7.1 - run.distance) % SIGHT + SIGHT) % SIGHT;
      const side = index % 2 === 0 ? -1 : 1;
      const p = this.project(side * (1.64 + (index % 8) * 0.33), d);
      g.fillStyle(palette.near, .48).fillEllipse(p.x, p.y + 15, p.size * (28 + index % 4 * 18), p.size * 8);
    }
  }

  private road(run: Run) {
    const g = this.art;
    const width = this.width;
    this.polygon(0xc38e59, [width / 2 - 35, HORIZON, width / 2 + 35, HORIZON, width + 88, HEIGHT, -88, HEIGHT]);
    this.polygon(0x303637, [width / 2 - 30, HORIZON, width / 2 + 30, HORIZON, width + 62, HEIGHT, -62, HEIGHT]);
    for (const lane of [-1.47, 1.47]) {
      const a = this.project(lane, SIGHT);
      const b = this.project(lane, -14);
      g.lineStyle(2, 0xd7ae6d, .78).lineBetween(a.x, a.y, b.x, b.y);
    }
    for (const lane of [-.5, .5]) {
      for (let mark = -1; mark < 12; mark++) {
        const depth = mark * 12 - run.distance % 12;
        if (depth < -15 || depth > SIGHT) continue;
        const a = this.project(lane, depth);
        const b = this.project(lane, depth + 5);
        g.lineStyle(Math.max(1, 4 * a.size), 0xeac68c, .57).lineBetween(a.x, a.y, b.x, b.y);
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
        g.fillStyle(0x3a362c).fillRect(p.x - 3 * p.size, p.y - 27 * p.size, 6 * p.size, 29 * p.size);
        g.fillStyle(0xefd393).fillRect(p.x - 3 * p.size, p.y - 26 * p.size, 6 * p.size, 8 * p.size);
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
        g.fillStyle(i < item.hp ? 0xff775d : 0x6a474b).fillRect(x + (-12 + 9 * i) * s, y - 3 * s, 6 * s, 5 * s);
      }
    }
  }

  private runner(x: number, y: number, s: number, run: Run) {
    const g = this.art;
    const stride = Math.sin(run.time * 17) * 7;
    const bounce = Math.abs(stride) * .47;
    const form = run.formIndex;
    const color = run.form.color;
    g.fillStyle(0x111618, .65).fillEllipse(x, y + 2 * s, 64 * s, 17 * s);
    if (form > 0) g.lineStyle(2, color, .77).strokeEllipse(x, y, 66 * s, 17 * s);
    for (const side of [-1, 1]) {
      const step = stride * side;
      const leg = x + side * 11 * s;
      g.fillStyle(0x222b30).fillRoundedRect(leg - 6 * s, y - (28 + step) * s, 12 * s, 26 * s, 4 * s);
      g.fillStyle(0x12191d).fillRoundedRect(leg - 7 * s, y - (8 + step) * s, 15 * s, 10 * s, 3 * s);
    }
    y -= bounce * s;
    if (form > 0) this.polygon(color, [x - 14 * s, y - 55 * s, x + 13 * s, y - 59 * s, x + 21 * s, y - 23 * s, x - 13 * s, y - 18 * s], .48);
    g.fillStyle(0x202a32).fillRoundedRect(x - 28 * s, y - 61 * s, 15 * s, 27 * s, 5 * s)
      .fillRoundedRect(x + 12 * s, y - 62 * s, 16 * s, 24 * s, 5 * s);
    g.fillStyle(color).fillRoundedRect(x - 20 * s, y - 65 * s, 40 * s, 40 * s, 9 * s);
    g.fillStyle(0x202a32).fillRoundedRect(x - 13 * s, y - 61 * s, 26 * s, 30 * s, 6 * s);
    g.fillStyle(0xd9e9dd).fillRoundedRect(x - 8 * s, y - 53 * s, 16 * s, 4 * s, 2 * s);
    g.fillStyle(color).fillRoundedRect(x - 16 * s, y - 92 * s, 32 * s, 30 * s, 9 * s);
    g.fillStyle(0x303739).fillRoundedRect(x - 12 * s, y - 85 * s, 24 * s, 11 * s, 4 * s);
    g.fillStyle(0x9be8e1).fillRect(x - 7 * s, y - 80 * s, 14 * s, 2 * s);
    if (form === 2) {
      g.fillStyle(color).fillRoundedRect(x - 30 * s, y - 66 * s, 13 * s, 13 * s, 4 * s)
        .fillRoundedRect(x + 17 * s, y - 66 * s, 13 * s, 13 * s, 4 * s);
    }
    const blasterLength = 30 + run.profile.blaster * 5;
    g.fillStyle(0x151e22).fillRoundedRect(x + 23 * s, y - 76 * s, 12 * s, blasterLength * s, 4 * s);
    g.fillStyle(0xa6f5e8).fillRect(x + 26 * s, y - 73 * s, 6 * s, 5 * s);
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
