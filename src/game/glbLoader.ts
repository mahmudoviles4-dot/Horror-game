import * as THREE from 'three';
import { GLTFLoader, GLTF } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { enhanceMaterialWithRealPbr } from './pbrLibrary';

export type GlbModelId =
  // Characters & Monsters
  | 'player_soldier'
  | 'monster_watcher'
  | 'monster_crawler'
  | 'monster_imitator'
  | 'monster_gargoyle'
  // Collectible & Interactive Props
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
  | 'prop_flashlight'
  | 'prop_console'
  // Doors & Architecture
  | 'prop_door_wood'
  | 'env_scifi_door'
  | 'prop_scifi_door_double'
  | 'env_scifi_wall'
  | 'env_scifi_column'
  | 'env_stone_wall'
  | 'env_tunnel_arch'
  | 'env_bars'
  | 'prop_column_stone'
  | 'prop_scifi_pipe'
  | 'prop_scifi_vent'
  | 'prop_light_ceiling'
  // Real Buildings & Outdoor Structures
  | 'env_house_1'
  | 'env_house_2'
  | 'env_house_3'
  | 'env_house_4'
  | 'env_bldg_2'
  | 'env_bldg_3'
  | 'env_well'
  | 'env_fence'
  // Sci-Fi / Lab / Bunker Props
  | 'prop_pod'
  | 'prop_vessel_tall'
  | 'prop_container_full'
  | 'prop_crate_scifi'
  | 'prop_scifi_crate_long'
  | 'prop_shelf_tall'
  // Village / Forest / Horror Storytelling Props
  | 'prop_barrel'
  | 'prop_chest'
  | 'prop_bones'
  | 'prop_torch_wall'
  | 'prop_tent'
  | 'prop_propane'
  | 'prop_trashcan'
  | 'prop_axe'
  | 'prop_backpack'
  | 'prop_bookshelf'
  | 'prop_bed_single'
  | 'prop_table_round'
  | 'prop_chair'
  // Nature & Vehicles
  | 'prop_streetlight'
  | 'env_pine'
  | 'env_dead_tree'
  | 'env_rock_moss'
  | 'env_rock_2'
  | 'env_bush'
  | 'env_log_moss'
  | 'env_stump'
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
  prop_flashlight: '/models/prop_flashlight.glb',
  prop_console: '/models/prop_console.glb',
  prop_door_wood: '/models/prop_door_wood.glb',
  env_scifi_door: '/models/env_scifi_door.glb',
  prop_scifi_door_double: '/models/prop_scifi_door_double.glb',
  env_scifi_wall: '/models/env_scifi_wall.glb',
  env_scifi_column: '/models/env_scifi_column.glb',
  env_stone_wall: '/models/env_stone_wall.glb',
  env_tunnel_arch: '/models/env_tunnel_arch.glb',
  env_bars: '/models/env_bars.glb',
  prop_column_stone: '/models/prop_column_stone.glb',
  prop_scifi_pipe: '/models/prop_scifi_pipe.glb',
  prop_scifi_vent: '/models/prop_scifi_vent.glb',
  prop_light_ceiling: '/models/prop_light_ceiling.glb',
  env_house_1: '/models/env_house_1.glb',
  env_house_2: '/models/env_house_2.glb',
  env_house_3: '/models/env_house_3.glb',
  env_house_4: '/models/env_house_4.glb',
  env_bldg_2: '/models/env_bldg_2.glb',
  env_bldg_3: '/models/env_bldg_3.glb',
  env_well: '/models/env_well.glb',
  env_fence: '/models/env_fence.glb',
  prop_pod: '/models/prop_pod.glb',
  prop_vessel_tall: '/models/prop_vessel_tall.glb',
  prop_container_full: '/models/prop_container_full.glb',
  prop_crate_scifi: '/models/prop_crate_scifi.glb',
  prop_scifi_crate_long: '/models/prop_scifi_crate_long.glb',
  prop_shelf_tall: '/models/prop_shelf_tall.glb',
  prop_barrel: '/models/prop_barrel.glb',
  prop_chest: '/models/prop_chest.glb',
  prop_bones: '/models/prop_bones.glb',
  prop_torch_wall: '/models/prop_torch_wall.glb',
  prop_tent: '/models/prop_tent.glb',
  prop_propane: '/models/prop_propane.glb',
  prop_trashcan: '/models/prop_trashcan.glb',
  prop_axe: '/models/prop_axe.glb',
  prop_backpack: '/models/prop_backpack.glb',
  prop_bookshelf: '/models/prop_bookshelf.glb',
  prop_bed_single: '/models/prop_bed_single.glb',
  prop_table_round: '/models/prop_table_round.glb',
  prop_chair: '/models/prop_chair.glb',
  prop_streetlight: '/models/prop_streetlight.glb',
  env_pine: '/models/env_pine.glb',
  env_dead_tree: '/models/env_dead_tree.glb',
  env_rock_moss: '/models/env_rock_moss.glb',
  env_rock_2: '/models/env_rock_2.glb',
  env_bush: '/models/env_bush.glb',
  env_log_moss: '/models/env_log_moss.glb',
  env_stump: '/models/env_stump.glb',
  env_truck: '/models/env_truck.glb',
};

