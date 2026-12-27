import * as THREE from 'three';
import {
  CHARACTERS,
  CharacterId,
  ItemKind,
  MonsterAIState,
  MonsterType,
} from '../shared/types';
import { GlbModelId, spawnGlbInstance } from './glbLoader';
import { ProceduralTextureSet } from './textures';

function makeContactShadow(tex: THREE.CanvasTexture, radius = 0.85): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    opacity: 0.58,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.02;
  return mesh;
}

function makeNameTagSprite(name: string, accent: string): THREE.Sprite {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 56;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = 'rgba(8, 10, 12, 0.78)';
  ctx.beginPath();
  ctx.roundRect(14, 10, 228, 36, 6);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = '#e5e2dc';
  ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.slice(0, 16), 128, 29);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: true,
  });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(1.5, 0.33, 1);
  sp.position.y = 2.15;
  return sp;
}

function findClip(
  clips: THREE.AnimationClip[],
  patterns: RegExp[],
): THREE.AnimationClip | null {
  for (const p of patterns) {
    const found = clips.find((c) => p.test(c.name));
    if (found) return found;
  }
  return null;
}

export interface PlayerRig {
  group: THREE.Group;
  modelRoot: THREE.Group | null;
  mixer: THREE.AnimationMixer | null;
  actions: {
    idle?: THREE.AnimationAction;
    walk?: THREE.AnimationAction;
    run?: THREE.AnimationAction;
  };
  currentAnim: 'idle' | 'walk' | 'run';
  flashlightLight: THREE.SpotLight;
  flashlightTarget: THREE.Object3D;
  nameTag: THREE.Sprite;
  speakingRing: THREE.Mesh;
  updateAnim: (dt: number, speed: number, sprinting: boolean) => void;
}

export function buildPlayerRig(
  characterId: CharacterId,
  nickname: string,
  textures: ProceduralTextureSet,
  enableShadows: boolean,
): PlayerRig {
  const def = CHARACTERS.find((c) => c.id === characterId) || CHARACTERS[0];
  const group = new THREE.Group();

  group.add(makeContactShadow(textures.contactShadow, 0.62));

  // Speaking ring under boots
  const speakingRing = new THREE.Mesh(
    new THREE.RingGeometry(0.42, 0.52, 24),
    new THREE.MeshBasicMaterial({
      color: '#5ec996',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
    }),
  );
  speakingRing.rotation.x = -Math.PI / 2;
  speakingRing.position.y = 0.04;
  group.add(speakingRing);

  const flashlightLight = new THREE.SpotLight(0xfff0cc, 18, 24, Math.PI / 5.4, 0.55, 1.5);
  flashlightLight.position.set(0.24, 1.38, 0.35);
  const flashlightTarget = new THREE.Object3D();
  flashlightTarget.position.set(0.24, 1.28, 9);
  group.add(flashlightLight, flashlightTarget);
  flashlightLight.target = flashlightTarget;

  const nameTag = makeNameTagSprite(nickname, def.accentColor);
  group.add(nameTag);

  const rig: PlayerRig = {
    group,
    modelRoot: null,
    mixer: null,
    actions: {},
    currentAnim: 'idle',
    flashlightLight,
    flashlightTarget,
    nameTag,
    speakingRing,
    updateAnim: (dt: number, speed: number, sprinting: boolean) => {
      if (!rig.mixer) return;
      const desired: 'idle' | 'walk' | 'run' =
        speed > 4.2 || (sprinting && speed > 0.6)
          ? 'run'
          : speed > 0.4
            ? 'walk'
            : 'idle';
      if (desired !== rig.currentAnim) {
        const nextAction =
          rig.actions[desired] || rig.actions.walk || rig.actions.idle;
        const prevAction = rig.actions[rig.currentAnim];
        if (nextAction && nextAction !== prevAction) {
          nextAction.reset().fadeIn(0.18).play();
          if (prevAction) prevAction.fadeOut(0.18);
        }
        rig.currentAnim = desired;
      }
      rig.mixer.update(dt);
    },
  };

  // Real rigged PBR human model (Three.js official Soldier.glb with Idle/Walk/Run)
  void spawnGlbInstance('player_soldier', {
    targetHeight: 1.82,
    rotY: Math.PI, // Soldier.glb natively faces -Z -> rotate to +Z to match flashlight/nameTag
    castShadow: enableShadows,
    receiveShadow: true,
    tintHex: def.suitColor,
  }).then((loaded) => {
    if (!loaded) return;
    rig.modelRoot = loaded.object;
    group.add(loaded.object);

    if (loaded.animations.length > 0) {
      const mixer = new THREE.AnimationMixer(loaded.object);
      const idleClip = findClip(loaded.animations, [/idle/i, /stand/i]);
      const walkClip = findClip(loaded.animations, [/walk/i]);
      const runClip = findClip(loaded.animations, [/run/i]);
      if (idleClip) rig.actions.idle = mixer.clipAction(idleClip);
      if (walkClip) rig.actions.walk = mixer.clipAction(walkClip);
      if (runClip) rig.actions.run = mixer.clipAction(runClip);
      const initial = rig.actions.idle || rig.actions.walk;
      if (initial) initial.play();
      rig.mixer = mixer;
    }
  });

  return rig;
}

