import * as THREE from 'three';
import { GLTFLoader, GLTF } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

export type GlbModelId =
  | 'player_soldier'
  | 'monster_watcher'
  | 'monster_crawler'
  | 'monster_imitator'
  | 'monster_gargoyle'
  | 'prop_medkit'
  | 'prop_battery'
  | 'prop_water'
  | 'prop_ration'
  | 'prop_radio'
  | 'prop_key'
  | 'prop_doc'
  | 'prop_fuse'
  | 'prop_computer'
  | 'prop_generator'
  | 'prop_streetlight'
  | 'env_pine'
  | 'env_dead_tree'
  | 'env_truck';

export const GLB_PATHS: Record<GlbModelId, string> = {
  player_soldier: '/models/player_soldier.glb',
  monster_watcher: '/models/monster_watcher.glb',
  monster_crawler: '/models/monster_crawler.glb',
  monster_imitator: '/models/monster_imitator.glb',
  monster_gargoyle: '/models/monster_gargoyle.glb',
  prop_medkit: '/models/prop_medkit.glb',
  prop_battery: '/models/prop_battery.glb',
  prop_water: '/models/prop_water.glb',
  prop_ration: '/models/prop_ration.glb',
  prop_radio: '/models/prop_radio.glb',
  prop_key: '/models/prop_key.glb',
  prop_doc: '/models/prop_doc.glb',
  prop_fuse: '/models/prop_fuse.glb',
  prop_computer: '/models/prop_computer.glb',
  prop_generator: '/models/prop_generator.glb',
  prop_streetlight: '/models/prop_streetlight.glb',
  env_pine: '/models/env_pine.glb',
  env_dead_tree: '/models/env_dead_tree.glb',
  env_truck: '/models/env_truck.glb',
};

const loader = new GLTFLoader();
const cache = new Map<GlbModelId, GLTF>();
const pending = new Map<GlbModelId, Promise<GLTF | null>>();

export interface GlbCloneOptions {
  targetHeight?: number;
  targetMaxDim?: number;
  rotY?: number;
  castShadow?: boolean;
  receiveShadow?: boolean;
  tintHex?: string | number;
  emissiveHex?: string | number;
  emissiveIntensity?: number;
  roughnessOverride?: number;
}

export interface LoadedGlbInstance {
  object: THREE.Group;
  animations: THREE.AnimationClip[];
}

export function loadGlbAsset(id: GlbModelId): Promise<GLTF | null> {
  const cached = cache.get(id);
  if (cached) return Promise.resolve(cached);

  const existing = pending.get(id);
  if (existing) return existing;

  const url = GLB_PATHS[id];
  const p = new Promise<GLTF | null>((resolve) => {
    loader.load(
      url,
      (gltf) => {
        cache.set(id, gltf);
        pending.delete(id);
        resolve(gltf);
      },
      undefined,
      (err) => {
        console.warn(`[GLB] Yuklanmadi: ${url}`, err);
        pending.delete(id);
        resolve(null);
      },
    );
  });

  pending.set(id, p);
  return p;
}

export function preloadAllModels(
  onProgress?: (loaded: number, total: number) => void,
): Promise<void> {
  const ids = Object.keys(GLB_PATHS) as GlbModelId[];
  let loaded = 0;
  return Promise.all(
    ids.map(async (id) => {
      await loadGlbAsset(id);
      loaded++;
      onProgress?.(loaded, ids.length);
    }),
  ).then(() => {});
}

export async function spawnGlbInstance(
  id: GlbModelId,
  opts: GlbCloneOptions = {},
): Promise<LoadedGlbInstance | null> {
  const gltf = await loadGlbAsset(id);
  if (!gltf) return null;

  const hasSkins = gltf.scene.getObjectByProperty('type', 'SkinnedMesh') != null;
  const cloned = hasSkins ? SkeletonUtils.clone(gltf.scene) : gltf.scene.clone(true);

  const wrapper = new THREE.Group();
  cloned.updateMatrixWorld(true);

  if (opts.rotY) {
    cloned.rotation.y = opts.rotY;
    cloned.updateMatrixWorld(true);
  }

  // Apply shadow flags and optional tinting/material tuning (clone material so cache stays clean)
  cloned.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = opts.castShadow ?? false;
      child.receiveShadow = opts.receiveShadow ?? true;
      child.frustumCulled = false;

      if (
        opts.tintHex !== undefined ||
        opts.emissiveHex !== undefined ||
        opts.roughnessOverride !== undefined
      ) {
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        const nextMats = mats.map((m) => {
          const copy = m.clone();
          if (copy instanceof THREE.MeshStandardMaterial) {
            if (opts.tintHex !== undefined) {
              copy.color.lerp(new THREE.Color(opts.tintHex), 0.42);
            }
            if (opts.emissiveHex !== undefined) {
              copy.emissive = new THREE.Color(opts.emissiveHex);
              copy.emissiveIntensity = opts.emissiveIntensity ?? 0.35;
            }
            if (opts.roughnessOverride !== undefined) {
              copy.roughness = opts.roughnessOverride;
            }
            copy.envMapIntensity = 0.7;
          }
          return copy;
        });
        child.material = Array.isArray(child.material) ? nextMats : nextMats[0];
      }
    }
  });

  // Compute bounding box & normalize scale + bottom-center pivot flush on Y = 0
  const box = new THREE.Box3().setFromObject(cloned);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  let scale = 1;
  if (opts.targetHeight && size.y > 0.0001) {
    scale = opts.targetHeight / size.y;
  } else if (opts.targetMaxDim) {
    const maxDim = Math.max(size.x, size.y, size.z);
    if (maxDim > 0.0001) scale = opts.targetMaxDim / maxDim;
  }

  cloned.scale.multiplyScalar(scale);
  cloned.updateMatrixWorld(true);

  const boxScaled = new THREE.Box3().setFromObject(cloned);
  const centerScaled = new THREE.Vector3();
  boxScaled.getCenter(centerScaled);

  cloned.position.x -= centerScaled.x;
  cloned.position.z -= centerScaled.z;
  cloned.position.y -= boxScaled.min.y;

  wrapper.add(cloned);

  return {
    object: wrapper,
    animations: gltf.animations || [],
  };
}
