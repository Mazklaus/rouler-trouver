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

// Socle de diorama : plateau en feutre sur un bloc de bois.
const base = mesh(new THREE.CylinderGeometry(6, 6.2, 0.6, 40), decor('honey'));
base.position.y = -0.3;
const felt = mesh(new THREE.CylinderGeometry(5.6, 5.6, 0.06, 40), decor('moss'));
felt.position.y = 0.03;
scene.add(base, felt);

const bouli = MODELS.bouli();
bouli.position.set(-1.3, 0.56, 0.6);
bouli.rotation.y = 0.35;
const meche = MODELS.meche();
meche.position.set(1.2, 0.22, -0.6);
meche.rotation.y = -0.9;
const hint = MODELS.indice();
hint.position.set(2.6, 1.0, 1.4);
scene.add(bouli, meche, hint);

// Petits repères de palette (cubes arrondis) pour juger la désaturation.
(['cream', 'honey', 'terracotta', 'moss', 'fir', 'lake'] as const).forEach((k, i) => {
  const a = Math.PI * 0.95 + i * 0.22;
  const b = mesh(new THREE.SphereGeometry(0.35, 12, 8), decor(k));
  b.position.set(Math.cos(a) * 4.4, 0.35, -Math.sin(a) * 4.4 * -1);
  scene.add(b);
});

function resize(): void {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

const target = new THREE.Vector3(0, 0.5, 0);
const timer = new THREE.Timer();
function frame(): void {
  timer.update();
  const t = frozen ?? timer.getElapsed();
  const yaw = frozen === null ? t * 0.15 : 0.5;
  camera.position.set(Math.sin(yaw) * 9, 6.5, Math.cos(yaw) * 9);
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