export interface MonsterRig {
  group: THREE.Group;
  modelRoot: THREE.Group | null;
  mixer: THREE.AnimationMixer | null;
  actions: {
    idle?: THREE.AnimationAction;
    walk?: THREE.AnimationAction;
    attack?: THREE.AnimationAction;
  };
  currentAnim: 'idle' | 'walk' | 'attack';
  auraLight: THREE.PointLight;
  hasClips: boolean;
  updateAnim: (dt: number, elapsedSec: number, aiState: MonsterAIState) => void;
}

export function buildMonsterModel(
  type: MonsterType,
  textures: ProceduralTextureSet,
  enableShadows: boolean,
): MonsterRig {
  const group = new THREE.Group();
  const shadowRad = type === 'watcher' ? 1.15 : type === 'crawler' ? 1.25 : 0.9;
  group.add(makeContactShadow(textures.contactShadow, shadowRad));

  const auraColor =
    type === 'watcher' ? 0xb82c20 : type === 'crawler' ? 0xd9822b : 0x529db5;
  const auraLight = new THREE.PointLight(
    auraColor,
    type === 'watcher' ? 3.2 : 2.6,
    9,
  );
  auraLight.position.set(0, type === 'crawler' ? 1.0 : 2.0, 0.5);
  group.add(auraLight);

  const glbId: GlbModelId =
    type === 'watcher'
      ? 'monster_watcher'
      : type === 'crawler'
        ? 'monster_crawler'
        : 'monster_imitator';

  const rig: MonsterRig = {
    group,
    modelRoot: null,
    mixer: null,
    actions: {},
    currentAnim: 'idle',
    auraLight,
    hasClips: false,
    updateAnim: (dt: number, elapsedSec: number, aiState: MonsterAIState) => {
      if (rig.mixer && rig.hasClips) {
        const desired: 'idle' | 'walk' | 'attack' =
          aiState === 'attack'
            ? 'attack'
            : aiState === 'patrol' ||
                aiState === 'chase' ||
                aiState === 'investigation' ||
                aiState === 'search' ||
                aiState === 'retreat'
              ? 'walk'
              : 'idle';
        if (desired !== rig.currentAnim) {
          const next = rig.actions[desired] || rig.actions.walk || rig.actions.idle;
          const prev = rig.actions[rig.currentAnim];
          if (next && next !== prev) {
            next.reset().fadeIn(0.2).play();
            if (prev) prev.fadeOut(0.2);
          }
          rig.currentAnim = desired;
        }
        const active = rig.actions[rig.currentAnim];
        if (active) {
          active.timeScale = aiState === 'chase' ? 1.65 : aiState === 'retreat' ? 1.9 : 1.0;
        }
        rig.mixer.update(dt);
      } else if (rig.modelRoot) {
        const speed = aiState === 'chase' ? 6.2 : 2.1;
        rig.modelRoot.position.y = Math.abs(Math.sin(elapsedSec * speed)) * 0.08;
        rig.modelRoot.rotation.z = Math.sin(elapsedSec * speed * 0.5) * 0.055;
      }
    },
  };

  void spawnGlbInstance(glbId, {
    targetHeight: type === 'watcher' ? 2.9 : type === 'crawler' ? 1.25 : 2.2,
    rotY: 0,
    castShadow: enableShadows,
    receiveShadow: true,
    tintHex:
      type === 'watcher'
        ? '#261c1d'
        : type === 'crawler'
          ? '#3b251f'
          : '#435057',
    tintStrength: 0.32,
    roughnessOverride: type === 'crawler' ? 0.38 : 0.48,
    emissiveHex: auraColor,
    emissiveIntensity: type === 'watcher' ? 0.16 : 0.12,
  }).then((loaded) => {
    if (!loaded) return;
    rig.modelRoot = loaded.object;
    group.add(loaded.object);

    if (loaded.animations.length > 0) {
      const mixer = new THREE.AnimationMixer(loaded.object);
      const idleClip = findClip(loaded.animations, [/idle/i, /stand/i]);
      const walkClip = findClip(loaded.animations, [/walk/i, /run/i]);
      const attackClip = findClip(loaded.animations, [/attack/i, /jump/i, /melee/i]);
      if (idleClip) rig.actions.idle = mixer.clipAction(idleClip);
      if (walkClip) rig.actions.walk = mixer.clipAction(walkClip);
      if (attackClip) rig.actions.attack = mixer.clipAction(attackClip);
      const initial =
        rig.actions.walk || rig.actions.idle || mixer.clipAction(loaded.animations[0]);
      initial.play();
      rig.mixer = mixer;
      rig.hasClips = true;
    }
  });

  return rig;
}

