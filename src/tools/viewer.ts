/**
 * Visualiseur de zone pour le Level Designer : caméra libre, étiquettes des secrets, recoins,
 * points d'arrivée, portails et interrupteurs, et résultats du contrôle des niveaux.
 * `npm run dev` puis http://localhost:5173/viewer.html?zone=malle (rechargé à chaque sauvegarde du JSON),
 * ou en ligne : viewer.html à côté du jeu sur GitHub Pages.
 */
import RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { CSS2DObject, CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { applyAtticBackground, createLighting } from '../art/lighting';
import { applyWake } from '../art/materials';
import { BALL } from '../game/control';
import { checkLevels, EXPECTED_SECRETS, type LevelIssue } from '../game/levelCheck';
import { SECRET_RADIUS } from '../game/secrets';
import type { Vec3, Zone } from '../game/zone';
import { ZoneView } from '../scenes/ZoneView';
import { checkZonePhysics } from '../world/levelPhysics';
import { ENDING_AT, ZONES } from '../zones';

const TYPE_FR: Record<string, string> = { hidden: 'caché', momentum: 'élan', bounce: 'rebond', trigger: 'déclencheur', combo: 'combinaison' };
const params = new URLSearchParams(location.search);
const zone: Zone = ZONES.find((z) => z.id === params.get('zone')) ?? ZONES[0]!;
const opts = {
  labels: params.get('labels') !== '0',
  switchesOn: params.get('switches') === '1',
  asleep: params.get('asleep') === '1',
};

const v3 = (p: Vec3): THREE.Vector3 => new THREE.Vector3(p.x, p.y, p.z);
const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

function tag(text: string, kind: string, at: Vec3, dy = 0): CSS2DObject {
  const el = document.createElement('div');
  el.className = `tag ${kind}`;
  el.textContent = text;
  const o = new CSS2DObject(el);
  o.position.set(at.x, at.y + dy, at.z);
  return o;
}

async function start(): Promise<void> {
  await RAPIER.init();
  const container = document.getElementById('view')!;
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  container.append(renderer.domElement);
  const labelRenderer = new CSS2DRenderer();
  Object.assign(labelRenderer.domElement.style, { position: 'absolute', inset: '0', pointerEvents: 'none' });
  container.append(labelRenderer.domElement);

  const scene = new THREE.Scene();
  applyAtticBackground(scene);
  // Pas de brume : on regarde la zone de loin, tout doit rester lisible.
  scene.fog = null;
  const lighting = createLighting();
  scene.add(lighting.group);

  const view = new ZoneView(zone);
  scene.add(view.root);
  view.sync({ isVisible: () => true, isPortalOpen: () => !opts.asleep, isSwitchOn: () => opts.switchesOn });
  applyWake(opts.asleep ? 0 : 1, 'current');
  for (const z of ZONES) if (z.id !== zone.id) applyWake(opts.asleep ? 0 : 1, z.id);

  // Repères de construction (non visibles en jeu).
  const helpers = new THREE.Group();
  const labels = new THREE.Group();
  scene.add(helpers, labels);
  const line = (color: number): THREE.LineBasicMaterial => new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true, opacity: 0.8 });
  const reach = new THREE.SphereGeometry(SECRET_RADIUS + BALL.radius, 12, 8);
  for (const s of zone.secrets) {
    const w = new THREE.LineSegments(new THREE.WireframeGeometry(reach), line(0x36e0c8));
    w.position.copy(v3(s.position));
    helpers.add(w);
    const extra = [TYPE_FR[s.type] ?? s.type, s.nook !== undefined ? `R${s.nook}` : '', s.requires ? `⚑ ${s.requires}` : ''].filter(Boolean);
    labels.add(tag(`${s.id} · ${extra.join(' · ')}`, 'secret', s.position, 0.7));
  }
  for (const n of zone.nooks) {
    const pts = Array.from({ length: 65 }, (_, i) => {
      const a = (i / 64) * Math.PI * 2;
      return new THREE.Vector3(n.center.x + Math.cos(a) * n.radius, n.center.y + 0.05, n.center.z + Math.sin(a) * n.radius);
    });
    helpers.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), line(0x8fbf6a)));
    labels.add(tag(`Recoin ${n.id}`, 'nook', n.center, 0.3));
  }
  for (const [name, p] of Object.entries(zone.spawns)) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.8, 12), new THREE.MeshBasicMaterial({ color: 0xf6c177 }));
    cone.rotation.x = Math.PI;
    cone.position.set(p.x, p.y + 0.4, p.z);
    helpers.add(cone);
    labels.add(tag(`▼ ${name}`, 'spawn', p, 1.1));
  }
  for (const p of zone.portals) {
    const box = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(p.size.x, p.size.y, p.size.z)), line(0x7fb8d6));
    box.position.copy(v3(p.center));
    box.rotation.set(p.rotation.x, p.rotation.y, p.rotation.z);
    helpers.add(box);
    labels.add(tag(`→ ${p.to} (${p.spawn})`, 'portal', p.center, p.size.y / 2 + 0.3));
  }
  for (const s of zone.switches) labels.add(tag(`⚑ ${s.id} (${s.kind})`, 'switch', s.position, 0.6));
  for (const b of zone.blocks) {
    if (b.visible && !b.requires) continue;
    // Collisions invisibles et blocs conditionnels : contour pointillé.
    const e = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(b.size.x, b.size.y, b.size.z)), new THREE.LineDashedMaterial({ color: b.requires ? 0xe9875b : 0xc9b9a0, dashSize: 0.3, gapSize: 0.2 }));
    e.computeLineDistances();
    e.position.copy(v3(b.center));
    e.rotation.set(b.rotation.x, b.rotation.y, b.rotation.z);
    helpers.add(e);
  }
  labels.visible = opts.labels;

  // Caméra libre, cadrée sur la zone (ou restaurée après un rechargement).
  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 500);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  const bounds = new THREE.Box3().setFromObject(view.root);
  for (const p of Object.values(zone.spawns)) bounds.expandByPoint(v3(p));
  const frame = (target: THREE.Vector3, radius: number): void => {
    controls.target.copy(target);
    camera.position.copy(target).add(new THREE.Vector3(0, 1.3, 1).normalize().multiplyScalar(Math.max(radius * 1.6, 6)));
    controls.update();
  };
  const frameAll = (): void => frame(bounds.getCenter(new THREE.Vector3()), bounds.getSize(new THREE.Vector3()).length() / 2);
  const saveKey = `viewer-camera:${zone.id}`;
  try {
    const saved = JSON.parse(sessionStorage.getItem(saveKey) ?? 'null') as { p: number[]; t: number[] } | null;
    if (saved) {
      camera.position.fromArray(saved.p);
      controls.target.fromArray(saved.t);
      controls.update();
    } else frameAll();
  } catch {
    frameAll();
  }
  const saveCamera = (): void => {
    try {
      sessionStorage.setItem(saveKey, JSON.stringify({ p: camera.position.toArray(), t: controls.target.toArray() }));
    } catch {
      /* stockage indisponible : on recadrera au prochain chargement */
    }
  };
  controls.addEventListener('end', saveCamera);

  // Panneau : choix de la zone, options, bilan et problèmes.
  const issues: LevelIssue[] = [
    ...checkLevels(ZONES, ENDING_AT).filter((i) => i.zone === zone.id),
    ...checkZonePhysics(zone),
  ];
  const expected = EXPECTED_SECRETS[zone.id];
  const link = (patch: Record<string, string | null>): string => {
    const q = new URLSearchParams(location.search);
    for (const [k, val] of Object.entries(patch)) if (val === null) q.delete(k); else q.set(k, val);
    return `?${q}`;
  };
  const panel = document.getElementById('panel')!;
  panel.innerHTML = `
    <h1>Visualiseur de zone</h1>
    <select id="zone">${ZONES.map((z) => `<option value="${z.id}"${z.id === zone.id ? ' selected' : ''}>${esc(z.name)} (${z.id})</option>`).join('')}</select>
    <p>${zone.secrets.length} / ${expected ?? '?'} secrets · ouverture à ${zone.unlockAt}${zone.draft ? ' · <span class="warn">provisoire</span>' : ''}<br>
      <a href="./?zone=${zone.id}">Jouer cette zone</a></p>
    <label><input type="checkbox" id="labels"${opts.labels ? ' checked' : ''}> Étiquettes</label>
    <label><input type="checkbox" id="switches"${opts.switchesOn ? ' checked' : ''}> Interrupteurs activés</label>
    <label><input type="checkbox" id="asleep"${opts.asleep ? ' checked' : ''}> Zone endormie</label>
    <h2>Contrôle</h2>
    <ul>${issues.length === 0 ? '<li class="ok">Aucun problème</li>' : issues.map((i) => `<li class="${i.severity === 'error' ? 'err' : 'warn'}">${i.severity === 'error' ? '✖' : '⚠'} ${esc(i.message)}</li>`).join('')}</ul>
    <h2>Secrets</h2>
    <ul>${zone.secrets.map((s, k) => `<li class="click" data-secret="${k}">${s.id} · ${TYPE_FR[s.type] ?? s.type}${s.nook !== undefined ? ` · R${s.nook}` : ''}</li>`).join('') || '<li>Aucun</li>'}</ul>
    <h2>Points d'arrivée</h2>
    <ul>${Object.keys(zone.spawns).map((n) => `<li class="click" data-spawn="${esc(n)}">▼ ${esc(n)}</li>`).join('')}</ul>
    <p id="help">Clic gauche : tourner · clic droit : déplacer · molette : zoom · F : tout cadrer.<br>
      La page se recharge quand on enregistre le JSON (npm run dev).</p>`;
  panel.querySelector<HTMLSelectElement>('#zone')!.onchange = (e) => (location.search = link({ zone: (e.target as HTMLSelectElement).value }));
  panel.querySelector<HTMLInputElement>('#labels')!.onchange = (e) => (labels.visible = (e.target as HTMLInputElement).checked);
  panel.querySelector<HTMLInputElement>('#switches')!.onchange = (e) => (location.search = link({ switches: (e.target as HTMLInputElement).checked ? '1' : null }));
  panel.querySelector<HTMLInputElement>('#asleep')!.onchange = (e) => (location.search = link({ asleep: (e.target as HTMLInputElement).checked ? '1' : null }));
  panel.querySelectorAll<HTMLElement>('[data-secret]').forEach((el) => {
    el.onclick = () => frame(v3(zone.secrets[Number(el.dataset.secret)]!.position), 2.5);
  });
  panel.querySelectorAll<HTMLElement>('[data-spawn]').forEach((el) => {
    el.onclick = () => frame(v3(zone.spawns[el.dataset.spawn!]!), 3);
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'f' || e.key === 'F') frameAll();
  });

  const resize = (): void => {
    const { clientWidth: w, clientHeight: h } = container;
    renderer.setSize(w, h);
    labelRenderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  window.addEventListener('resize', resize);
  resize();

  renderer.setAnimationLoop((ms) => {
    const t = ms / 1000;
    controls.update();
    lighting.update(controls.target, t);
    view.update(t, camera, controls.target, 1 / 60);
    renderer.render(scene, camera);
    labelRenderer.render(scene, camera);
  });
}

void start();
