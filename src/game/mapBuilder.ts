import * as THREE from 'three';
import { MAPS, WallBox } from '../shared/maps';
import { MapId } from '../shared/types';
import { buildAirParticles, buildGroundMist, buildNightSkyDome } from './atmosphere';
import { GlbCloneOptions, GlbModelId, spawnGlbInstance } from './glbLoader';
import { buildAbandonedCar, buildGargoyleStatue } from './models';
import { getRealPbrTextures } from './pbrLibrary';
import { ProceduralTextureSet } from './textures';

export interface BuiltMap {
  group: THREE.Group;
  colliders: WallBox[];
  flickerLights: { light: THREE.PointLight; baseIntensity: number; speed: number }[];
  waterMesh: THREE.Mesh | null;
  waterNormal: THREE.Texture | null;
  skyDome: ReturnType<typeof buildNightSkyDome> | null;
  groundMist: ReturnType<typeof buildGroundMist> | null;
  airParticles: ReturnType<typeof buildAirParticles>;
  skyLights: THREE.Mesh[];
  moonLight: THREE.DirectionalLight;
  dispose: () => void;
}

interface Placement {
  x: number;
  y?: number;
  z: number;
  rotY?: number;
  rotX?: number;
  scale?: number;
  scaleXZ?: number;
  scaleY?: number;
}