export function buildGeneratorModel(
  textures: ProceduralTextureSet,
  enableShadows: boolean,
): { group: THREE.Group; beacon: THREE.Mesh; beaconLight: THREE.PointLight } {
  const group = new THREE.Group();
  group.add(makeContactShadow(textures.contactShadow, 1.8));

  const beacon = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 14, 12),
    new THREE.MeshStandardMaterial({
      color: '#ff3a28',
      emissive: '#ff2214',
      emissiveIntensity: 1.9,
      roughness: 0.2,
    }),
  );
  beacon.position.set(0.3, 2.05, 0);

  const beaconLight = new THREE.PointLight(0xff3824, 4.0, 11);
  beaconLight.position.set(0.3, 2.25, 0.25);

  group.add(beacon, beaconLight);

  // Real CC0 diesel generator GLB + fuel propane cylinder beside it
  void spawnGlbInstance('prop_generator', {
    targetHeight: 1.85,
    castShadow: enableShadows,
    receiveShadow: true,
    tintHex: '#524b42',
    tintStrength: 0.22,
  }).then((loaded) => {
    if (!loaded) return;
    group.add(loaded.object);
  });

  void spawnGlbInstance('prop_propane', {
    targetHeight: 0.92,
    castShadow: enableShadows,
    receiveShadow: true,
  }).then((loaded) => {
    if (!loaded) return;
    loaded.object.position.set(-1.35, 0, 0.25);
    loaded.object.rotation.y = 0.6;
    group.add(loaded.object);
  });

  return { group, beacon, beaconLight };
}

export function buildDoorModel(
  width: number,
  height: number,
  isExit: boolean,
  _textures: ProceduralTextureSet,
): { group: THREE.Group; leafPivot: THREE.Group; indicator: THREE.Mesh } {
  const group = new THREE.Group();

  // Sleek cylindrical steel hinge posts so frame doesn't look like raw cubes
  const frameMat = new THREE.MeshStandardMaterial({
    color: isExit ? '#2c3238' : '#25292d',
    roughness: 0.45,
    metalness: 0.72,
  });
  const postGeo = new THREE.CylinderGeometry(0.11, 0.13, height + 0.12, 12);
  const postL = new THREE.Mesh(postGeo, frameMat);
  postL.position.set(-width / 2 - 0.08, (height + 0.12) / 2, 0);
  const postR = new THREE.Mesh(postGeo, frameMat);
  postR.position.set(width / 2 + 0.08, (height + 0.12) / 2, 0);
  group.add(postL, postR);

  const leafPivot = new THREE.Group();
  leafPivot.position.set(-width / 2, 0, 0);
  group.add(leafPivot);

  // Real 3D GLB Door model (double sci-fi bulkhead for exit, single wooden/sci-fi door for rooms)
  const doorModelId: GlbModelId = isExit ? 'prop_scifi_door_double' : 'env_scifi_door';
  void spawnGlbInstance(doorModelId, {
    fitBox: { x: width, y: height, z: 0.28 },
    pivotLeftEdge: true,
    castShadow: true,
    receiveShadow: true,
    tintHex: isExit ? '#6a4b32' : '#4b555c',
    tintStrength: isExit ? 0.35 : 0.25,
  }).then((loaded) => {
    if (!loaded) return;
    leafPivot.add(loaded.object);
  });

  // Glowing lock status lamp above doorway
  const indicator = new THREE.Mesh(
    new THREE.SphereGeometry(0.12, 12, 10),
    new THREE.MeshStandardMaterial({
      color: '#ff3a28',
      emissive: '#ff2414',
      emissiveIntensity: 1.9,
      roughness: 0.2,
    }),
  );
  indicator.position.set(0, height + 0.25, 0.22);

  // Real compact console next to doorway instead of a BoxGeometry keypad
  void spawnGlbInstance('prop_console', {
    targetHeight: 1.25,
    castShadow: false,
    receiveShadow: true,
  }).then((loaded) => {
    if (!loaded) return;
    loaded.object.position.set(width / 2 + 0.65, 0, 0.35);
    group.add(loaded.object);
  });

  group.add(indicator);
  return { group, leafPivot, indicator };
}

