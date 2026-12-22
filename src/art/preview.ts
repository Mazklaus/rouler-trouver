/**
 * Page d'aperçu des modèles (`npm run dev` puis /art-preview.html). Hors build du jeu.
 * Paramètres d'URL : ?wake=0..1&near=0|1&t=secondes (image figée, pour les captures).
 */
import * as THREE from 'three';
import { updateMeche } from './characters';
import { updateHint } from './hint';
import { applyAtticBackground, createLighting } from './lighting';
import { applyWake, decor, mesh } from './materials';
import { MODELS } from './models';

const params = new URLSearchParams(location.search);
const wakeInput = document.querySelector<HTMLInputElement>('#wake')!;
const nearInput = document.querySelector<HTMLInputElement>('#near')!;
if (params.has('wake')) wakeInput.value = params.get('wake')!;
if (params.has('near')) nearInput.checked = params.get('near') === '1';
const frozen = params.has('t') ? Number(params.get('t')) : null;

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
applyAtticBackground(scene);
const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
const lighting = createLighting();
scene.add(lighting.group);

const scene_ = params.get('scene') ?? 'persos';
const place = (key: string, x: number, y: number, z: number, ry = 0, rz = 0) => {
  const o = MODELS[key]();
  o.position.set(x, y, z);
  o.rotation.set(0, ry, rz);
  scene.add(o);
  return o;
};
let bouli: THREE.Object3D;
let meche: THREE.Object3D;
let hint: THREE.Object3D;
const target = new THREE.Vector3(0, 0.5, 0);
let camDist = 9;
let camHeight = 6.5;
if (scene_ === 'plancher-details') {
  // Gros plan des cachettes retouchées pour la règle des 15 % (pile de livres vue du nord).
  const floor = mesh(new THREE.BoxGeometry(16, 0.2, 10), decor('cream'));
  floor.position.y = -0.1;
  scene.add(floor);
  place('livres', -5, 0, 0, Math.PI);
  place('tabouret', -1.5, 0, 0, Math.PI);
  place('ficelle', 1.2, 0, 0);
  place('carton-ferme', 5, 0, -1);
  bouli = place('bouli', -5, 0.5, -1.2);
  meche = place('meche', -3, 0.22, 2.5, 2.4);
  hint = place('indice', 30, 0, 30);
  hint.visible = false;
  target.set(0, 0.8, 0);
  camDist = 9;
  camHeight = 5;
} else if (scene_ === 'fin') {
  // Fin douce : la trappe du Plancher entrouverte (?open=0..1), Mèche qui l'éclaire, Bouli au bord de la lumière.
  const floor = mesh(new THREE.BoxGeometry(14, 0.2, 14), decor('cream'));
  floor.position.y = -0.1;
  scene.add(floor);
  const trap = place('trappe-fin', 0, 0, 0);
  (trap.userData.setOpen as (k: number) => void)(params.has('open') ? Number(params.get('open')) : 1);
  if (params.has('glow')) (trap.userData.setGlow as (g: number) => void)(Number(params.get('glow')));
  bouli = place('bouli', 0.4, 0.5, 2.6, 0.4);
  meche = place('meche', -2.4, 0.22, 2.2, Number(params.get('mr') ?? 2.4));
  hint = place('indice', 30, 0, 30);
  hint.visible = false;
  target.set(0, 0.5, 0.8);
  camDist = 7;
  camHeight = 4.5;
} else if (scene_ === 'etabli') {
  place('etabli-interieur', 0, 0, -4);
  const row1: Array<[string, number]> = [['etau', -11], ['tablier', -6], ['boite-vis', -1.5], ['boite-vis-ouverte', 3.5], ['pot-colle', 8], ['reveil', 12]];
  for (const [k, x] of row1) place(k, x, 0, 12);
  const row2: Array<[string, number]> = [['marteau', -13], ['marteau-pont', -7], ['planche', 0], ['planche-inclinee', 8]];
  for (const [k, x] of row2) place(k, x, 0, 4);
  const row3: Array<[string, number]> = [['fusee', -12], ['rampe', -6], ['rampe-dressee', 2], ['parapluie', 9]];
  for (const [k, x] of row3) place(k, x, 0, -5);
  place('roue-carree', -11, 0, -15);
  place('boite-outils', -5, 0, -15);
  place('cadre-photo', 1, 0, -15);
  place('maquette-grenier', 6, 0, -15);
  place('porte-retour', 11, 0, -15);
  bouli = place('bouli', -3, 0.5, 8, 0.4);
  meche = place('meche', -1, 0.22, 8.5, -2.2);
  hint = place('indice', 3, 1.2, 8);
  hint.visible = nearInput.checked;
  target.set(0, 0, -2);
  camDist = 32;
  camHeight = 26;
} else if (scene_ === 'bureau') {
  // Vitrine : enveloppe, deux tiroirs, objets en rangées (version fermée à gauche, ouverte à droite).
  place('bureau-interieur', 0, 0, -4);
  place('tiroir', -9, 0, -16);
  place('tiroir', 9, 0, -16);
  const row1: Array<[string, number]> = [['cartable', -12], ['trousse', -7], ['trousse-ouverte', -1], ['pot-crayons', 4], ['cahier', 10]];
  for (const [k, x] of row1) place(k, x, 0, 12);
  const row2: Array<[string, number]> = [['regle-debout', -13], ['regle', -9], ['boite-bons-points', -5], ['boite-bons-points-ouverte', -1.5], ['carnet', 3], ['encrier', 11]];
  for (const [k, x] of row2) place(k, x, 0, 4);
  const row3: Array<[string, number]> = [['page-debout', -12], ['page-tournee', -5], ['compas', 0], ['compas-escalier', 5], ['lampe-bureau', 12]];
  for (const [k, x] of row3) place(k, x, 0, -4);
  place('classeur', -12, 0, -16);
  place('classeur-ouvert', -6, 0, -16);
  place('boite-aux-lettres', 6, 0, -16);
  place('boite-aux-lettres-ouverte', 10, 0, -16);
  place('agenda', -2, 0, -16);
  place('agenda-ouvert', 1.5, 0, -16);
  place('gomme', 7, 0, 8);
  place('bonnet-ane', -3, 0, 8);
  place('crayon', -11, 0, 8);
  place('tambour', 1, 0, 8);
  bouli = place('bouli', -6, 0.5, 8, 0.4);
  meche = place('meche', -8, 0.22, 8.5, -2.2);
  hint = place('indice', 3, 1.2, 4);
  hint.visible = nearInput.checked;
  target.set(0, 0, -2);
  camDist = 32;
  camHeight = 26;
} else if (scene_ === 'jouets') {
  // Vitrine : enveloppe réduite à l'échelle, objets alignés en rangées.
  place('jouets-interieur', 0, 0, -6);
  const row1: Array<[string, number]> = [['tambour', -11], ['pot-billes', -7], ['cabane-club', -1.5], ['boite-jeu', 5], ['lit-poupee', 11]];
  for (const [k, x] of row1) place(k, x, 0, 10);
  const row2: Array<[string, number]> = [['cabane-coussins', -10], ['circuit', -3], ['camion-benne', 4], ['porte-retour', 10]];
  for (const [k, x] of row2) place(k, x, 0, 2);
  place('cube', -12, 0, -8);
  place('cube-bleu', -12, 2, -8, 0.3);
  place('cube-vert', -12, 4, -8, -0.2);
  place('cube-miel', -12, 6, -8, 0.5);
  place('marelle', -6, 0, -4);
  place('etagere', 2, 0, -12);
  place('carton-demenagement', 9, 0, -10);
  place('carton-demenagement', 9, 2.5, -10, 0.4);
  place('carton-demenagement', 9, 5, -10, -0.2);
  place('armoire', 13, 0, -14);
  place('rampe-demenagement', 6, 1.2, -4, 0, 0.35);
  bouli = place('bouli', -9, 0.5, 6, 0.4);
  meche = place('meche', -7.4, 0.22, 6.5, -2.2);
  hint = place('indice', -11, 1.2, 10);
  hint.visible = nearInput.checked;
  target.set(0, 0, -2);
  camDist = 34;
  camHeight = 26;
} else if (scene_ === 'malle') {
  // Disposition indicative d'après le plan du Level Designer (x -10..10, z -38..10).
  place('malle-interieur', 0, 0, -14);
  // Train (z 10 à -6)
  place('guichet', -6, 0, 6);
  place('quai', 6.5, 0, 2);
  place('voie', 1.5, 1.5, 0, Math.PI / 2, 0);
  place('viaduc', -1, 0, -4.5, Math.PI / 2);
  place('wagon', -5, 0, -1, Math.PI / 2);
  place('filet', 8, 4.5, -3);
  // Mer (z -6 à -22)
  place('dune', -5, 0, -10, Math.PI / 2);
  place('ponton', 2, 0, -14, Math.PI / 2);
  place('mer', 0, 0, -19);
  place('rocher', 2, 0, -21);
  place('chateau', -6, 0, -16);
  place('phare', 7.5, 0, -12);
  place('tremplin', 5, 0, -9, -Math.PI / 2);
  // Montagne (z -22 à -38)
  // Montagne : piles empilées en gradins jusqu'à 7,5 m, au-dessus des parois (4 m).
  place('pile-livres', 5, 0, -31);
  place('pile-livres', 5, 0, -35);
  place('pile-livres', 1, 0, -35);
  place('pile-livres', 5, 3, -35).scale.set(0.9, 1, 0.9);
  place('pile-livres', 1, 3, -35.5).scale.set(0.9, 0.5, 0.9);
  place('pile-livres', 5, 6, -35.5).scale.set(0.7, 0.5, 0.7);
  place('rampe-livre', -1, 1.4, -30, 0, 0.5);
  place('rampe-livre', 1, 4.2, -32, Math.PI / 2, 0.5);
  place('surplomb', -6, 0, -26);
  place('chalet', -5, 0, -34);
  for (const z of [0, -16, -30]) place('meche', -8.5, 0.22, z + 3, 2.4);
  bouli = place('bouli', 0, 0.5, 8, 0.4);
  meche = place('meche', 1.6, 0.22, 8.5, -2.2);
  hint = place('indice', -5, 0.5, -1);
  hint.visible = nearInput.checked; // l'indice d'exemple n'apparaît qu'avec « secret proche »
  target.set(0, 0, -14);
  camDist = 46;
  camHeight = 38;
  if (params.get('zoom') === 'mer') {
    target.set(0, 0, -15);
    camDist = 20;
    camHeight = 15;
  }
} else if (scene_ === 'plancher') {
  // Disposition indicative (le plan du Level Designer fait foi pour les positions).
  place('plancher', 0, 0, 0);
  place('tapis', -10, 0, 4);
  place('ficelle', -6, 0, 7);
  place('livres', -14, 0, -2, 0.2);
  place('tabouret', -6, 0, -1);
  place('carton', 8, 0, -9.6, Math.PI);
  place('panier', 12, 0, 2);
  place('caisse', 5, 0, 3, 0.3);
  place('regle', 2.4, 0.78, 3, 0.3, -0.4);
  place('trappe', 0, 0, 10);
  place('porte-malle', -12, 0, -14 - 1.8);
  place('porte-jouets', -3, 0, -14 - 2);
  place('porte-bureau', 18 + 2, 0, -6, -Math.PI / 2);
  place('porte-etabli', 18 + 1.8, 0, 6, -Math.PI / 2);
  bouli = place('bouli', -10, 0.5, 4, 0.4);
  meche = place('meche', -8.4, 0.22, 5.2, -2.2);
  place('meche', 10.5, 0.22, 0, 1.2);
  hint = place('indice', 12, 1.0, 2);
  target.set(-1, 0, -1);
  camDist = 34;
  camHeight = 26;
} else {
  // Socle de diorama : plateau en feutre sur un bloc de bois.
  const base = mesh(new THREE.CylinderGeometry(6, 6.2, 0.6, 40), decor('honey'));
  base.position.y = -0.3;
  const felt = mesh(new THREE.CylinderGeometry(5.6, 5.6, 0.06, 40), decor('moss'));
  felt.position.y = 0.03;
  scene.add(base, felt);
  bouli = place('bouli', -1.3, 0.56, 0.6, 0.35);
  meche = place('meche', 1.2, 0.22, -0.6, -0.9);
  hint = place('indice', 2.6, 1.0, 1.4);
  // Interrupteurs : au repos à gauche, activés à droite.
  const on = params.get('on') === '1';
  for (const [i, k] of ['plate', 'button', 'lever'].entries()) {
    const o = place(k, -1.5 + i * 1.5, 0.45, 3.2);
    (o.userData.setOn as (v: boolean) => void)(on);
  }
  // Petits repères de palette pour juger la désaturation.
  (['cream', 'honey', 'terracotta', 'moss', 'fir', 'lake'] as const).forEach((k, i) => {
    const a = Math.PI * 0.95 + i * 0.22;
    const b = mesh(new THREE.SphereGeometry(0.35, 12, 8), decor(k));
    b.position.set(Math.cos(a) * 4.4, 0.35, Math.sin(a) * 4.4);
    scene.add(b);
  });
}
void bouli;
if (scene_ !== 'persos') {
  Object.assign(lighting.sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, far: 80 });
  lighting.sun.shadow.mapSize.set(2048, 2048);
  lighting.sun.shadow.camera.updateProjectionMatrix();
}

function resize(): void {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

const timer = new THREE.Timer();
function frame(): void {
  timer.update();
  const t = frozen ?? timer.getElapsed();
  const yaw = frozen === null ? t * 0.15 : 0.5;
  camera.position.set(target.x + Math.sin(yaw) * camDist, camHeight, target.z + Math.cos(yaw) * camDist);
  camera.lookAt(target);
  applyWake(Number(wakeInput.value));
  updateMeche(meche, t, nearInput.checked);
  updateHint(hint, t, camera);
  lighting.update(target, t);

  renderer.render(scene, camera);
  if (frozen === null) requestAnimationFrame(frame);
  else (window as unknown as { __ready: boolean }).__ready = true;
}
frame();
