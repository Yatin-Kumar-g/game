export const FINISH = 600;
export const SIGHT = 125;
export const MAX_ENERGY = 80;
export const SECTORS = ['Pearl Bay', 'Star Reef', 'The Rift'];
export const FORMS = [
  { name: 'Runner', energy: 0, agility: 5.5, armor: 0, color: 0x40d7ca },
  { name: 'Scout', energy: 25, agility: 7.2, armor: 0, color: 0xf2b44f },
  { name: 'Vanguard', energy: 52, agility: 7.2, armor: 3, color: 0xb994ff },
] as const;

export const BLASTERS = ['Pulse', 'Surge', 'Nova', 'Eclipse'];
export const MAX_SQUAD = 9;
export type Kind = 'recruit' | 'double' | 'boss' | 'gun' | 'coin' | 'food' | 'cell' | 'crate' | 'drone' | 'barrier';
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
export type RunEvent = { kind: EventKind; lane: number; at: number; message?: string; beamEnd?: number; quiet?: boolean; targetLane?: number };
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
  function add(at: number, lane: number, kind: Kind, hp = 0) {
    road.push({ at, lane, kind, hp, maxHp: hp, passed: false });
  }

  add(13, 0, 'food');
  add(24, 0, 'recruit');
  add(35, 0, 'gun', 3);
  add(45, 0, 'coin');
  const routes = [0, -1, 1, 0, 1, -1, 0, -1, 1];
  let wave = 0;
  for (let at = 57; at <= 507; at += [27, 23, 19][sectorAt(at)]) {
    const sector = sectorAt(at);
    const safe = routes[wave % routes.length];
    const enemies = [-1, 0, 1].filter(lane => lane !== safe);
    for (let row = 0; row < 2 + sector; row++) {
      const lane = enemies[(row + wave) % enemies.length];
      add(at + row * 4, lane + (row % 2 ? .13 : -.13) * -lane, 'drone', 2 + sector * 2);
      if (sector > 0) add(at + row * 4 + 1, enemies[(row + wave + 1) % enemies.length], 'drone', 2 + sector * 2);
    }
    if (wave % 5 === 1) add(at - 3, safe, 'double');
    else if (wave % 5 === 3) add(at - 3, safe, 'gun', 3 + sector * 2);
    else if (wave % 5 === 0) add(at - 3, safe, 'recruit');
    else add(at - 3, safe, wave % 2 ? 'cell' : 'food');
    if (wave % 3 === 0) add(at + 3, safe, 'coin');
    wave++;
  }
  add(521, 0, 'cell');
  add(577, 0, 'boss', 220);
  return road.sort((left, right) => left.at - right.at);
}

