import Phaser from 'phaser';
import { FINISH, MAX_ENERGY, price, readProfile, Run, saveProfile, SECTORS, type RunEvent } from './game';
import { RoadScene } from './road-scene';
import './style.css';

function element<T extends HTMLElement = HTMLElement>(id: string) {
  return document.getElementById(id) as T;
}

const nodes = {
  sector: element('sector'), form: element('form'), energy: element('energy'),
  energyBar: element('energy-bar'), coins: element('coins'), meters: element('meters'),
  distanceBar: element('distance-bar'), notice: element('notice'), menu: element('menu'),
  kicker: element('menu-kicker'), title: element('menu-title'), copy: element('menu-copy'),
  record: element('menu-record'), controls: element('controls'), shop: element('shop'),
  shopCoins: element('shop-coins'), joystick: element('joystick'), knob: element('knob'),
  fire: element<HTMLButtonElement>('fire'), primary: element<HTMLButtonElement>('primary'),
  pause: element<HTMLButtonElement>('pause'), sound: element<HTMLButtonElement>('sound'),
  garage: element<HTMLButtonElement>('garage'), closeShop: element<HTMLButtonElement>('close-shop'),
  buyBlaster: element<HTMLButtonElement>('buy-blaster'), buyArmor: element<HTMLButtonElement>('buy-armor'),
  blasterDesc: element('blaster-desc'), armorDesc: element('armor-desc'),
};

const profile = readProfile();
let run = new Run(profile, feedback);
let audio: AudioContext | undefined;
let shopOpen = false;
let resumeAfterShop = false;
let noticeUntil = 0;
let majorNoticeUntil = 0;
let steeringPointer: number | null = null;
let firePointer: number | null = null;
let spaceDown = false;

const scene = new RoadScene(() => run, () => {
  nodes.primary.disabled = false;
  renderMenu();
});

const canvas = element('canvas');
const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: canvas,
  scene,
  backgroundColor: '#80674e',
  render: { antialias: true },
  disableContextMenu: true,
  scale: { mode: Phaser.Scale.RESIZE, width: canvas.clientWidth, height: canvas.clientHeight },
});
game.events.on(Phaser.Core.Events.POST_STEP, renderHud);
renderHud();
renderSound();

function text(node: HTMLElement, value: string) {
  if (node.textContent !== value) node.textContent = value;
}

function renderHud() {
  text(nodes.sector, SECTORS[run.sector]);
  text(nodes.form, run.form.name);
  text(nodes.energy, run.energy + ' / ' + MAX_ENERGY);
  text(nodes.coins, String(profile.coins));
  text(nodes.meters, String(Math.floor(run.distance)));
  nodes.energyBar.style.transform = 'scaleX(' + run.energy / MAX_ENERGY + ')';
  nodes.distanceBar.style.transform = 'scaleX(' + run.distance / FINISH + ')';
  nodes.fire.classList.toggle('active', run.firing);
  if (!nodes.notice.hidden && performance.now() > noticeUntil) nodes.notice.hidden = true;
}

function renderSound() {
  text(nodes.sound, profile.muted ? 'Sound off' : 'Sound on');
  nodes.sound.setAttribute('aria-pressed', String(!profile.muted));
}

function renderMenu() {
  const state = run.state;
  nodes.menu.hidden = state === 'playing' || shopOpen;
  nodes.shop.hidden = !shopOpen;
  nodes.controls.hidden = state !== 'playing' || shopOpen;
  nodes.pause.hidden = nodes.controls.hidden;
  nodes.garage.disabled = shopOpen;
  nodes.record.textContent = profile.best ? 'Best distance · ' + profile.best + ' m' : '';

  if (state === 'ready') {
    nodes.kicker.textContent = '600 M · 3 SECTORS';
    nodes.title.textContent = 'Cross the Divide.';
    nodes.copy.textContent = 'Grab energy to evolve. Dodge barriers and blast your way through the scrapyard.';
    nodes.primary.textContent = 'Start run';
  } else if (state === 'paused') {
    nodes.kicker.textContent = SECTORS[run.sector] + ' · ' + Math.floor(run.distance) + ' m';
    nodes.title.textContent = 'Run paused';
    nodes.copy.textContent = 'Resume the road or spend your coins in the garage.';
    nodes.primary.textContent = 'Resume run';
  } else if (state === 'won' || state === 'lost') {
    nodes.kicker.textContent = Math.floor(run.distance) + ' M · +' + run.coins + ' COINS';
    nodes.title.textContent = state === 'won' ? 'Divide crossed.' : 'Energy depleted.';
    nodes.copy.textContent = 'Your coins are ready to spend in the garage.';
    nodes.primary.textContent = 'Run again';
  }
}

