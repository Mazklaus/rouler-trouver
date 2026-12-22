/**
 * Matières partagées : rendu « toon léger » (3 paliers d'ombre), aplats, contours cacao.
 * Les matières de décor portent une clé de palette pour suivre le réveil de la région.
 */
import * as THREE from 'three';
import { COCOA, HINT, type PaletteKey, wakeColor } from './palette';

/** Rampe d'ombrage à 3 paliers : ombre douce, mi-ton, lumière. */
function makeGradient(): THREE.DataTexture {
  const steps = new Uint8Array([110, 110, 110, 255, 185, 185, 185, 255, 255, 255, 255, 255]);
  const tex = new THREE.DataTexture(steps, 3, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.NearestFilter;
  tex.magFilter = THREE.NearestFilter;
  tex.needsUpdate = true;
  return tex;
}
const gradientMap = makeGradient();

/** Matière toon d'une couleur fixe (personnages, éléments qui ne se désaturent pas). */
export function toon(color: number): THREE.MeshToonMaterial {
  return new THREE.MeshToonMaterial({ color, gradientMap });
}

/**
 * Matière de décor liée à la palette : sa couleur suit le réveil d'une zone.
 * `zone` vaut 'current' pour les props de la région chargée ; les meubles-portes
 * des autres régions utilisent l'id de leur région (ex. 'malle') et restent endormis
 * tant qu'on ne les réveille pas. Une matière par (zone, clé), partagée.
 */
const decorCache = new Map<string, THREE.MeshToonMaterial>();
export function decor(key: PaletteKey, zone = 'current'): THREE.MeshToonMaterial {
  const id = `${zone}:${key}`;
  let m = decorCache.get(id);
  if (!m) {
    m = new THREE.MeshToonMaterial({ color: wakeColor(key, 0), gradientMap });
    m.userData.paletteKey = key;
    m.userData.zone = zone;
    decorCache.set(id, m);
  }
  return m;
}

/** Recolore les matières de décor d'une zone (0 = endormi, 1 = éveillé). */
export function applyWake(wake: number, zone = 'current'): void {
  for (const m of decorCache.values()) {
    if (m.userData.zone === zone) wakeColor(m.userData.paletteKey as PaletteKey, wake, m.color);
  }
}

/**
 * Matière d'indice : non éclairée (MeshBasic), donc jamais assombrie par une ombre
 * et lisible sous tous les angles. À doubler d'une animation (voir models.ts).
 */
export const hintMaterial = new THREE.MeshBasicMaterial({ color: HINT, toneMapped: false });

/**
 * Contour cacao par « coque inversée » : la géométrie est gonflée le long de ses normales
 * et seules ses faces arrière sont dessinées. Marche bien sur les formes rondes.
 */
const outlineMaterial = new THREE.ShaderMaterial({
  uniforms: { color: { value: new THREE.Color(COCOA) }, thickness: { value: 0.03 } },
  vertexShader: /* glsl */ `
    uniform float thickness;
    void main() {
      vec3 p = position + normalize(normal) * thickness;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform vec3 color;
    void main() { gl_FragColor = vec4(color, 1.0); }`,
  side: THREE.BackSide,
});

/** Ajoute un contour cacao à un mesh (épaisseur en mètres). */
export function withOutline(mesh: THREE.Mesh, thickness = 0.03): THREE.Mesh {
  const mat = outlineMaterial.clone();
  mat.uniforms.thickness.value = thickness;
  const hull = new THREE.Mesh(mesh.geometry, mat);
  hull.name = 'outline';
  hull.raycast = () => {};
  mesh.add(hull);
  return mesh;
}

/** Mesh standard du jeu : ombres portées et reçues. */
export function mesh(geometry: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