export function formation(position: number, count: number) {
  const members: { lane: number; row: number }[] = [];
  for (let index = 0; index < count; index++) {
    const row = Math.floor(index / 3);
    const columns = Math.min(3, count - row * 3);
    const column = index % 3;
    const gap = .30;
    const half = (columns - 1) * gap / 2;
    const center = Math.max(-1.18 + half, Math.min(1.18 - half, position));
    members.push({ lane: center + column * gap - half, row });
  }
  return members;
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
  direction = 0;
  weapon = 0;
  squad = 1;
  kills = 0;
  bossLane = 0;
  bossTimer = 0;
  get boss() { return this.road.find(item => item.kind === 'boss')!; }
  get fightingBoss() { return !this.boss.passed && this.distance >= 530; }
  get damage() { return 1 + this.profile.blaster + this.weapon; }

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
    if (!this.fightingBoss) {
      this.distance = Math.min(this.boss.passed ? FINISH : 530, this.distance + this.speed * dt);
    }
    if (this.direction) this.steer(this.position + this.direction * 3 * dt);
    const gap = this.lane - this.position;
    this.position += Math.sign(gap) * Math.min(Math.abs(gap), this.form.agility * dt);
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.damageCooldown = Math.max(0, this.damageCooldown - dt);

    if (this.cooldown === 0) this.fire();
    if (this.fightingBoss) this.attackBoss(dt);
    for (const item of this.road) {
      if (item.at > this.distance) break;
      if (item.passed) continue;
      item.passed = true;
      const contactLane = itemLane(item, this.time);
      const contact = item.kind === 'drone'
        ? formation(this.position, this.squad).some(member => Math.abs(contactLane - member.lane) < .25)
        : Math.abs(contactLane - this.position) < .43;
      if (contact) this.collectOrHit(item);
    }

    if (this.formIndex !== previousForm) {
      this.emit('form', this.formIndex > previousForm ? 'Evolved · ' + this.form.name : 'Form reduced · ' + this.form.name);
    }
    if (this.sector !== previousSector) this.emit('sector', SECTORS[this.sector] + ' · Speed increased');
    if (this.energy <= 0 || this.distance >= FINISH) {
      this.state = this.energy <= 0 ? 'lost' : 'won';
      this.profile.best = Math.max(this.profile.best, Math.floor(this.distance));
      saveProfile(this.profile);
      this.emit(this.state === 'won' ? 'win' : 'lose');
    }
  }

  private attackBoss(dt: number) {
    if (this.bossTimer <= 0) {
      this.bossLane = this.position;
      this.bossTimer = 1.65;
      this.emit('sector', 'Leviathan attack incoming · dodge!');
    }
    this.bossTimer -= dt;
    if (this.bossTimer <= 0 && Math.abs(this.position - this.bossLane) < .42) {
      this.takeDamage(18);
    }
  }

  private fire() {
    const tier = this.profile.blaster;
    this.cooldown = [0.29, 0.24, 0.18][tier] / (1 + this.weapon * 0.25);
    const range = 83 + tier * 5 + this.weapon * 3;
    formation(this.position, this.squad).forEach((member, index) => {
      const target = this.road.find(item =>
        !item.passed && item.at >= this.distance && item.at <= this.distance + range &&
        (item.hp > 0 || item.kind === 'barrier') &&
        (item.kind === 'boss' ? this.fightingBoss : Math.abs(member.lane - item.lane) < .36)
      );
      this.onEvent({ kind: 'shot', lane: member.lane, at: this.distance - member.row * 4,
        beamEnd: target?.at ?? this.distance + range, quiet: index > 0, targetLane: target?.lane });
      if (!target || target.kind === 'barrier') return;
      target.hp -= target.kind === 'gun' ? 1 : this.damage;
      if (target.hp > 0) return;
      target.hp = 0;
      target.passed = true;
      if (target.kind === 'gun') {
        this.weapon++;
        this.emit('form', BLASTERS[this.weapon] + ' unlocked · ' + this.damage + ' damage');
        if (this.weapon === BLASTERS.length - 1) {
          for (const item of this.road) {
            if (item.kind === 'gun' && !item.passed) { item.kind = 'cell'; item.hp = 0; }
          }
        }
      } else {
        this.kills++;
        if (target.kind === 'boss' || this.kills % 4 === 0) {
          const reward = target.kind === 'boss' ? 10 : 1;
          this.coins += reward;
          this.profile.coins += reward;
          saveProfile(this.profile);
          this.emit('coin', '+' + reward + ' coins');
        }
        this.onEvent({ kind: 'break', lane: target.lane, at: target.at });
        if (target.kind === 'boss') this.emit('form', 'Leviathan defeated!');
      }
    });
  }

  private takeDamage(base: number) {
    if (this.damageCooldown > 0) return;
    this.damageCooldown = .48;
    const damage = Math.min(this.energy, Math.max(2, base - this.profile.armor * 3 - this.form.armor));
    this.energy -= damage;
    if (this.squad > 1) this.squad--;
    this.emit('hit', '−' + damage + ' energy');
  }

  private collectOrHit(item: RoadItem) {
    if (item.kind === 'gun') return;
    if (item.kind === 'recruit' || item.kind === 'double') {
      const previous = this.squad;
      this.squad = Math.min(MAX_SQUAD, item.kind === 'double' ? this.squad * 2 : this.squad + 2);
      this.emit('form', this.squad === previous ? 'Squad full' : '+' + (this.squad - previous) + ' divers recruited');
      return;
    }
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
    this.takeDamage(item.kind === 'barrier' ? 14 : item.kind === 'drone' ? 12 : 8);
  }

  private emit(kind: EventKind, message?: string) {
    this.onEvent({ kind, lane: this.position, at: this.distance, message });
  }
}