function unlockSound() {
  if (profile.muted) return;
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume().catch(() => {});
  } catch { /* sound is optional */ }
}

function tone(hz: number, end: number, duration: number, volume: number, delay = 0, wave: OscillatorType = 'sine') {
  if (profile.muted || !audio || audio.state !== 'running') return;
  const at = audio.currentTime + delay;
  const oscillator = audio.createOscillator();
  const envelope = audio.createGain();
  oscillator.type = wave;
  oscillator.frequency.setValueAtTime(hz, at);
  oscillator.frequency.exponentialRampToValueAtTime(end, at + duration);
  envelope.gain.setValueAtTime(.001, at);
  envelope.gain.exponentialRampToValueAtTime(volume, at + .012);
  envelope.gain.exponentialRampToValueAtTime(.001, at + duration);
  oscillator.connect(envelope).connect(audio.destination);
  oscillator.start(at);
  oscillator.stop(at + duration + .02);
}

function feedback(event: RunEvent) {
  scene.show(event);
  if (event.message && (performance.now() >= majorNoticeUntil || event.kind !== 'coin' && event.kind !== 'energy')) {
    nodes.notice.hidden = false;
    nodes.notice.classList.toggle('danger', event.kind === 'hit');
    nodes.notice.textContent = event.message;
    const major = event.kind === 'form' || event.kind === 'sector' || event.kind === 'hit';
    noticeUntil = performance.now() + (major ? 1400 : 700);
    if (major) majorNoticeUntil = noticeUntil;
  }
  switch (event.kind) {
    case 'shot': tone(440, 96, .09, .045, 0, 'triangle'); break;
    case 'break': tone(176, 60, .2, .09, 0, 'triangle'); break;
    case 'hit': tone(115, 45, .28, .18, 0, 'triangle'); break;
    case 'energy': tone(460, 900, .21, .12); break;
    case 'coin': tone(950, 1250, .14, .08); break;
    case 'form':
      if (event.message?.startsWith('Form reduced')) tone(554, 220, .36, .1);
      else [523, 659, 784].forEach((hz, i) => tone(hz, hz * 1.05, .28, .10, i * .085));
      break;
    case 'win': [392, 523, 659, 784].forEach((hz, i) => tone(hz, hz, .30, .11, i * .12)); break;
    case 'lose': tone(247, 75, .58, .15); break;
  }
  if (event.kind === 'win' || event.kind === 'lose') {
    resetInput();
    renderMenu();
    nodes.primary.focus({ preventScroll: true });
  }
}

function resetInput() {
  spaceDown = false;
  steeringPointer = firePointer = null;
  run.firing = false;
  nodes.knob.style.removeProperty('--knob');
}

function pause() {
  if (run.state !== 'playing') return;
  resetInput();
  run.state = 'paused';
  renderMenu();
  if (!shopOpen) nodes.primary.focus({ preventScroll: true });
}

nodes.primary.onclick = () => {
  unlockSound();
  resetInput();
  if (run.state !== 'paused') {
    run = new Run(profile, feedback);
    scene.clearEffects();
    majorNoticeUntil = 0;
    nodes.notice.hidden = true;
  }
  run.state = 'playing';
  renderMenu();
};

nodes.pause.onclick = pause;
nodes.sound.onclick = () => {
  profile.muted = !profile.muted;
  saveProfile(profile);
  renderSound();
  unlockSound();
  tone(570, 830, .16, .09);
};

