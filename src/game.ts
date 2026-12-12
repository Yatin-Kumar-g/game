export const FINISH = 600;
export const SIGHT = 125;
export const MAX_ENERGY = 80;
export const SECTORS = ['Outskirts', 'Scrapyard', 'The Divide'];
export const FORMS = [
  { name: 'Runner', energy: 0, agility: 5.5, armor: 0, color: 0x40d7ca },
  { name: 'Scout', energy: 25, agility: 7.2, armor: 0, color: 0xf2b44f },
  { name: 'Vanguard', energy: 52, agility: 7.2, armor: 3, color: 0xb994ff },
] as const;

export type Kind = 'coin' | 'food' | 'cell' | 'crate' | 'drone' | 'barrier';
export type RoadItem = {
  at: number;
  lane: number;
  kind: Kind;
  hp: number;
  maxHp: number;
  passed: boolean;
};
export type Profile = { coins: number; blaster: number; armor: number; best: number; muted: boolean };
type Upgrade = 'blaster' | 'armor';
type EventKind = 'coin' | 'energy' | 'hit' | 'shot' | 'break' | 'form' | 'sector' | 'win' | 'lose';
export type RunEvent = { kind: EventKind; lane: number; at: number; message?: string; beamEnd?: number };
const costs: Record<Upgrade, number[]> = { blaster: [8, 16], armor: [7, 14] };
const saveKey = 'dustline-profile-v1';

export function readProfile(): Profile {
  let saved: Partial<Profile> = {};
  try { saved = JSON.parse(localStorage.getItem(saveKey) ?? '{}') ?? {}; } catch { /* use a fresh profile */ }
  const number = (value: unknown, max: number) =>
    typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(0, Math.floor(value))) : 0;
  return {
    coins: number(saved.coins, Number.MAX_SAFE_INTEGER - 100),
    blaster: number(saved.blaster, 2), armor: number(saved.armor, 2),
    best: number(saved.best, FINISH), muted: saved.muted === true,
  };
}

export function saveProfile(profile: Profile) {
  try { localStorage.setItem(saveKey, JSON.stringify(profile)); } catch { /* keep playing in memory */ }
}

export function price(profile: Profile, upgrade: Upgrade) {
  return costs[upgrade][profile[upgrade]];
}

function sectorAt(distance: number) {
  return distance >= 360 ? 2 : distance >= 180 ? 1 : 0;
}

function makeRoad() {
  const road: RoadItem[] = [];
  function add(at: number, lane: number, kind: Kind) {
    const hp = kind === 'crate' ? 1 : kind === 'drone' ? 3 : 0;
    road.push({ at, lane, kind, hp, maxHp: hp, passed: false });
  }

  add(15, 0, 'food');
  add(25, 0, 'coin');
  add(32, 0, 'food');
  const safeLanes = [0, -1, 0, 1, 0, 1, -1, 0, -1, 1, 0, 1, 0, -1, 1, 0, 1, -1];
  safeLanes.forEach((safe, index) => {
    const distance = 54 + index * 30;
    const [first, second] = [-1, 0, 1].filter(lane => lane !== safe);
    const sector = sectorAt(distance);
    add(distance - 12, safe, 'coin');
    add(distance - 7, safe, index % 3 === 2 ? 'cell' : 'food');
    add(distance, index % 2 ? first : second, sector === 0 || index % 3 === 0 ? 'crate' : 'drone');
    if (index > 0) add(distance, index % 2 ? second : first, index % 3 === 0 ? 'crate' : 'barrier');
    if (index % 2 === 0) add(distance + 8, safe, 'coin');
  });
  return road.sort((left, right) => left.at - right.at);
}

export function itemLane(item: RoadItem, time: number) {
  return item.lane + (item.kind === 'cell' ? Math.sin(time * 3.4 + item.at) * 0.32 : 0);
}

export class Run {
  road = makeRoad();
  state: 'ready' | 'playing' | 'paused' | 'won' | 'lost' = 'ready';
  distance = 0;
  time = 0;
  position = 0;
  lane = 0;
  energy = 18;
  coins = 0;
  firing = false;
  private cooldown = 0;
  private damageCooldown = 0;

  constructor(public profile: Profile, private onEvent: (event: RunEvent) => void) {}

  get sector() { return sectorAt(this.distance); }
  get formIndex() { return this.energy >= FORMS[2].energy ? 2 : this.energy >= FORMS[1].energy ? 1 : 0; }
  get form() { return FORMS[this.formIndex]; }
  get speed() { return [16, 20, 25][this.sector]; }

  steer(lane: number) {
    if (this.state === 'playing') this.lane = Math.max(-1, Math.min(1, lane));
  }

  upgrade(kind: Upgrade) {
    const cost = price(this.profile, kind);
    if (cost === undefined || this.profile.coins < cost) return false;
    this.profile.coins -= cost;
    this.profile[kind]++;
    saveProfile(this.profile);
    return true;
  }

  tick(dt: number) {
    if (this.state !== 'playing') return;
    const previousSector = this.sector;
    const previousForm = this.formIndex;
    this.time += dt;
    this.distance = Math.min(FINISH, this.distance + this.speed * dt);
    const gap = this.lane - this.position;
    this.position += Math.sign(gap) * Math.min(Math.abs(gap), this.form.agility * dt);
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.damageCooldown = Math.max(0, this.damageCooldown - dt);

    if (this.firing && this.cooldown === 0) this.fire();
    for (const item of this.road) {
      if (item.at > this.distance) break;
      if (item.passed) continue;
      item.passed = true;
      if (Math.abs(itemLane(item, this.time) - this.position) < 0.43) this.collectOrHit(item);
    }

    if (this.formIndex !== previousForm) {
      this.emit('form', this.formIndex > previousForm ? 'Evolved · ' + this.form.name : 'Form reduced · ' + this.form.name);
    }
    if (this.sector !== previousSector) this.emit('sector', SECTORS[this.sector] + ' · Speed increased');
    if (this.energy <= 0 || this.distance >= FINISH) {
      this.state = this.energy <= 0 ? 'lost' : 'won';
      this.firing = false;
      this.profile.best = Math.max(this.profile.best, Math.floor(this.distance));
      saveProfile(this.profile);
      this.emit(this.state === 'won' ? 'win' : 'lose');
    }
  }

  private fire() {
    const tier = this.profile.blaster;
    this.cooldown = [0.29, 0.24, 0.18][tier];
    const range = [55, 68, 82][tier];
    const target = this.road.find(item =>
      !item.passed && item.at >= this.distance && item.at <= this.distance + range &&
      (item.hp > 0 || item.kind === 'barrier') && Math.abs(this.position - item.lane) < 0.35
    );
    this.onEvent({ kind: 'shot', lane: this.position, at: this.distance, beamEnd: target?.at ?? this.distance + range });
    if (!target || target.kind === 'barrier') return;
    target.hp -= tier + 1;
    if (target.hp <= 0) {
      target.passed = true;
      this.onEvent({ kind: 'break', lane: target.lane, at: target.at });
    }
  }

  private collectOrHit(item: RoadItem) {
    if (item.kind === 'coin') {
      this.coins++;
      this.profile.coins++;
      saveProfile(this.profile);
      this.emit('coin', '+1 coin');
      return;
    }
    if (item.kind === 'food' || item.kind === 'cell') {
      const gain = Math.min(MAX_ENERGY - this.energy, item.kind === 'food' ? 6 : 10);
      this.energy += gain;
      this.emit('energy', gain ? '+' + gain + ' energy' : 'Energy full');
      return;
    }
    if (this.damageCooldown > 0) return;
    this.damageCooldown = 0.48;
    const base = item.kind === 'barrier' ? 14 : item.kind === 'drone' ? 12 : 8;
    const damage = Math.min(this.energy, Math.max(2, base - this.profile.armor * 3 - this.form.armor));
    this.energy -= damage;
    this.emit('hit', '−' + damage + ' energy');
  }

  private emit(kind: EventKind, message?: string) {
    this.onEvent({ kind, lane: this.position, at: this.distance, message });
  }
}