export function buildHorrorMap(
  mapId: MapId,
  textures: ProceduralTextureSet,
  enableShadows: boolean,
): BuiltMap {
  const cfg = MAPS[mapId];
  const group = new THREE.Group();
  const flickerLights: BuiltMap['flickerLights'] = [];
  const skyLights: THREE.Mesh[] = [];
  const disposables: { dispose: () => void }[] = [];
  let waterMesh: THREE.Mesh | null = null;
  let waterNormal: THREE.Texture | null = null;
  let skyDome: BuiltMap['skyDome'] = null;
  let groundMist: BuiltMap['groundMist'] = null;
  const airParticles = buildAirParticles(mapId);
  group.add(airParticles.points);
  disposables.push(airParticles);
  let cancelled = false;

  // Atmospheric night sky dome & creeping ground mist for outdoor maps
  if (!cfg.indoor) {
    skyDome = buildNightSkyDome(mapId);
    group.add(skyDome.mesh);
    disposables.push(skyDome);

    groundMist = buildGroundMist(cfg.arenaSize);
    group.add(groundMist.group);
    disposables.push(groundMist);
  }

  const placeGlb = (
    id: GlbModelId,
    opts: GlbCloneOptions,
    placements: Placement[],
  ) => {
    if (placements.length === 0) return;
    void spawnGlbInstance(id, opts).then((proto) => {
      if (cancelled || !proto) return;
      for (const p of placements) {
        const clone = proto.object.clone(true);
        clone.position.set(p.x, p.y ?? 0, p.z);
        if (p.rotY) clone.rotation.y = p.rotY;
        if (p.rotX) clone.rotation.x = p.rotX;
        if (p.scale !== undefined) {
          clone.scale.setScalar(p.scale);
        } else if (p.scaleXZ !== undefined || p.scaleY !== undefined) {
          clone.scale.set(p.scaleXZ ?? 1, p.scaleY ?? 1, p.scaleXZ ?? 1);
        }
        group.add(clone);
      }
    });
  };

  /** Tile a GLB segment along a thin wall collider box so fences/stone ruins look 100% real. */
  const tileWallWithGlb = (
    box: WallBox,
    id: GlbModelId,
    segLen: number,
    targetHeight: number,
    tintHex?: string,
  ) => {
    const alongX = box.w >= box.d;
    const totalLen = alongX ? box.w : box.d;
    const count = Math.max(1, Math.round(totalLen / segLen));
    const step = totalLen / count;
    const list: Placement[] = [];
    for (let i = 0; i < count; i++) {
      const offset = -totalLen / 2 + step * (i + 0.5);
      list.push({
        x: alongX ? box.x + offset : box.x,
        y: 0,
        z: alongX ? box.z : box.z + offset,
        rotY: alongX ? 0 : Math.PI / 2,
      });
    }
    placeGlb(
      id,
      {
        fitBox: { x: step * 1.04, y: targetHeight, z: Math.max(0.45, Math.min(box.w, box.d)) },
        castShadow: enableShadows,
        receiveShadow: true,
        tintHex,
        tintStrength: tintHex ? 0.28 : undefined,
      },
      list,
    );
  };

  // Horizon-matched cool/warm lighting rig
  const hemi = new THREE.HemisphereLight(
    cfg.ambientSky,
    cfg.ambientGround,
    cfg.ambientIntensity,
  );
  group.add(hemi);

  const moonLight = new THREE.DirectionalLight(
    mapId === 'underground_bunker'
      ? 0xe5b982
      : mapId === 'poolrooms'
        ? 0xd2edf4
        : 0xa8c8f0,
    mapId === 'poolrooms' ? 1.1 : 1.05,
  );
  moonLight.position.set(24, 34, 16);
  moonLight.castShadow = enableShadows;
  if (enableShadows) {
    moonLight.shadow.mapSize.width = 2048;
    moonLight.shadow.mapSize.height = 2048;
    const d = 42;
    moonLight.shadow.camera.left = -d;
    moonLight.shadow.camera.right = d;
    moonLight.shadow.camera.top = d;
    moonLight.shadow.camera.bottom = -d;
    moonLight.shadow.camera.near = 2;
    moonLight.shadow.camera.far = 95;
    moonLight.shadow.bias = -0.0004;
    moonLight.shadow.normalBias = 0.025;
  }
  group.add(moonLight);

  // Extended ground terrain using REAL Poly Haven 1K CC0 photoscanned Diffuse + Normal + Roughness
  const groundSize = cfg.indoor ? cfg.arenaSize * 2.1 : 220;
  const gPbr =
    mapId === 'dark_forest'
      ? getRealPbrTextures('forest', 28, 28)
      : mapId === 'abandoned_village'
        ? getRealPbrTextures('cobble', 34, 34)
        : mapId === 'poolrooms'
          ? getRealPbrTextures('pooltile', 20, 20)
          : getRealPbrTextures('concrete', 14, 14);
  const groundMat = new THREE.MeshStandardMaterial({
    map: gPbr.diff,
    normalMap: gPbr.nor,
    normalScale: new THREE.Vector2(
      mapId === 'dark_forest' ? 1.35 : mapId === 'abandoned_village' ? 1.2 : 1.0,
      mapId === 'dark_forest' ? 1.35 : mapId === 'abandoned_village' ? 1.2 : 1.0,
    ),
    roughnessMap: gPbr.rough,
    roughness: mapId === 'poolrooms' ? 0.35 : mapId === 'abandoned_village' ? 0.72 : 0.9,
    metalness: mapId === 'poolrooms' ? 0.14 : 0.06,
    envMapIntensity: mapId === 'abandoned_village' ? 1.15 : 0.95,
  });
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(groundSize, groundSize),
    groundMat,
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);
  disposables.push(ground.geometry, groundMat);

  if (cfg.indoor) {
    const cPbr = getRealPbrTextures(mapId === 'poolrooms' ? 'pooltile' : 'concrete', 12, 12);
    const ceilMat = new THREE.MeshStandardMaterial({
      map: cPbr.diff,
      normalMap: cPbr.nor,
      roughnessMap: cPbr.rough,
      color: mapId === 'poolrooms' ? 0xb5c2be : 0x3b4248,
      roughness: 0.88,
      metalness: 0.1,
    });
    const ceil = new THREE.Mesh(
      new THREE.PlaneGeometry(cfg.arenaSize * 2.05, cfg.arenaSize * 2.05),
      ceilMat,
    );
    ceil.rotation.x = Math.PI / 2;
    ceil.position.y = mapId === 'poolrooms' ? 6.0 : 5.0;
    group.add(ceil);
    disposables.push(ceil.geometry, ceilMat);
  }

  const wPbr =
    mapId === 'poolrooms'
      ? getRealPbrTextures('pooltile', 4, 2)
      : mapId === 'abandoned_lab'
        ? getRealPbrTextures('labwall', 5, 2)
        : getRealPbrTextures('stone', 5, 2);
  const wallMat = new THREE.MeshStandardMaterial({
    map: wPbr.diff,
    normalMap: wPbr.nor,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: wPbr.rough,
    color: mapId === 'poolrooms' ? 0xd2c48c : mapId === 'abandoned_lab' ? 0xcad6d2 : 0x9aa0a6,
    roughness: mapId === 'poolrooms' ? 0.34 : 0.78,
    metalness: 0.12,
    envMapIntensity: 0.95,
  });
  disposables.push(wallMat);

  // Process baseWalls: keep ALL entries in cfg.baseWalls as physics colliders,
  // while replacing every cabin, pillar, crate, tank, car, and outdoor wall with REAL GLB models!
  for (let i = 0; i < cfg.baseWalls.length; i++) {
    const box = cfg.baseWalls[i];

    if (box.kind === 'car') {
      const car = buildAbandonedCar(
        textures,
        mapId === 'abandoned_village' ? '#4a4e46' : '#5f5b52',
      );
      car.position.set(box.x, 0, box.z);
      if (box.w > box.d) car.rotation.y = Math.PI / 2;
      group.add(car);
      continue;
    }

    if (box.kind === 'tank') {
      // Real CC0 sci-fi stasis pod / bio-specimen vessel GLB with glowing teal specimen light
      const isPod = i % 2 === 0;
      placeGlb(
        isPod ? 'prop_pod' : 'prop_vessel_tall',
        {
          targetHeight: isPod ? 3.1 : 3.2,
          castShadow: enableShadows,
          receiveShadow: true,
          emissiveHex: 0x1e7a68,
          emissiveIntensity: 0.25,
        },
        [{ x: box.x, y: 0, z: box.z, rotY: box.x < 0 ? Math.PI / 2 : -Math.PI / 2 }],
      );
      const tl = new THREE.PointLight(0x2fb391, 3.2, 9);
      tl.position.set(box.x, 1.8, box.z);
      flickerLights.push({ light: tl, baseIntensity: 3.2, speed: 3.1 + (i % 3) * 0.8 });
      group.add(tl);
      continue;
    }

    if (box.kind === 'cabin') {
      // Low carved stone/timber ruin wall segments along exact collider so items inside remain visible & reachable
      tileWallWithGlb(box, 'env_stone_wall', 3.0, 2.2, '#4a433c');
      continue;
    }

    if (box.kind === 'pillar') {
      if (mapId === 'abandoned_village' && box.id === 'v_well') {
        // Real CC0 Village Well GLB
        placeGlb(
          'env_well',
          { targetHeight: 3.1, castShadow: enableShadows, receiveShadow: true },
          [{ x: box.x, y: 0, z: box.z }],
        );
      } else if (mapId === 'poolrooms') {
        // Real carved stone column GLBs replacing huge square pillars
        placeGlb(
          'prop_column_stone',
          {
            fitBox: { x: box.w * 0.95, y: box.h, z: box.d * 0.95 },
            castShadow: enableShadows,
            receiveShadow: true,
            tintHex: '#c8d6d4',
            tintStrength: 0.35,
          },
          [{ x: box.x, y: 0, z: box.z }],
        );
      } else {
        // Real sci-fi heavy blast columns for underground bunker
        placeGlb(
          'env_scifi_column',
          {
            fitBox: { x: box.w * 0.92, y: box.h, z: box.d * 0.92 },
            castShadow: enableShadows,
            receiveShadow: true,
            tintHex: '#50565c',
            tintStrength: 0.25,
          },
          [{ x: box.x, y: 0, z: box.z }],
        );
      }
      continue;
    }

    if (box.kind === 'crate') {
      // Real sci-fi cargo container + stacked crates & barrels instead of cubes
      placeGlb(
        i % 2 === 0 ? 'prop_container_full' : 'prop_scifi_crate_long',
        {
          targetMaxDim: Math.max(box.w, box.d) * 0.98,
          castShadow: enableShadows,
          receiveShadow: true,
        },
        [{ x: box.x, y: 0, z: box.z, rotY: box.w > box.d ? 0 : Math.PI / 2 }],
      );
      placeGlb(
        'prop_barrel',
        { targetHeight: 1.05, castShadow: false, receiveShadow: true },
        [{ x: box.x + 1.4, y: 0, z: box.z + 0.8 }],
      );
      continue;
    }

    // Outdoor walls (forest tunnel walls + perimeter fences) use real GLB stone walls & fences!
    if (mapId === 'dark_forest' && (box.id === 'f_fence_w' || box.id === 'f_fence_e')) {
      tileWallWithGlb(box, 'env_fence', 3.6, 2.5, '#4a3d31');
      continue;
    }
    if (mapId === 'abandoned_village' && (box.id === 'v_ex_w' || box.id === 'v_ex_e')) {
      tileWallWithGlb(box, 'env_fence', 3.2, 2.5, '#4a3d31');
      continue;
    }
    if (mapId === 'dark_forest' && (box.id === 'f_tun_w' || box.id === 'f_tun_e')) {
      tileWallWithGlb(box, 'env_stone_wall', 3.5, box.h, '#3e4245');
      continue;
    }

    // Indoor solid wall backdrop (so players never see gaps to void), decorated with real 3D GLB panels below
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(box.w, box.h, box.d), wallMat);
    mesh.position.set(box.x, box.y, box.z);
    mesh.castShadow = enableShadows;
    mesh.receiveShadow = true;
    group.add(mesh);
    disposables.push(mesh.geometry);
  }

  // =========================================================================
  // MAP 1: DARK FOREST — Real houses, stone tunnel arch, camp, trees, rocks
  // =========================================================================
  if (mapId === 'dark_forest') {
    // Real CC0 multi-material houses framing the ranger cabin ruins & background
    placeGlb(
      'env_house_4',
      { targetHeight: 7.4, castShadow: enableShadows, receiveShadow: true, tintHex: '#5a5045', tintStrength: 0.2 },
      [{ x: -16, y: 0, z: 4.8, rotY: 0 }],
    );
    placeGlb(
      'env_house_3',
      { targetHeight: 7.8, castShadow: enableShadows, receiveShadow: true, tintHex: '#4f4a43', tintStrength: 0.2 },
      [{ x: 18, y: 0, z: -13.2, rotY: 0 }],
    );
    // Atmospheric background village silhouettes deep in the fog
    placeGlb(
      'env_house_1',
      { targetHeight: 8.6, castShadow: false, receiveShadow: true, tintHex: '#3e3b38', tintStrength: 0.25 },
      [{ x: -29, y: 0, z: -18, rotY: Math.PI / 3 }],
    );
    placeGlb(
      'env_house_2',
      { targetHeight: 8.4, castShadow: false, receiveShadow: true, tintHex: '#3e3b38', tintStrength: 0.25 },
      [{ x: 29, y: 0, z: 16, rotY: -Math.PI / 2.2 }],
    );

    // Real arched stone tunnel entrances + iron bars + wall torches
    placeGlb(
      'env_tunnel_arch',
      { fitBox: { x: 9.2, y: 5.0, z: 1.8 }, castShadow: enableShadows, receiveShadow: true },
      [
        { x: 0, y: 0, z: -13.2, rotY: 0 },
        { x: 0, y: 0, z: -26.8, rotY: Math.PI },
      ],
    );
    placeGlb(
      'env_stone_wall',
      { fitBox: { x: 9.2, y: 1.1, z: 14.4 }, castShadow: enableShadows, receiveShadow: true, tintHex: '#32363a' },
      [{ x: 0, y: 4.2, z: -20 }],
    );
    placeGlb(
      'prop_torch_wall',
      { targetHeight: 1.0, castShadow: false, receiveShadow: false, emissiveHex: 0xd9822b, emissiveIntensity: 0.55 },
      [
        { x: -3.6, y: 2.2, z: -13.8, rotY: Math.PI / 2 },
        { x: 3.6, y: 2.2, z: -13.8, rotY: -Math.PI / 2 },
      ],
    );
    const tLamp1 = new THREE.PointLight(0xd9822b, 5.5, 14);
    tLamp1.position.set(0, 3.0, -14.5);
    const tLamp2 = new THREE.PointLight(0xd9822b, 5.0, 14);
    tLamp2.position.set(0, 3.0, -25.0);
    flickerLights.push(
      { light: tLamp1, baseIntensity: 5.5, speed: 3.4 },
      { light: tLamp2, baseIntensity: 5.0, speed: 2.8 },
    );
    group.add(tLamp1, tLamp2);

    // Real Gargoyle horror statues flanking the tunnel entrance
    const gL = buildGargoyleStatue(textures, 2.0);
    gL.position.set(-5.8, 0, -12.2);
    const gR = buildGargoyleStatue(textures, 2.0);
    gR.position.set(5.8, 0, -12.2);
    group.add(gL, gR);

    // Abandoned research camp right near the spawn/menu orbit
    placeGlb(
      'prop_tent',
      { targetHeight: 2.35, castShadow: enableShadows, receiveShadow: true },
      [
        { x: 5.6, y: 0, z: 24.5, rotY: -0.7 },
        { x: -16.2, y: 0, z: 14.2, rotY: 0.4 },
      ],
    );
    placeGlb(
      'prop_backpack',
      { targetHeight: 0.68, castShadow: false, receiveShadow: true },
      [
        { x: 3.8, y: 0, z: 23.6, rotY: 0.9 },
        { x: -14.2, y: 0, z: 16.5, rotY: -0.5 },
      ],
    );
    placeGlb(
      'prop_axe',
      { targetHeight: 0.85, castShadow: false, receiveShadow: true },
      [{ x: 6.4, y: 0, z: 22.8, rotY: 0.4, rotX: Math.PI / 2.2 }],
    );
    placeGlb(
      'prop_barrel',
      { targetHeight: 1.05, castShadow: enableShadows, receiveShadow: true },
      [
        { x: -12.8, y: 0, z: 11.2 },
        { x: 14.8, y: 0, z: -6.8 },
        { x: 7.2, y: 0, z: 25.4 },
      ],
    );
    placeGlb(
      'prop_bones',
      { targetMaxDim: 1.25, castShadow: false, receiveShadow: true },
      [
        { x: -2.2, y: 0, z: -15.5, rotY: 0.8 },
        { x: 15.8, y: 0, z: -2.2, rotY: 2.1 },
      ],
    );

    // Rich forest floor: mossy rocks, fallen logs, stumps, bushes
    const rockSpots: Placement[] = [];
    const bushSpots: Placement[] = [];
    const logSpots: Placement[] = [];
    for (let i = 0; i < 28; i++) {
      const a = (i * 2.39996) % (Math.PI * 2);
      const r = 9 + ((i * 5.7) % 34);
      const x = Math.cos(a) * r;
      const z = Math.sin(a) * r;
      if (Math.abs(x) < 4.5 && z > -40 && z < 34) continue;
      if (i % 3 === 0) rockSpots.push({ x, z, rotY: i * 1.1, scale: 0.75 + (i % 4) * 0.25 });
      else if (i % 3 === 1) bushSpots.push({ x, z, rotY: i * 0.8, scale: 0.85 + (i % 3) * 0.2 });
      else logSpots.push({ x, z, rotY: i * 1.7, scale: 0.9 + (i % 2) * 0.25 });
    }
    placeGlb('env_rock_moss', { targetMaxDim: 2.4, castShadow: enableShadows, receiveShadow: true }, rockSpots);
    placeGlb('env_bush', { targetHeight: 1.45, castShadow: false, receiveShadow: true, tintHex: '#202b24' }, bushSpots);
    placeGlb('env_log_moss', { targetMaxDim: 3.1, castShadow: enableShadows, receiveShadow: true }, logSpots);
    placeGlb(
      'env_stump',
      { targetHeight: 0.85, castShadow: false, receiveShadow: true },
      [
        { x: 6.2, z: 22.6, rotY: 0.3 },
        { x: -11.5, z: 4.0, rotY: 1.2 },
        { x: 11.2, z: -12.0, rotY: 2.4 },
      ],
    );

    // Real pine & dead trees
    const pines: Placement[] = [];
    const deads: Placement[] = [];
    for (let i = 0; i < 68; i++) {
      const angle = (i * 2.39996) % (Math.PI * 2);
      const radius = 14 + ((i * 7.1) % 44);
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      if (Math.abs(x) < 5.8 && z > -42 && z < 38) continue;
      if (x > -24 && x < -9 && z > 1 && z < 20) continue;
      if (x > 10 && x < 26 && z > -18 && z < 2) continue;
      const p = { x, z, scale: 0.82 + (i % 5) * 0.12, rotY: (i * 2.13) % (Math.PI * 2) };
      if (i % 3 === 0) deads.push(p);
      else pines.push(p);
    }
    placeGlb('env_pine', { targetHeight: 10.8, castShadow: enableShadows, receiveShadow: true, tintHex: '#25332a' }, pines);
    placeGlb('env_dead_tree', { targetHeight: 8.8, castShadow: enableShadows, receiveShadow: true, tintHex: '#332e29' }, deads);

    // Subtle warm porch lamps near the two houses
    const p1 = new THREE.PointLight(0xd9822b, 4.2, 13);
    p1.position.set(-16, 3.0, 9.0);
    const p2 = new THREE.PointLight(0xd9822b, 4.2, 13);
    p2.position.set(18, 3.0, -9.0);
    flickerLights.push({ light: p1, baseIntensity: 4.2, speed: 2.3 }, { light: p2, baseIntensity: 4.2, speed: 2.7 });
    group.add(p1, p2);
  }

  // =========================================================================
  // MAP 2: ABANDONED VILLAGE — Real CC0 houses, buildings, well, streetlamps
  // =========================================================================
  if (mapId === 'abandoned_village') {
    placeGlb('env_house_1', { targetHeight: 7.8, castShadow: enableShadows, receiveShadow: true, tintHex: '#4f4943', tintStrength: 0.18 }, [{ x: -16, z: 6.4, rotY: 0 }]);
    placeGlb('env_house_2', { targetHeight: 8.2, castShadow: enableShadows, receiveShadow: true, tintHex: '#4b453f', tintStrength: 0.18 }, [{ x: 16, z: 4.4, rotY: Math.PI }]);
    placeGlb('env_house_3', { targetHeight: 8.0, castShadow: enableShadows, receiveShadow: true, tintHex: '#4a4640', tintStrength: 0.18 }, [{ x: -17, z: -22.2, rotY: 0 }]);
    placeGlb('env_house_4', { targetHeight: 7.6, castShadow: enableShadows, receiveShadow: true, tintHex: '#514a42', tintStrength: 0.18 }, [{ x: 17, z: -20.2, rotY: Math.PI }]);
    // Background larger buildings giving real village depth
    placeGlb('env_bldg_2', { targetHeight: 9.8, castShadow: false, receiveShadow: true, tintHex: '#3e3d3b', tintStrength: 0.25 }, [{ x: -34, z: -4, rotY: Math.PI / 2 }]);
    placeGlb('env_bldg_3', { targetHeight: 11.2, castShadow: false, receiveShadow: true, tintHex: '#3b3c3f', tintStrength: 0.25 }, [{ x: 34, z: 2, rotY: -Math.PI / 2 }]);

    // Courtyard storytelling furniture & props
    placeGlb('prop_barrel', { targetHeight: 1.05, castShadow: enableShadows, receiveShadow: true }, [
      { x: -12.6, z: 13.5 },
      { x: 12.6, z: 11.5 },
      { x: -13.0, z: -13.2 },
      { x: 13.2, z: -11.4 },
    ]);
    placeGlb('prop_trashcan', { targetHeight: 1.0, castShadow: false, receiveShadow: true }, [
      { x: -5.4, z: 19 },
      { x: 5.8, z: -1 },
    ]);
    placeGlb('prop_chest', { targetHeight: 0.85, castShadow: false, receiveShadow: true }, [
      { x: -18.5, z: 17.5, rotY: 0.4 },
      { x: 18.2, z: -14.8, rotY: -0.6 },
    ]);
    placeGlb('prop_table_round', { targetHeight: 0.85, castShadow: false, receiveShadow: true }, [
      { x: 14.5, z: 16.5 },
      { x: -16.5, z: -17.5 },
    ]);
    placeGlb('prop_chair', { targetHeight: 0.95, castShadow: false, receiveShadow: true }, [
      { x: 13.4, z: 16.2, rotY: 1.2 },
      { x: -15.3, z: -17.2, rotY: -1.1 },
    ]);
    placeGlb('prop_propane', { targetHeight: 0.92, castShadow: false, receiveShadow: true }, [
      { x: 19.2, z: 12.2 },
      { x: -19.2, z: -14.2 },
    ]);

    // Real Gargoyle statue near the village square entrance
    const sqStatue = buildGargoyleStatue(textures, 1.9);
    sqStatue.position.set(-5.2, 0, -2.5);
    group.add(sqStatue);

    // Real Streetlight GLBs along central road
    const lampZ = [22, 6, -10, -26];
    const lampList: Placement[] = lampZ.map((lz, i) => ({
      x: i % 2 === 0 ? -5.8 : 5.8,
      z: lz,
      rotY: i % 2 === 0 ? 0 : Math.PI,
    }));
    placeGlb('prop_streetlight', { targetHeight: 6.4, castShadow: enableShadows, receiveShadow: true }, lampList);
    lampZ.forEach((lz, i) => {
      const px = i % 2 === 0 ? -5.8 : 5.8;
      const light = new THREE.PointLight(0xd98a3b, 9.5, 19, 1.5);
      light.position.set(px + (i % 2 === 0 ? 1.2 : -1.2), 5.6, lz);
      flickerLights.push({ light, baseIntensity: 9.5, speed: 1.8 + i * 0.6 });
      group.add(light);
    });

    // Trees, bushes & rocks around village outskirts
    const pines: Placement[] = [];
    const deads: Placement[] = [];
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const r = 43 + (i % 3) * 5;
      const p = { x: Math.cos(a) * r, z: Math.sin(a) * r, scale: 0.9 + (i % 4) * 0.14, rotY: i * 1.4 };
      if (i % 2 === 0) deads.push(p);
      else pines.push(p);
    }
    placeGlb('env_pine', { targetHeight: 10.2, castShadow: false, receiveShadow: true, tintHex: '#253028' }, pines);
    placeGlb('env_dead_tree', { targetHeight: 9.0, castShadow: false, receiveShadow: true, tintHex: '#332d27' }, deads);
    placeGlb('env_rock_moss', { targetMaxDim: 2.1, castShadow: false, receiveShadow: true }, [
      { x: -8.5, z: 24 },
      { x: 9.2, z: -2 },
      { x: -9.5, z: -24 },
      { x: 8.8, z: -26 },
    ]);
    placeGlb('env_bush', { targetHeight: 1.35, castShadow: false, receiveShadow: true, tintHex: '#242d24' }, [
      { x: -9.5, z: 12 },
      { x: 9.5, z: 9 },
      { x: -10.0, z: -12 },
      { x: 10.2, z: -10 },
    ]);
  }

  // =========================================================================
  // MAP 3 & 4: ABANDONED LAB & UNDERGROUND BUNKER — Sci-fi panels, pipes, racks
  // =========================================================================
  if (mapId === 'abandoned_lab' || mapId === 'underground_bunker') {
    // Real ceiling light fixture GLBs
    const lightSpots = [
      { x: 0, z: 18, col: 0xbfd9e8, int: 6.5 },
      { x: 0, z: 6, col: 0xff3b2f, int: 5.5 },
      { x: 0, z: -8, col: 0xd9a159, int: 6.5 },
      { x: -16, z: 10, col: 0x9ec4c9, int: 6.0 },
      { x: 16, z: 10, col: 0x9ec4c9, int: 6.0 },
      { x: -16, z: -12, col: 0xff3b2f, int: 5.0 },
      { x: 16, z: -12, col: 0xd9a159, int: 6.0 },
    ];
    placeGlb(
      'prop_light_ceiling',
      { targetMaxDim: 1.65, castShadow: false, receiveShadow: false, emissiveHex: 0xd9e9f0, emissiveIntensity: 0.7 },
      lightSpots.map((tp) => ({ x: tp.x, y: 4.35, z: tp.z })),
    );
    lightSpots.forEach((tp, idx) => {
      const pl = new THREE.PointLight(tp.col, tp.int, 17, 1.45);
      pl.position.set(tp.x, 4.15, tp.z);
      flickerLights.push({
        light: pl,
        baseIntensity: tp.int,
        speed: idx % 2 === 0 ? 5.2 : 1.4,
      });
      group.add(pl);
    });

    // Real 3D sci-fi overhead pipes & vents
    const pipeSpots: Placement[] = [];
    for (let pz = -20; pz <= 20; pz += 10) {
      pipeSpots.push({ x: -3.2, y: 4.3, z: pz, rotY: Math.PI / 2 });
      pipeSpots.push({ x: 3.2, y: 4.3, z: pz, rotY: Math.PI / 2 });
    }
    placeGlb('prop_scifi_pipe', { targetMaxDim: 6.5, castShadow: false, receiveShadow: true }, pipeSpots);
    placeGlb('prop_scifi_vent', { targetMaxDim: 2.0, castShadow: false, receiveShadow: true }, [
      { x: -4.6, y: 2.8, z: 16, rotY: Math.PI / 2 },
      { x: 4.6, y: 2.8, z: -16, rotY: -Math.PI / 2 },
      { x: 0, y: 3.2, z: -28.5, rotY: 0 },
    ]);

    // Real 3D sci-fi wall relief panels along corridor/hallway walls
    placeGlb('env_scifi_wall', { fitBox: { x: 4.8, y: 4.6, z: 0.45 }, castShadow: false, receiveShadow: true, tintHex: '#3c454d', tintStrength: 0.3 }, [
      { x: -4.62, y: 0, z: 18, rotY: Math.PI / 2 },
      { x: -4.62, y: 0, z: 10, rotY: Math.PI / 2 },
      { x: 4.62, y: 0, z: 18, rotY: -Math.PI / 2 },
      { x: 4.62, y: 0, z: 10, rotY: -Math.PI / 2 },
      { x: -4.62, y: 0, z: -10, rotY: Math.PI / 2 },
      { x: -4.62, y: 0, z: -18, rotY: Math.PI / 2 },
      { x: 4.62, y: 0, z: -10, rotY: -Math.PI / 2 },
      { x: 4.62, y: 0, z: -18, rotY: -Math.PI / 2 },
    ]);

    // Real shelves, consoles, crates & containers furnishing the lab/bunker rooms
    placeGlb('prop_shelf_tall', { targetHeight: 2.8, castShadow: enableShadows, receiveShadow: true }, [
      { x: -27, z: 12, rotY: Math.PI / 2 },
      { x: -27, z: -12, rotY: Math.PI / 2 },
      { x: 27, z: 12, rotY: -Math.PI / 2 },
      { x: 27, z: -12, rotY: -Math.PI / 2 },
    ]);
    placeGlb('prop_crate_scifi', { targetMaxDim: 1.5, castShadow: enableShadows, receiveShadow: true }, [
      { x: -12, z: 22 },
      { x: 12, z: 22 },
      { x: -14, z: -20 },
      { x: 14, z: -20 },
    ]);
    placeGlb('prop_barrel', { targetHeight: 1.05, castShadow: false, receiveShadow: true }, [
      { x: -9.5, z: 22.5 },
      { x: 10.2, z: -21 },
    ]);
    if (mapId === 'abandoned_lab') {
      placeGlb('prop_table_round', { targetHeight: 0.85, castShadow: false, receiveShadow: true }, [
        { x: 18, z: 10 },
        { x: -18, z: -10 },
      ]);
      placeGlb('prop_chair', { targetHeight: 0.95, castShadow: false, receiveShadow: true }, [
        { x: 17, z: 9.2, rotY: 0.8 },
        { x: -17, z: -9.2, rotY: -2.2 },
      ]);
      placeGlb('env_bars', { fitBox: { x: 4.0, y: 4.5, z: 0.35 }, castShadow: false, receiveShadow: true }, [
        { x: -19, z: 0.35 },
        { x: 19, z: 0.35 },
      ]);
    } else {
      placeGlb('prop_console', { targetHeight: 1.35, castShadow: false, receiveShadow: true }, [
        { x: -3.2, z: -19, rotY: 0 },
        { x: 3.2, z: -19, rotY: 0 },
      ]);
      placeGlb('prop_bones', { targetMaxDim: 1.2, castShadow: false, receiveShadow: true }, [
        { x: -14, z: -4, rotY: 1.2 },
      ]);
    }
  }

  // =========================================================================
  // MAP 5: POOLROOMS — Real carved columns, archways, statues, skylights
  // =========================================================================
  if (mapId === 'poolrooms') {
    const waterGeo = new THREE.PlaneGeometry(cfg.arenaSize * 2.0, cfg.arenaSize * 2.0, 28, 28);
    const wRipples = getRealPbrTextures('forest', 18, 18);
    waterNormal = wRipples.nor;
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: '#255a66',
      normalMap: waterNormal,
      normalScale: new THREE.Vector2(0.26, 0.26),
      roughness: 0.06,
      metalness: 0.18,
      clearcoat: 1.0,
      clearcoatRoughness: 0.04,
      reflectivity: 0.9,
      transparent: true,
      opacity: 0.74,
    });
    waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.rotation.x = -Math.PI / 2;
    waterMesh.position.y = cfg.waterLevel ?? 0.28;
    group.add(waterMesh);
    disposables.push(waterGeo, waterMat);

    // Real arched stone gateways down the central pool corridor
    placeGlb('env_tunnel_arch', { fitBox: { x: 11.5, y: 6.0, z: 2.2 }, castShadow: enableShadows, receiveShadow: true, tintHex: '#c8d6d4', tintStrength: 0.45 }, [
      { x: 0, y: 0, z: 16 },
      { x: 0, y: 0, z: -18 },
    ]);

    // Eerie submerged Gargoyle statues along poolroom corridor
    const pStat1 = buildGargoyleStatue(textures, 2.2);
    pStat1.position.set(-7, -0.35, -4);
    const pStat2 = buildGargoyleStatue(textures, 2.2);
    pStat2.position.set(7, -0.35, -4);
    group.add(pStat1, pStat2);

    placeGlb('prop_scifi_vent', { targetMaxDim: 2.0, castShadow: false, receiveShadow: true }, [
      { x: -31.2, y: 3.4, z: 0, rotY: Math.PI / 2 },
      { x: 31.2, y: 3.4, z: 0, rotY: -Math.PI / 2 },
    ]);

    const skGeo = new THREE.PlaneGeometry(5.5, 5.5);
    const skMat = new THREE.MeshBasicMaterial({ color: '#e4f7fa' });
    for (const sz of [18, 2, -14, -26]) {
      const sk = new THREE.Mesh(skGeo, skMat);
      sk.rotation.x = Math.PI / 2;
      sk.position.set(0, 5.95, sz);
      group.add(sk);
      skyLights.push(sk);

      const sl = new THREE.PointLight(0xc2eaf0, 14, 24, 1.35);
      sl.position.set(0, 5.3, sz);
      group.add(sl);
    }
    disposables.push(skGeo, skMat);
  }

  const exitBeacon = new THREE.PointLight(0x52c48c, 5.6, 18);
  exitBeacon.position.set(cfg.exitZone.x, 2.8, cfg.exitZone.z);
  group.add(exitBeacon);

  return {
    group,
    colliders: cfg.baseWalls,
    flickerLights,
    waterMesh,
    waterNormal,
    skyDome,
    groundMist,
    airParticles,
    skyLights,
    moonLight,
    dispose: () => {
      cancelled = true;
      disposables.forEach((d) => d.dispose());
    },
  };
}