function renderShop() {
  text(nodes.shopCoins, profile.coins + ' coins');
  text(nodes.blasterDesc, 'Tier ' + (profile.blaster + 1) + ' · ' + (profile.blaster + 1) + ' damage per shot');
  text(nodes.armorDesc, 'Tier ' + profile.armor + ' · Absorbs ' + profile.armor * 3 + ' energy damage');
  for (const kind of ['blaster', 'armor'] as const) {
    const button = kind === 'blaster' ? nodes.buyBlaster : nodes.buyArmor;
    const cost = price(profile, kind);
    text(button, cost === undefined ? 'Max tier' : 'Buy · ' + cost);
    button.disabled = cost === undefined || profile.coins < cost;
    button.setAttribute('aria-label', cost === undefined ? kind + ' max tier' : 'Upgrade ' + kind + ' for ' + cost + ' coins');
  }
}

nodes.garage.onclick = () => {
  resumeAfterShop = run.state === 'playing';
  shopOpen = true;
  pause();
  renderShop();
  renderMenu();
  nodes.closeShop.focus({ preventScroll: true });
};
nodes.closeShop.onclick = () => {
  shopOpen = false;
  if (resumeAfterShop) run.state = 'playing';
  resumeAfterShop = false;
  renderMenu();
  nodes.garage.focus({ preventScroll: true });
};
nodes.buyBlaster.onclick = () => { if (run.upgrade('blaster')) renderShop(); };
nodes.buyArmor.onclick = () => { if (run.upgrade('armor')) renderShop(); };

function steerPointer(event: PointerEvent) {
  const box = nodes.joystick.getBoundingClientRect();
  const axis = Math.max(-1, Math.min(1, (event.clientX - box.left - box.width / 2) / (box.width * .35)));
  run.steer(axis < -.3 ? -1 : axis > .3 ? 1 : 0);
  nodes.knob.style.setProperty('--knob', axis * 37 + 'px');
}
nodes.joystick.onpointerdown = event => {
  if (steeringPointer !== null || event.button !== 0) return;
  steeringPointer = event.pointerId;
  nodes.joystick.setPointerCapture(event.pointerId);
  steerPointer(event);
};
nodes.joystick.onpointermove = event => {
  if (event.pointerId === steeringPointer) steerPointer(event);
};
function endSteering(event: PointerEvent) {
  if (event.pointerId !== steeringPointer) return;
  steeringPointer = null;
  nodes.knob.style.removeProperty('--knob');
}
nodes.joystick.onpointerup = nodes.joystick.onpointercancel = nodes.joystick.onlostpointercapture = endSteering;
nodes.joystick.onclick = event => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-steer]');
  if (button && event.detail === 0) run.steer(run.lane + Number(button.dataset.steer));
};

nodes.fire.onpointerdown = event => {
  if (firePointer !== null || event.button !== 0 || run.state !== 'playing') return;
  unlockSound();
  firePointer = event.pointerId;
  nodes.fire.setPointerCapture(event.pointerId);
  run.firing = true;
};
function endFire(event: PointerEvent) {
  if (event.pointerId !== firePointer) return;
  firePointer = null;
  run.firing = spaceDown;
}
nodes.fire.onpointerup = nodes.fire.onpointercancel = nodes.fire.onlostpointercapture = endFire;

window.addEventListener('keydown', event => {
  if (event.code === 'Escape' && !event.repeat) {
    if (shopOpen) nodes.closeShop.click();
    else if (run.state === 'playing') pause();
    else if (run.state === 'paused') nodes.primary.click();
    return;
  }
  if (run.state !== 'playing') return;
  if (event.code === 'ArrowLeft' || event.code === 'KeyA') {
    event.preventDefault();
    run.steer(run.lane - 1);
  } else if (event.code === 'ArrowRight' || event.code === 'KeyD') {
    event.preventDefault();
    run.steer(run.lane + 1);
  } else if (event.code === 'Space') {
    event.preventDefault();
    spaceDown = true;
    run.firing = true;
  }
});
window.addEventListener('keyup', event => {
  if (event.code !== 'Space') return;
  spaceDown = false;
  run.firing = firePointer !== null;
});
window.addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });
