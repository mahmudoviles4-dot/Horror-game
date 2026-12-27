import * as THREE from 'three';

export type PbrSurfaceName =
  | 'forest'
  | 'cobble'
  | 'concrete'
  | 'labwall'
  | 'pooltile'
  | 'rust'
  | 'stone'
  | 'wood'
  | 'bark';

interface CachedMaps {
  diff: THREE.Texture;
  nor: THREE.Texture;
  rough: THREE.Texture;
}

const texLoader = new THREE.TextureLoader();
const baseCache = new Map<PbrSurfaceName, CachedMaps>();

function configureTex(tex: THREE.Texture, isColor: boolean, maxAniso: number) {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = Math.min(8, maxAniso);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  return tex;
}

let globalAniso = 4;
export function setPbrAnisotropy(aniso: number) {
  globalAniso = Math.max(1, Math.min(8, aniso));
}

function getBaseSet(name: PbrSurfaceName): CachedMaps {
  const existing = baseCache.get(name);
  if (existing) return existing;

  const base = `/textures/${name}`;
  const diff = configureTex(texLoader.load(`${base}_diff.jpg`), true, globalAniso);
  const nor = configureTex(texLoader.load(`${base}_nor.jpg`), false, globalAniso);
  const rough = configureTex(texLoader.load(`${base}_rough.jpg`), false, globalAniso);

  const set: CachedMaps = { diff, nor, rough };
  baseCache.set(name, set);
  return set;
}

/** Returns a dedicated tiled copy of a real Poly Haven CC0 photoscanned PBR set (Diffuse + Normal + Roughness). */
export function getRealPbrTextures(
  name: PbrSurfaceName,
  repeatX = 4,
  repeatY = 4,
): CachedMaps {
  const base = getBaseSet(name);
  if (repeatX === 1 && repeatY === 1) return base;

  const cloneRepeat = (t: THREE.Texture, isColor: boolean) => {
    const c = t.clone();
    c.repeat.set(repeatX, repeatY);
    c.wrapS = THREE.RepeatWrapping;
    c.wrapT = THREE.RepeatWrapping;
    c.anisotropy = Math.min(8, globalAniso);
    if (isColor) c.colorSpace = THREE.SRGBColorSpace;
    c.needsUpdate = true;
    return c;
  };
  return {
    diff: cloneRepeat(base.diff, true),
    nor: cloneRepeat(base.nor, false),
    rough: cloneRepeat(base.rough, false),
  };
}

/** Match a GLB material name to a real Poly Haven scanned Normal/Roughness surface. */
function inferSurfaceFromName(matName: string): PbrSurfaceName {
  const n = matName.toLowerCase();
  if (/bark|trunk|stump|branch/.test(n)) return 'bark';
  if (/wood|plank|log|timber|roof|shingle|brown|floor/.test(n)) return 'wood';
  if (/metal|iron|steel|rust|grey|gray|dark|black|accent|pipe|vent|yellow/.test(n)) return 'rust';
  if (/tile|ceramic|pool|white|plaster/.test(n)) return 'labwall';
  if (/leaf|leaves|grass|bush|moss|pine|green|foliage/.test(n)) return 'forest';
  return 'stone';
}

/**
 * Automatically upgrades flat untextured Quaternius GLB materials with REAL
 * Poly Haven photoscanned normal & roughness maps + cinematic weathered tone.
 */
export function enhanceMaterialWithRealPbr(
  mat: THREE.Material,
  opts?: { skipColorDarken?: boolean; normalStrength?: number },
): void {
  if (!(mat instanceof THREE.MeshStandardMaterial)) return;

  // Already has real authored PBR image maps (Soldier, Gargoyle, Truck, Watcher)
  if (mat.map && mat.normalMap) {
    mat.envMapIntensity = 1.05;
    mat.needsUpdate = true;
    return;
  }

  const surface = inferSurfaceFromName(mat.name || '');
  const base = getBaseSet(surface);

  if (!mat.normalMap) {
    mat.normalMap = base.nor;
    const ns =
      opts?.normalStrength ??
      (surface === 'bark' || surface === 'stone'
        ? 1.15
        : surface === 'wood'
          ? 0.95
          : surface === 'rust'
            ? 0.8
            : 0.72);
    mat.normalScale = new THREE.Vector2(ns, ns);
  }

  if (!mat.roughnessMap) {
    mat.roughnessMap = base.rough;
    // Scale roughness slightly damper for moody cinematic night reflections
    mat.roughness = surface === 'rust' ? 0.62 : surface === 'labwall' ? 0.58 : 0.88;
  }

  if (surface === 'rust' && mat.metalness < 0.35) {
    mat.metalness = 0.42;
  }

  // Slightly mute bright flat cartoon vertex/base colors into gritty realistic horror tones
  if (!opts?.skipColorDarken && !mat.map) {
    const hsl = { h: 0, s: 0, l: 0 };
    mat.color.getHSL(hsl);
    if (hsl.l > 0.35) {
      mat.color.setHSL(hsl.h, Math.min(0.45, hsl.s * 0.72), hsl.l * 0.74);
    }
  }

  mat.envMapIntensity = 0.95;
  mat.needsUpdate = true;
}

export function disposeRealPbrLibrary() {
  for (const [, set] of baseCache) {
    set.diff.dispose();
    set.nor.dispose();
    set.rough.dispose();
  }
  baseCache.clear();
}