export function buildTerminalModel(textures: ProceduralTextureSet): {
  group: THREE.Group;
  screen: THREE.Mesh;
} {
  const group = new THREE.Group();
  group.add(makeContactShadow(textures.contactShadow, 1.2));

  const screen = new THREE.Mesh(
    new THREE.SphereGeometry(0.11, 12, 10),
    new THREE.MeshStandardMaterial({
      color: '#1b3528',
      emissive: '#d9822b',
      emissiveIntensity: 1.8,
      roughness: 0.18,
    }),
  );
  screen.position.set(0, 1.9, 0);
  group.add(screen);

  void spawnGlbInstance('prop_computer', {
    targetHeight: 1.72,
    castShadow: true,
    receiveShadow: true,
  }).then((loaded) => {
    if (!loaded) return;
    group.add(loaded.object);
  });

  return { group, screen };
}

export function buildAbandonedCar(
  textures: ProceduralTextureSet,
  colorHex = '#485249',
): THREE.Group {
  const g = new THREE.Group();
  g.add(makeContactShadow(textures.contactShadow, 2.5));

  const headGlow = new THREE.PointLight(0xffe0a3, 3.4, 10);
  headGlow.position.set(0, 1.0, 2.6);
  g.add(headGlow);

  void spawnGlbInstance('env_truck', {
    targetMaxDim: 4.9,
    rotY: Math.PI / 2,
    castShadow: true,
    receiveShadow: true,
    tintHex: colorHex,
    roughnessOverride: 0.72,
  }).then((loaded) => {
    if (!loaded) return;
    g.add(loaded.object);
  });

  return g;
}

export function buildGargoyleStatue(
  textures: ProceduralTextureSet,
  height = 2.4,
): THREE.Group {
  const g = new THREE.Group();
  g.add(makeContactShadow(textures.contactShadow, 1.15));

  // Real carved stone broken column as the pedestal (no BoxGeometry plinth!)
  void spawnGlbInstance('prop_column_stone', {
    targetHeight: 1.05,
    castShadow: true,
    receiveShadow: true,
    tintHex: '#464a4d',
    tintStrength: 0.25,
  }).then((loaded) => {
    if (!loaded) return;
    g.add(loaded.object);
  });

  void spawnGlbInstance('monster_gargoyle', {
    targetHeight: height,
    castShadow: true,
    receiveShadow: true,
    tintHex: '#3c4044',
  }).then((loaded) => {
    if (!loaded) return;
    loaded.object.position.y = 0.92;
    g.add(loaded.object);
  });
  return g;
}

export function buildWorldItemModel(kind: ItemKind): THREE.Group {
  const g = new THREE.Group();
  let glowColor = 0xd9822b;
  let glbId: GlbModelId = 'prop_doc';
  let targetMax = 0.64;

  if (kind === 'battery') {
    glowColor = 0xf2c94c;
    glbId = 'prop_battery';
    targetMax = 0.58;
  } else if (kind === 'medkit') {
    glowColor = 0x52c48c;
    glbId = 'prop_medkit';
    targetMax = 0.72;
  } else if (kind === 'water') {
    glowColor = 0x62b0d9;
    glbId = 'prop_water';
    targetMax = 0.6;
  } else if (kind === 'ration') {
    glowColor = 0xc9a063;
    glbId = 'prop_ration';
    targetMax = 0.54;
  } else if (kind === 'key') {
    glowColor = 0xf2c94c;
    glbId = 'prop_key';
    targetMax = 0.62;
  } else if (kind === 'fuse') {
    glowColor = 0x5ab9ff;
    glbId = 'prop_fuse';
    targetMax = 0.58;
  } else if (kind === 'audio_tape') {
    glowColor = 0xe87b4a;
    glbId = 'prop_radio';
    targetMax = 0.62;
  } else {
    glowColor = 0xffe49e;
    glbId = 'prop_doc';
    targetMax = 0.6;
  }

  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.32, 0.39, 20),
    new THREE.MeshBasicMaterial({
      color: glowColor,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.03;
  g.add(ring);

  void spawnGlbInstance(glbId, {
    targetMaxDim: targetMax,
    castShadow: false,
    receiveShadow: true,
    emissiveHex: glowColor,
    emissiveIntensity: 0.28,
  }).then((loaded) => {
    if (!loaded) return;
    loaded.object.position.y = 0.14;
    g.add(loaded.object);
  });

  return g;
}

export function buildDualSwitchPedestal(): {
  group: THREE.Group;
  lightMat: THREE.MeshStandardMaterial;
} {
  const group = new THREE.Group();
  const lightMat = new THREE.MeshStandardMaterial({
    color: '#d9483b',
    emissive: '#b83227',
    emissiveIntensity: 1.9,
    roughness: 0.2,
  });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), lightMat);
  beacon.position.y = 1.48;
  group.add(beacon);

  // Real CC0 sci-fi console pedestal (no BoxGeometry!)
  void spawnGlbInstance('prop_console', {
    targetHeight: 1.38,
    castShadow: true,
    receiveShadow: true,
  }).then((loaded) => {
    if (!loaded) return;
    group.add(loaded.object);
  });

  return { group, lightMat };
}
