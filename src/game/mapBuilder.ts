import * as THREE from 'three';
import { MAPS, WallBox } from '../shared/maps';
import { MapId } from '../shared/types';
import { spawnGlbInstance } from './glbLoader';
import { buildAbandonedCar, buildGargoyleStatue } from './models';
import { ProceduralTextureSet } from './textures';

export interface BuiltMap {
  group: THREE.Group;
  colliders: WallBox[];
  flickerLights: { light: THREE.PointLight; baseIntensity: number; speed: number }[];
  waterMesh: THREE.Mesh | null;
  skyLights: THREE.Mesh[];
  moonLight: THREE.DirectionalLight;
  dispose: () => void;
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
  let cancelled = false;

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
        ? 0xcde7ee
        : 0x8fb0d6,
    mapId === 'poolrooms' ? 0.95 : 0.78,
  );
  moonLight.position.set(22, 34, 18);
  moonLight.castShadow = enableShadows;
  if (enableShadows) {
    moonLight.shadow.mapSize.width = 1024;
    moonLight.shadow.mapSize.height = 1024;
    const d = 38;
    moonLight.shadow.camera.left = -d;
    moonLight.shadow.camera.right = d;
    moonLight.shadow.camera.top = d;
    moonLight.shadow.camera.bottom = -d;
    moonLight.shadow.camera.near = 2;
    moonLight.shadow.camera.far = 90;
    moonLight.shadow.bias = -0.0005;
    moonLight.shadow.normalBias = 0.02;
  }
  group.add(moonLight);

  // Extended ground terrain so outdoor maps never float in a void
  const groundSize = cfg.indoor ? cfg.arenaSize * 2.1 : 220;
  const groundMat =
    mapId === 'dark_forest'
      ? new THREE.MeshStandardMaterial({
          map: textures.forestGround,
          bumpMap: textures.forestBump,
          bumpScale: 0.14,
          roughness: 0.92,
          metalness: 0.04,
        })
      : mapId === 'abandoned_village'
        ? new THREE.MeshStandardMaterial({
            map: textures.cobble,
            bumpMap: textures.forestBump,
            bumpScale: 0.12,
            roughness: 0.78,
            metalness: 0.08,
          })
        : mapId === 'poolrooms'
          ? new THREE.MeshStandardMaterial({
              map: textures.poolTileWhite,
              bumpMap: textures.poolBump,
              bumpScale: 0.06,
              roughness: 0.25,
              metalness: 0.12,
            })
          : new THREE.MeshStandardMaterial({
              map: textures.concrete,
              roughnessMap: textures.concreteRough,
              bumpMap: textures.concreteBump,
              bumpScale: 0.08,
              roughness: 0.78,
              metalness: 0.18,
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
    const ceilMat = new THREE.MeshStandardMaterial({
      color: mapId === 'poolrooms' ? 0x9aa49e : 0x1a1f24,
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

  const wallMat =
    mapId === 'poolrooms'
      ? new THREE.MeshStandardMaterial({
          map: textures.poolTileYellow,
          bumpMap: textures.poolBump,
          bumpScale: 0.05,
          roughness: 0.3,
          metalness: 0.08,
        })
      : mapId === 'abandoned_lab'
        ? new THREE.MeshStandardMaterial({
            map: textures.labWall,
            roughness: 0.72,
            metalness: 0.15,
          })
        : new THREE.MeshStandardMaterial({
            map: textures.concrete,
            bumpMap: textures.concreteBump,
            bumpScale: 0.08,
            roughness: 0.82,
            metalness: 0.14,
          });
  const cabinMat = new THREE.MeshStandardMaterial({
    map: textures.woodPlank,
    roughness: 0.88,
    metalness: 0.04,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: '#25211e',
    roughness: 0.92,
  });
  const pillarMat =
    mapId === 'poolrooms'
      ? new THREE.MeshStandardMaterial({
          map: textures.poolTileWhite,
          bumpMap: textures.poolBump,
          bumpScale: 0.04,
          roughness: 0.28,
        })
      : new THREE.MeshStandardMaterial({
          map: textures.concrete,
          roughness: 0.78,
        });
  const crateMat = new THREE.MeshStandardMaterial({
    map: textures.woodPlank,
    color: 0x998066,
    roughness: 0.86,
  });
  disposables.push(wallMat, cabinMat, roofMat, pillarMat, crateMat);

  for (const box of cfg.baseWalls) {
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
      const tGroup = new THREE.Group();
      tGroup.position.set(box.x, 0, box.z);
      const base = new THREE.Mesh(
        new THREE.CylinderGeometry(1.1, 1.15, 0.45, 16),
        new THREE.MeshStandardMaterial({ map: textures.rustMetal, metalness: 0.7, roughness: 0.5 }),
      );
      base.position.y = 0.225;
      const cap = base.clone();
      cap.position.y = 2.8;
      const glass = new THREE.Mesh(
        new THREE.CylinderGeometry(0.95, 0.95, 2.35, 16),
        new THREE.MeshPhysicalMaterial({
          color: '#347d6c',
          emissive: '#103830',
          emissiveIntensity: 0.9,
          transparent: true,
          opacity: 0.45,
          roughness: 0.12,
          depthWrite: false,
        }),
      );
      glass.position.y = 1.5;
      const core = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.35, 1.7, 10),
        new THREE.MeshStandardMaterial({ color: '#1b2b27', roughness: 0.6 }),
      );
      core.position.y = 1.35;
      const tl = new THREE.PointLight(0x2fb391, 2.4, 8);
      tl.position.set(0, 1.5, 0);
      flickerLights.push({ light: tl, baseIntensity: 2.4, speed: 3.5 + Math.random() * 2 });
      tGroup.add(base, cap, core, glass, tl);
      group.add(tGroup);
      continue;
    }

    const mat =
      box.kind === 'cabin'
        ? cabinMat
        : box.kind === 'pillar'
          ? pillarMat
          : box.kind === 'crate'
            ? crateMat
            : wallMat;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(box.w, box.h, box.d), mat);
    mesh.position.set(box.x, box.y, box.z);
    mesh.castShadow = enableShadows;
    mesh.receiveShadow = true;
    group.add(mesh);
    disposables.push(mesh.geometry);
  }

  // Helper to populate REAL downloaded pine/dead tree GLBs across outdoor maps
  const populateGlbTrees = (positions: { x: number; z: number; s: number; dead: boolean }[]) => {
    void Promise.all([
      spawnGlbInstance('env_pine', { targetHeight: 10.5, castShadow: enableShadows, receiveShadow: true, tintHex: '#25332a' }),
      spawnGlbInstance('env_dead_tree', { targetHeight: 8.5, castShadow: enableShadows, receiveShadow: true, tintHex: '#332e29' }),
    ]).then(([pine, dead]) => {
      if (cancelled) return;
      positions.forEach((p, idx) => {
        const proto = p.dead ? dead : pine;
        if (!proto) return;
        const clone = proto.object.clone(true);
        clone.position.set(p.x, 0, p.z);
        clone.scale.setScalar(p.s);
        clone.rotation.y = (idx * 2.13) % (Math.PI * 2);
        group.add(clone);
      });
    });
  };

  if (mapId === 'dark_forest') {
    const addCabinRoof = (x: number, z: number, w: number, d: number) => {
      const roof = new THREE.Mesh(
        new THREE.ConeGeometry(Math.max(w, d) * 0.78, 2.5, 4),
        roofMat,
      );
      roof.position.set(x, 5.2, z);
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = enableShadows;
      group.add(roof);
      const lampl = new THREE.PointLight(0xd9822b, 3.2, 12);
      lampl.position.set(x, 2.8, z);
      flickerLights.push({ light: lampl, baseIntensity: 3.2, speed: 2.5 });
      group.add(lampl);
    };
    addCabinRoof(-16, 14, 9, 9);
    addCabinRoof(18, -4, 9.5, 9);

    const tunRoof = new THREE.Mesh(
      new THREE.BoxGeometry(9.2, 0.8, 14.5),
      wallMat,
    );
    tunRoof.position.set(0, 4.6, -20);
    tunRoof.receiveShadow = true;
    group.add(tunRoof);

    // Real Gargoyle horror statues flanking the tunnel entrance
    const gL = buildGargoyleStatue(textures, 2.0);
    gL.position.set(-5.6, 0, -12.5);
    const gR = buildGargoyleStatue(textures, 2.0);
    gR.position.set(5.6, 0, -12.5);
    group.add(gL, gR);

    const treePositions: { x: number; z: number; s: number; dead: boolean }[] = [];
    for (let i = 0; i < 68; i++) {
      const angle = (i * 2.39996) % (Math.PI * 2);
      const radius = 14 + ((i * 7.1) % 44);
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      if (Math.abs(x) < 5.5 && z > -42 && z < 38) continue;
      if (x > -22 && x < -10 && z > 8 && z < 20) continue;
      if (x > 11 && x < 24 && z > -10 && z < 2) continue;
      treePositions.push({
        x,
        z,
        s: 0.82 + (i % 5) * 0.12,
        dead: i % 3 === 0,
      });
    }
    populateGlbTrees(treePositions);
  }

  if (mapId === 'abandoned_village') {
    const addHouseRoof = (x: number, z: number) => {
      const roof = new THREE.Mesh(new THREE.ConeGeometry(7.2, 2.8, 4), roofMat);
      roof.position.set(x, 5.7, z);
      roof.rotation.y = Math.PI / 4;
      group.add(roof);
    };
    addHouseRoof(-16, 16);
    addHouseRoof(16, 14);
    addHouseRoof(-17, -16.5);
    addHouseRoof(17, -14.5);

    // Real CC0 Gargoyle statue by the village well
    const wellStatue = buildGargoyleStatue(textures, 1.9);
    wellStatue.position.set(0, 0, 2);
    group.add(wellStatue);

    // Real Streetlight GLBs along central road
    const lampZ = [22, 6, -10, -26];
    void spawnGlbInstance('prop_streetlight', {
      targetHeight: 6.4,
      castShadow: enableShadows,
      receiveShadow: true,
    }).then((proto) => {
      if (cancelled) return;
      lampZ.forEach((lz, i) => {
        const px = i % 2 === 0 ? -5.8 : 5.8;
        if (proto) {
          const clone = proto.object.clone(true);
          clone.position.set(px, 0, lz);
          clone.rotation.y = i % 2 === 0 ? 0 : Math.PI;
          group.add(clone);
        }
        const light = new THREE.PointLight(0xd98a3b, 9.5, 19, 1.5);
        light.position.set(px + (i % 2 === 0 ? 1.2 : -1.2), 5.6, lz);
        flickerLights.push({ light, baseIntensity: 9.5, speed: 1.8 + i * 0.6 });
        group.add(light);
      });
    });

    const ringPositions: { x: number; z: number; s: number; dead: boolean }[] = [];
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      const r = 45 + (i % 3) * 6;
      ringPositions.push({
        x: Math.cos(a) * r,
        z: Math.sin(a) * r,
        s: 0.9 + (i % 4) * 0.14,
        dead: i % 2 === 0,
      });
    }
    populateGlbTrees(ringPositions);
  }

  if (mapId === 'abandoned_lab' || mapId === 'underground_bunker') {
    const tubeGeo = new THREE.BoxGeometry(2.4, 0.1, 0.35);
    const tubePositions = [
      { x: 0, z: 18, col: 0xbfd9e8, int: 6 },
      { x: 0, z: 6, col: 0xff3b2f, int: 5 },
      { x: 0, z: -8, col: 0xd9a159, int: 6 },
      { x: -16, z: 10, col: 0x9ec4c9, int: 5.5 },
      { x: 16, z: 10, col: 0x9ec4c9, int: 5.5 },
      { x: -16, z: -12, col: 0xff3b2f, int: 4.5 },
      { x: 16, z: -12, col: 0xd9a159, int: 5.5 },
    ];
    tubePositions.forEach((tp, idx) => {
      const tube = new THREE.Mesh(
        tubeGeo,
        new THREE.MeshBasicMaterial({ color: tp.col }),
      );
      tube.position.set(tp.x, 4.88, tp.z);
      const pl = new THREE.PointLight(tp.col, tp.int, 16, 1.5);
      pl.position.set(tp.x, 4.4, tp.z);
      flickerLights.push({
        light: pl,
        baseIntensity: tp.int,
        speed: idx % 2 === 0 ? 5.2 : 1.4,
      });
      group.add(tube, pl);
    });
    const pipeMat = new THREE.MeshStandardMaterial({
      map: textures.rustMetal,
      metalness: 0.72,
      roughness: 0.48,
    });
    for (const px of [-3.2, 3.2]) {
      const pipe = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.18, cfg.arenaSize * 1.9, 10),
        pipeMat,
      );
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(px, 4.45, 0);
      group.add(pipe);
    }
    disposables.push(tubeGeo, pipeMat);
  }

  if (mapId === 'poolrooms') {
    const waterGeo = new THREE.PlaneGeometry(cfg.arenaSize * 2.0, cfg.arenaSize * 2.0, 28, 28);
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: '#2c5861',
      roughness: 0.08,
      metalness: 0.15,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      transparent: true,
      opacity: 0.72,
    });
    waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.rotation.x = -Math.PI / 2;
    waterMesh.position.y = cfg.waterLevel ?? 0.28;
    group.add(waterMesh);
    disposables.push(waterGeo, waterMat);

    // Eerie submerged statues along poolroom corridor
    const pStat1 = buildGargoyleStatue(textures, 2.2);
    pStat1.position.set(-7, -0.35, -4);
    const pStat2 = buildGargoyleStatue(textures, 2.2);
    pStat2.position.set(7, -0.35, -4);
    group.add(pStat1, pStat2);

    const skGeo = new THREE.PlaneGeometry(5.5, 5.5);
    const skMat = new THREE.MeshBasicMaterial({ color: '#dbeff2' });
    for (const sz of [18, 2, -14, -26]) {
      const sk = new THREE.Mesh(skGeo, skMat);
      sk.rotation.x = Math.PI / 2;
      sk.position.set(0, 5.95, sz);
      group.add(sk);
      skyLights.push(sk);

      const sl = new THREE.PointLight(0xbbe1e8, 12, 22, 1.4);
      sl.position.set(0, 5.3, sz);
      group.add(sl);
    }
    disposables.push(skGeo, skMat);
  }

  const exitBeacon = new THREE.PointLight(0x52c48c, 4.5, 16);
  exitBeacon.position.set(cfg.exitZone.x, 2.8, cfg.exitZone.z);
  group.add(exitBeacon);

  return {
    group,
    colliders: cfg.baseWalls,
    flickerLights,
    waterMesh,
    skyLights,
    moonLight,
    dispose: () => {
      cancelled = true;
      disposables.forEach((d) => d.dispose());
    },
  };
}