const CORE_PRELOAD: GlbModelId[] = [
  'player_soldier',
  'monster_watcher',
  'monster_crawler',
  'monster_imitator',
  'prop_flashlight',
  'prop_generator',
  'prop_computer',
  'prop_console',
  'prop_door_wood',
  'env_scifi_door',
  'prop_scifi_door_double',
  'prop_medkit',
  'prop_battery',
  'prop_water',
  'prop_ration',
  'prop_radio',
  'prop_key',
  'prop_doc',
  'prop_fuse',
];

const loader = new GLTFLoader();
const cache = new Map<GlbModelId, GLTF>();
const pending = new Map<GlbModelId, Promise<GLTF | null>>();

export interface GlbCloneOptions {
  targetHeight?: number;
  targetMaxDim?: number;
  fitBox?: { x: number; y: number; z: number };
  rotX?: number;
  rotY?: number;
  rotZ?: number;
  /** Shift pivot X so left edge sits at x=0 (useful for hinged doors). */
  pivotLeftEdge?: boolean;
  castShadow?: boolean;
  receiveShadow?: boolean;
  tintHex?: string | number;
  tintStrength?: number;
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
  let loaded = 0;
  return Promise.all(
    CORE_PRELOAD.map(async (id) => {
      await loadGlbAsset(id);
      loaded++;
      onProgress?.(loaded, CORE_PRELOAD.length);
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

  if (opts.rotX) cloned.rotation.x = opts.rotX;
  if (opts.rotY) cloned.rotation.y = opts.rotY;
  if (opts.rotZ) cloned.rotation.z = opts.rotZ;
  if (opts.rotX || opts.rotY || opts.rotZ) {
    cloned.updateMatrixWorld(true);
  }

  // Apply shadow flags and optional tinting/material tuning (clone material so cache stays clean)
  cloned.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = opts.castShadow ?? false;
      child.receiveShadow = opts.receiveShadow ?? true;
      child.frustumCulled = false;

      const mats = Array.isArray(child.material) ? child.material : [child.material];
      const nextMats = mats.map((m) => {
        const copy = m.clone();
        if (copy instanceof THREE.MeshStandardMaterial) {
          // Automatically upgrade flat Quaternius GLBs with real Poly Haven scanned Normal/Roughness maps
          enhanceMaterialWithRealPbr(copy, {
            skipColorDarken: opts.emissiveHex !== undefined,
          });
          if (opts.tintHex !== undefined) {
            copy.color.lerp(new THREE.Color(opts.tintHex), opts.tintStrength ?? 0.42);
          }
          if (opts.emissiveHex !== undefined) {
            copy.emissive = new THREE.Color(opts.emissiveHex);
            copy.emissiveIntensity = opts.emissiveIntensity ?? 0.35;
          }
          if (opts.roughnessOverride !== undefined) {
            copy.roughness = opts.roughnessOverride;
          }
          copy.envMapIntensity = 1.05;
        }
        return copy;
      });
      child.material = Array.isArray(child.material) ? nextMats : nextMats[0];
    }
  });

  // Compute bounding box & normalize scale + bottom-center pivot flush on Y = 0
  const box = new THREE.Box3().setFromObject(cloned);
  const size = new THREE.Vector3();
  box.getSize(size);

  if (opts.fitBox) {
    const sx = size.x > 0.0001 ? opts.fitBox.x / size.x : 1;
    const sy = size.y > 0.0001 ? opts.fitBox.y / size.y : 1;
    const sz = size.z > 0.0001 ? opts.fitBox.z / size.z : 1;
    cloned.scale.set(cloned.scale.x * sx, cloned.scale.y * sy, cloned.scale.z * sz);
  } else {
    let scale = 1;
    if (opts.targetHeight && size.y > 0.0001) {
      scale = opts.targetHeight / size.y;
    } else if (opts.targetMaxDim) {
      const maxDim = Math.max(size.x, size.y, size.z);
      if (maxDim > 0.0001) scale = opts.targetMaxDim / maxDim;
    }
    cloned.scale.multiplyScalar(scale);
  }

  cloned.updateMatrixWorld(true);

  const boxScaled = new THREE.Box3().setFromObject(cloned);
  const centerScaled = new THREE.Vector3();
  boxScaled.getCenter(centerScaled);

  cloned.position.x -= opts.pivotLeftEdge ? boxScaled.min.x : centerScaled.x;
  cloned.position.z -= centerScaled.z;
  cloned.position.y -= boxScaled.min.y;

  wrapper.add(cloned);

  return {
    object: wrapper,
    animations: gltf.animations || [],
  };
}
