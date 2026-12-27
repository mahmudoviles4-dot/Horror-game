import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { MAPS } from '../shared/maps';
import {
  ControlSettings,
  DoorState,
  GeneratorState,
  MapId,
  PLAYER_CROUCH_HEIGHT,
  PLAYER_EYE_HEIGHT,
  PLAYER_RADIUS,
  RoomStateSnapshot,
  ScaryEventPayload,
} from '../shared/types';
import { buildVolumetricBeam, HorrorPostShader } from './atmosphere';
import { HorrorAudioEngine } from './audio';
import { preloadAllModels, spawnGlbInstance } from './glbLoader';
import { buildHorrorMap, BuiltMap } from './mapBuilder';
import { disposeRealPbrLibrary, setPbrAnisotropy } from './pbrLibrary';
import {
  buildDoorModel,
  buildDualSwitchPedestal,
  buildGeneratorModel,
  buildMonsterModel,
  buildPlayerRig,
  buildTerminalModel,
  buildWorldItemModel,
  MonsterRig,
  PlayerRig,
} from './models';
import { createProceduralTextures, ProceduralTextureSet } from './textures';

export interface HudSnapshot {
  fps: number;
  interactPrompt: string | null;
  interactAction:
    | null
    | { kind: 'pickup'; id: string; label: string }
    | { kind: 'door'; id: string; label: string; isExit: boolean; locked: boolean }
    | { kind: 'generator'; id: string; label: string; requiresFuse: boolean; fuseInserted: boolean; wireSolved: boolean }
    | { kind: 'terminal'; id: string; label: string }
    | { kind: 'dual_switch'; slot: 1 | 2; label: string }
    | { kind: 'revive'; playerId: string; label: string };
  localX: number;
  localY: number;
  localZ: number;
  localYaw: number;
  localPitch: number;
  battery: number;
  stamina: number;
  flashlightOn: boolean;
  crouching: boolean;
  sprinting: boolean;
  dangerLevel: number;
  noiseLevel: number;
  pointerLocked: boolean;
}

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onSendInput: (payload: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    pitch: number;
    vx: number;
    vz: number;
    crouching: boolean;
    sprinting: boolean;
    flashlightOn: boolean;
    battery: number;
    stamina: number;
    speaking: boolean;
    noiseLevel: number;
  }) => void;
  onFlashlightToggle: (on: boolean) => void;
  onPointerLockChange: (locked: boolean) => void;
}

const _vec3 = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();

function detectSoftwareGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class NightfallEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private textures: ProceduralTextureSet;
  public audio: HorrorAudioEngine;
  private isSoftwareGl: boolean;
  private callbacks: EngineCallbacks;

  private currentMapId: MapId | null = null;
  private builtMap: BuiltMap | null = null;
  private dynamicGroup = new THREE.Group();

  // Post-processing & volumetric beam
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private horrorPass: ShaderPass | null = null;
  private fpBeam: ReturnType<typeof buildVolumetricBeam>;
  private envTex: THREE.Texture | null = null;
  private dangerSmooth = 0;

  // First-person held flashlight & visible feet/hands
  private fpGroup = new THREE.Group();
  private fpFlashlight: THREE.SpotLight;
  private fpFlashTarget = new THREE.Object3D();
  private fpBodyShadow: THREE.Mesh;

  // Synced entity rigs
  private playerRigs = new Map<string, PlayerRig>();
  private monsterRigs = new Map<string, MonsterRig>();
  private itemMeshes = new Map<string, THREE.Group>();
  private doorRigs = new Map<
    string,
    { group: THREE.Group; leafPivot: THREE.Group; indicator: THREE.Mesh; state: DoorState }
  >();
  private genRigs = new Map<
    string,
    { group: THREE.Group; beacon: THREE.Mesh; beaconLight: THREE.PointLight; state: GeneratorState }
  >();
  private termRigs = new Map<string, { group: THREE.Group; screen: THREE.Mesh }>();
  private dualRigs: {
    s1?: { group: THREE.Group; lightMat: THREE.MeshStandardMaterial };
    s2?: { group: THREE.Group; lightMat: THREE.MeshStandardMaterial };
  } = {};

  // Simulation state
  private room: RoomStateSnapshot | null = null;
  private localPlayerId = '';
  private mode: 'menu' | 'playing' = 'menu';
  private settings: ControlSettings;

  // Local player physics
  private px = 0;
  private py = 0;
  private pz = 30;
  private vy = 0;
  private yaw = 0;
  private pitch = 0;
  private grounded = true;
  private crouching = false;
  private sprinting = false;
  private flashlightOn = true;
  private battery = 100;
  private stamina = 100;
  private noiseLevel = 0;
  private stepAccum = 0;
  private bobTime = 0;
  private shakeAmp = 0;
  private isSpeaking = false;

  // Input states (continuous held + edge-triggered)
  private keys = new Set<string>();
  private touchMove = { x: 0, y: 0 };
  private touchSprint = false;
  private draggingLook = false;
  private lastPointer = { x: 0, y: 0 };
  private gyroBaseGamma: number | null = null;

  // Loop timers
  private frameId = 0;
  private lastTime = performance.now();
  private lastNetSend = 0;
  private lastHudSend = 0;
  private fpsFrames = 0;
  private fpsLastTime = performance.now();
  private currentFps = 60;
  private menuAngle = 0;
  private disposed = false;

  constructor(
    container: HTMLElement,
    settings: ControlSettings,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.settings = settings;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();
    this.audio = new HorrorAudioEngine();
    this.audio.setVolume(settings.masterVolume, settings.muted);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && settings.graphics !== 'LOW',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && settings.graphics !== 'LOW';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    setPbrAnisotropy(this.renderer.capabilities.getMaxAnisotropy());
    this.applyGraphicsPreset(settings);

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.renderer.setSize(w, h);
    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();
    // Instant fallback environment while real Poly Haven night HDRI loads
    this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envTex;
    this.scene.environmentIntensity = 0.72;
    new RGBELoader().load(
      '/hdri/night.hdr',
      (hdr) => {
        if (this.disposed) {
          hdr.dispose();
          pmrem.dispose();
          return;
        }
        hdr.mapping = THREE.EquirectangularReflectionMapping;
        const rt = pmrem.fromEquirectangular(hdr);
        this.envTex?.dispose();
        this.envTex = rt.texture;
        this.scene.environment = this.envTex;
        this.scene.environmentIntensity = 1.15;
        hdr.dispose();
        pmrem.dispose();
      },
      undefined,
      () => pmrem.dispose(),
    );

    this.camera = new THREE.PerspectiveCamera(72, w / h, 0.1, 185);
    this.scene.add(this.camera);
    this.scene.add(this.dynamicGroup);

    // Real-time cinema post-processing (Bloom + Filmic Grade + Vignette + 35mm Grain)
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), 0.36, 0.52, 0.78);
      this.composer.addPass(this.bloomPass);
      this.horrorPass = new ShaderPass(HorrorPostShader);
      this.composer.addPass(this.horrorPass);
      this.composer.addPass(new OutputPass());
    }

    this.textures = createProceduralTextures(this.renderer);

    // First-person held hand & realistic warm-LED flashlight with dynamic shadows on HIGH/ULTRA
    this.fpFlashlight = new THREE.SpotLight(0xffeccf, 34, 42, Math.PI / 5.0, 0.65, 1.35);
    this.fpFlashlight.position.set(0.28, -0.22, -0.15);
    this.fpFlashlight.castShadow =
      !this.isSoftwareGl && (settings.graphics === 'HIGH' || settings.graphics === 'ULTRA');
    this.fpFlashlight.shadow.mapSize.width = 1024;
    this.fpFlashlight.shadow.mapSize.height = 1024;
    this.fpFlashlight.shadow.bias = -0.0005;
    this.fpFlashlight.shadow.normalBias = 0.02;
    this.fpFlashTarget.position.set(0.15, -0.1, -12);
    this.camera.add(this.fpFlashlight, this.fpFlashTarget);
    this.fpFlashlight.target = this.fpFlashTarget;

    // Soft volumetric dust cone cutting through night fog
    this.fpBeam = buildVolumetricBeam();
    this.fpGroup.add(this.fpBeam.mesh);

    this.buildFirstPersonViewmodel();
    this.camera.add(this.fpGroup);

    // Grounded legs/feet visible when looking straight down
    this.fpBodyShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.9, 0.9),
      new THREE.MeshBasicMaterial({
        map: this.textures.contactShadow,
        transparent: true,
        depthWrite: false,
        opacity: 0.45,
      }),
    );
    this.fpBodyShadow.rotation.x = -Math.PI / 2;
    this.fpBodyShadow.position.y = 0.03;
    this.scene.add(this.fpBodyShadow);

    void preloadAllModels();
    this.loadMap('dark_forest');
    this.bindEvents();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.lastTime = performance.now();
    this.loop();
  }

  private buildFirstPersonViewmodel() {
    const sleeveMat = new THREE.MeshStandardMaterial({
      color: '#2e3835',
      roughness: 0.85,
    });
    const cuffMat = new THREE.MeshStandardMaterial({
      color: '#1f2624',
      roughness: 0.78,
    });
    const gloveMat = new THREE.MeshStandardMaterial({
      color: '#1a1d20',
      roughness: 0.58,
      metalness: 0.18,
    });

    // Sculpted rounded right forearm & gloved hand (no BoxGeometry bricks!)
    const rightForearm = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.056, 0.34, 8, 14),
      sleeveMat,
    );
    rightForearm.position.set(0.32, -0.3, -0.32);
    rightForearm.rotation.set(Math.PI / 2 - 0.18, 0, -0.18);

    const rightCuff = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.058, 0.06, 14),
      cuffMat,
    );
    rightCuff.position.set(0.285, -0.255, -0.475);
    rightCuff.rotation.set(Math.PI / 2 - 0.14, 0, -0.14);

    const rightHand = new THREE.Mesh(
      new THREE.SphereGeometry(0.068, 14, 12),
      gloveMat,
    );
    rightHand.scale.set(0.95, 0.82, 1.15);
    rightHand.position.set(0.28, -0.23, -0.53);

    const rightThumb = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.02, 0.05, 6, 10),
      gloveMat,
    );
    rightThumb.position.set(0.235, -0.195, -0.555);
    rightThumb.rotation.set(0.55, 0.35, 0.45);

    // Subtle emissive lens disc aligned with flashlight beam
    const lens = new THREE.Mesh(
      new THREE.CircleGeometry(0.042, 16),
      new THREE.MeshBasicMaterial({ color: '#fff3cc' }),
    );
    lens.position.set(0.28, -0.205, -0.76);
    lens.rotation.y = Math.PI;

    // Load real CC0 Flashlight / Torch GLB model into right hand
    void spawnGlbInstance('prop_flashlight', {
      targetMaxDim: 0.38,
      rotX: -Math.PI / 2,
      castShadow: false,
      receiveShadow: false,
    }).then((loaded) => {
      if (!loaded || this.disposed) return;
      loaded.object.position.set(0.28, -0.22, -0.58);
      this.fpGroup.add(loaded.object);
    });

    // Sculpted rounded left forearm faintly visible for natural posture
    const leftForearm = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.052, 0.3, 8, 14),
      sleeveMat,
    );
    leftForearm.position.set(-0.36, -0.37, -0.28);
    leftForearm.rotation.set(Math.PI / 2 - 0.24, 0, 0.24);

    const leftHand = new THREE.Mesh(
      new THREE.SphereGeometry(0.06, 12, 10),
      gloveMat,
    );
    leftHand.scale.set(0.95, 0.8, 1.1);
    leftHand.position.set(-0.315, -0.315, -0.45);

    this.fpGroup.add(
      rightForearm,
      rightCuff,
      rightHand,
      rightThumb,
      lens,
      leftForearm,
      leftHand,
    );
  }

  applyGraphicsPreset(settings: ControlSettings) {
    this.settings = settings;
    this.audio.setVolume(settings.masterVolume, settings.muted);
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      this.renderer.shadowMap.enabled = false;
      return;
    }
    const dprMap: Record<ControlSettings['graphics'], number> = {
      LOW: 0.75,
      MEDIUM: 1.0,
      HIGH: Math.min(window.devicePixelRatio, 1.5),
      ULTRA: Math.min(window.devicePixelRatio, 2.0),
    };
    this.renderer.setPixelRatio(dprMap[settings.graphics] || 1.25);
    this.renderer.shadowMap.enabled = settings.graphics !== 'LOW';
    if (this.fpFlashlight) {
      this.fpFlashlight.castShadow =
        settings.graphics === 'HIGH' || settings.graphics === 'ULTRA';
    }
    if (this.bloomPass) {
      this.bloomPass.enabled = settings.graphics !== 'LOW';
      this.bloomPass.strength = settings.graphics === 'ULTRA' ? 0.42 : 0.32;
    }
  }

  loadMap(mapId: MapId) {
    if (this.currentMapId === mapId && this.builtMap) return;
    if (this.builtMap) {
      this.scene.remove(this.builtMap.group);
      this.builtMap.dispose();
      this.builtMap = null;
    }
    this.clearDynamicRigs();

    this.currentMapId = mapId;
    const cfg = MAPS[mapId];
    this.scene.background = new THREE.Color(cfg.skyColor);
    this.scene.fog = new THREE.FogExp2(cfg.fogColor, cfg.fogDensity);

    const built = buildHorrorMap(
      mapId,
      this.textures,
      !this.isSoftwareGl && this.settings.graphics !== 'LOW',
    );
    this.builtMap = built;
    this.scene.add(built.group);

    const sp = cfg.spawnPoints[0];
    this.px = sp.x;
    this.py = sp.y;
    this.pz = sp.z;
    this.yaw = 0;
    this.pitch = 0;
    this.audio.startAmbience(mapId);
  }

  private clearDynamicRigs() {
    while (this.dynamicGroup.children.length > 0) {
      this.dynamicGroup.remove(this.dynamicGroup.children[0]);
    }
    this.playerRigs.clear();
    this.monsterRigs.clear();
    this.itemMeshes.clear();
    this.doorRigs.clear();
    this.genRigs.clear();
    this.termRigs.clear();
    this.dualRigs = {};
  }

  setMode(mode: 'menu' | 'playing', localPlayerId = '') {
    this.mode = mode;
    if (localPlayerId) this.localPlayerId = localPlayerId;
    this.fpGroup.visible = mode === 'playing';
    this.fpBodyShadow.visible = mode === 'playing';
    if (mode === 'playing' && this.room) {
      const me = this.room.players.find((p) => p.id === this.localPlayerId);
      if (me) {
        this.px = me.x;
        this.py = me.y;
        this.pz = me.z;
        this.yaw = me.yaw;
        this.pitch = me.pitch;
        this.battery = me.battery;
        this.stamina = me.stamina;
        this.flashlightOn = me.flashlightOn;
      }
      this.audio.unlock();
      this.audio.startAmbience(this.room.mapId);
    }
  }

  setSpeaking(speaking: boolean) {
    this.isSpeaking = speaking;
  }

  setTouchMove(x: number, y: number, sprint: boolean) {
    this.touchMove.x = Math.max(-1, Math.min(1, x));
    this.touchMove.y = Math.max(-1, Math.min(1, y));
    this.touchSprint = sprint;
  }

  toggleCrouch() {
    this.crouching = !this.crouching;
  }

  toggleFlashlight() {
    this.flashlightOn = !this.flashlightOn;
    this.audio.playFlashlightClick(this.flashlightOn);
    this.callbacks.onFlashlightToggle(this.flashlightOn);
  }

  jump() {
    if (this.grounded && !this.crouching) {
      this.vy = 5.4;
      this.grounded = false;
      this.noiseLevel = Math.min(1, this.noiseLevel + 0.35);
    }
  }

  requestPointerLock() {
    try {
      this.renderer.domElement.requestPointerLock?.();
    } catch {
      // Fallback drag look always remains active
    }
  }

  exitPointerLock() {
    try {
      if (document.pointerLockElement) {
        document.exitPointerLock?.();
      }
    } catch {
      // Ignore
    }
  }

  handleScaryEvent(ev: ScaryEventPayload) {
    if (ev.kind === 'jumpscare') {
      this.shakeAmp = 0.28;
      if (this.settings.vibration && navigator.vibrate) {
        navigator.vibrate([180, 50, 240]);
      }
    } else if (ev.kind === 'door_bang' || ev.kind === 'scream') {
      this.shakeAmp = Math.max(this.shakeAmp, 0.08);
    }
    if (
      ev.kind === 'scream' ||
      ev.kind === 'whisper' ||
      ev.kind === 'door_bang' ||
      ev.kind === 'blackout' ||
      ev.kind === 'imitator_call' ||
      ev.kind === 'jumpscare'
    ) {
      this.audio.playSpatialScare(ev.kind, ev.x, ev.z, this.px, this.pz, this.yaw);
    }
  }

  applyRoomState(room: RoomStateSnapshot) {
    const mapChanged = this.currentMapId !== room.mapId;
    this.room = room;
    if (mapChanged) {
      this.loadMap(room.mapId);
    }

    // Sync world items
    const activeItems = new Set<string>();
    for (const it of room.items) {
      if (it.picked) continue;
      activeItems.add(it.id);
      if (!this.itemMeshes.has(it.id)) {
        const mesh = buildWorldItemModel(it.kind);
        mesh.position.set(it.x, it.y, it.z);
        this.dynamicGroup.add(mesh);
        this.itemMeshes.set(it.id, mesh);
      }
    }
    for (const [id, mesh] of this.itemMeshes) {
      if (!activeItems.has(id)) {
        this.dynamicGroup.remove(mesh);
        this.itemMeshes.delete(id);
      }
    }

    // Sync doors
    for (const d of room.doors) {
      let rig = this.doorRigs.get(d.id);
      if (!rig) {
        const built = buildDoorModel(d.width, d.height, Boolean(d.isExit), this.textures);
        built.group.position.set(d.x, d.y, d.z);
        built.group.rotation.y = d.rotationY;
        this.dynamicGroup.add(built.group);
        rig = { ...built, state: d };
        this.doorRigs.set(d.id, rig);
      }
      rig.state = d;
      const mat = rig.indicator.material as THREE.MeshStandardMaterial;
      const col = d.locked ? 0xff3a28 : 0x45d68a;
      mat.color.setHex(col);
      mat.emissive.setHex(col);
    }

    // Sync generators
    for (const g of room.generators) {
      let rig = this.genRigs.get(g.id);
      if (!rig) {
        const built = buildGeneratorModel(this.textures, !this.isSoftwareGl);
        built.group.position.set(g.x, g.y, g.z);
        this.dynamicGroup.add(built.group);
        rig = { ...built, state: g };
        this.genRigs.set(g.id, rig);
      }
      rig.state = g;
      const bMat = rig.beacon.material as THREE.MeshStandardMaterial;
      const col = g.running ? 0x45d68a : g.requiresFuse && !g.fuseInserted ? 0xffaa2b : 0xff3a28;
      bMat.color.setHex(col);
      bMat.emissive.setHex(col);
      rig.beaconLight.color.setHex(col);
    }

    // Sync terminals
    for (const t of room.terminals) {
      let rig = this.termRigs.get(t.id);
      if (!rig) {
        const built = buildTerminalModel(this.textures);
        built.group.position.set(t.x, t.y, t.z);
        this.dynamicGroup.add(built.group);
        rig = built;
        this.termRigs.set(t.id, rig);
      }
      const sMat = rig.screen.material as THREE.MeshStandardMaterial;
      sMat.emissive.setHex(t.activated ? 0x45d68a : room.powerOnline ? 0x5ab9ff : 0xd9822b);
    }

    // Sync dual switches
    if (room.dualSwitch) {
      if (!this.dualRigs.s1) {
        const s1 = buildDualSwitchPedestal();
        s1.group.position.set(room.dualSwitch.x1, 0, room.dualSwitch.z1);
        this.dynamicGroup.add(s1.group);
        this.dualRigs.s1 = s1;
      }
      if (!this.dualRigs.s2) {
        const s2 = buildDualSwitchPedestal();
        s2.group.position.set(room.dualSwitch.x2, 0, room.dualSwitch.z2);
        this.dynamicGroup.add(s2.group);
        this.dualRigs.s2 = s2;
      }
      const c1 = room.dualSwitch.completed || room.dualSwitch.active1 ? 0x45d68a : 0xb83227;
      const c2 = room.dualSwitch.completed || room.dualSwitch.active2 ? 0x45d68a : 0xb83227;
      this.dualRigs.s1.lightMat.emissive.setHex(c1);
      this.dualRigs.s2.lightMat.emissive.setHex(c2);
    }

    // Sync remote players
    const activePlayers = new Set<string>();
    for (const p of room.players) {
      if (p.id === this.localPlayerId && this.mode === 'playing') continue;
      if (!p.connected || p.escaped) continue;
      activePlayers.add(p.id);
      if (!this.playerRigs.has(p.id)) {
        const rig = buildPlayerRig(p.characterId, p.nickname, this.textures, !this.isSoftwareGl);
        rig.group.position.set(p.x, p.y, p.z);
        this.dynamicGroup.add(rig.group);
        this.playerRigs.set(p.id, rig);
      }
    }
    for (const [id, rig] of this.playerRigs) {
      if (!activePlayers.has(id)) {
        this.dynamicGroup.remove(rig.group);
        this.playerRigs.delete(id);
      }
    }

    // Sync monsters
    const activeMonsters = new Set<string>();
    for (const m of room.monsters) {
      activeMonsters.add(m.id);
      if (!this.monsterRigs.has(m.id)) {
        const rig = buildMonsterModel(m.type, this.textures, !this.isSoftwareGl);
        rig.group.position.set(m.x, m.y, m.z);
        this.dynamicGroup.add(rig.group);
        this.monsterRigs.set(m.id, rig);
      }
    }
    for (const [id, rig] of this.monsterRigs) {
      if (!activeMonsters.has(id)) {
        this.dynamicGroup.remove(rig.group);
        this.monsterRigs.delete(id);
      }
    }
  }

  private resolveCollisions(nx: number, nz: number): { x: number; z: number } {
    const cfg = MAPS[this.currentMapId || 'dark_forest'];
    const lim = cfg.arenaSize - 1.0;
    let x = Math.max(-lim, Math.min(lim, nx));
    let z = Math.max(-lim, Math.min(lim, nz));

    const pushOut = (bx: number, bz: number, bw: number, bd: number) => {
      const halfW = bw / 2 + PLAYER_RADIUS;
      const halfD = bd / 2 + PLAYER_RADIUS;
      const dx = x - bx;
      const dz = z - bz;
      if (Math.abs(dx) < halfW && Math.abs(dz) < halfD) {
        const ox = halfW - Math.abs(dx);
        const oz = halfD - Math.abs(dz);
        if (ox < oz) {
          x += dx >= 0 ? ox : -ox;
        } else {
          z += dz >= 0 ? oz : -oz;
        }
      }
    };

    if (this.builtMap) {
      for (const w of this.builtMap.colliders) {
        pushOut(w.x, w.z, w.w, w.d);
      }
    }
    // Closed door collisions
    if (this.room) {
      for (const d of this.room.doors) {
        if (!d.open) {
          const rot = Math.abs(Math.sin(d.rotationY)) > 0.5;
          pushOut(d.x, d.z, rot ? 0.5 : d.width, rot ? d.width : 0.5);
        }
      }
    }
    return { x, z };
  }

  private computeNearestInteract(): {
    prompt: string | null;
    action: HudSnapshot['interactAction'];
  } {
    if (!this.room || this.mode !== 'playing') return { prompt: null, action: null };

    // Downed teammate revive priority
    for (const p of this.room.players) {
      if (p.id !== this.localPlayerId && p.downed) {
        const d = Math.hypot(p.x - this.px, p.z - this.pz);
        if (d < 3.4) {
          return {
            prompt: `${p.nickname}ni qutqarish [E]`,
            action: { kind: 'revive', playerId: p.id, label: p.nickname },
          };
        }
      }
    }

    // Items
    for (const it of this.room.items) {
      if (it.picked) continue;
      if (Math.hypot(it.x - this.px, it.z - this.pz) < 3.2) {
        return {
          prompt: `Olish: ${it.label} [E]`,
          action: { kind: 'pickup', id: it.id, label: it.label },
        };
      }
    }

    // Generators
    for (const g of this.room.generators) {
      if (g.running) continue;
      if (Math.hypot(g.x - this.px, g.z - this.pz) < 3.8) {
        const label =
          g.requiresFuse && !g.fuseInserted
            ? `${g.label}: Sig‘im (Fuse) o‘rnating`
            : !g.wireSolved
              ? `${g.label}: Simlarni ulang`
              : `${g.label}: Ta’mirlang (${Math.round(g.progress)}%)`;
        return {
          prompt: `${label} [E]`,
          action: {
            kind: 'generator',
            id: g.id,
            label: g.label,
            requiresFuse: g.requiresFuse,
            fuseInserted: g.fuseInserted,
            wireSolved: g.wireSolved,
          },
        };
      }
    }

    // Terminals
    for (const t of this.room.terminals) {
      if (t.activated) continue;
      if (Math.hypot(t.x - this.px, t.z - this.pz) < 3.6) {
        return {
          prompt: `${t.label}: Ishga tushirish [E]`,
          action: { kind: 'terminal', id: t.id, label: t.label },
        };
      }
    }

    // Dual switches
    if (this.room.dualSwitch && !this.room.dualSwitch.completed) {
      const ds = this.room.dualSwitch;
      if (Math.hypot(ds.x1 - this.px, ds.z1 - this.pz) < 3.5) {
        return {
          prompt: 'Sinxron Tugma #1 bosish [E]',
          action: { kind: 'dual_switch', slot: 1, label: 'Tugma #1' },
        };
      }
      if (Math.hypot(ds.x2 - this.px, ds.z2 - this.pz) < 3.5) {
        return {
          prompt: 'Sinxron Tugma #2 bosish [E]',
          action: { kind: 'dual_switch', slot: 2, label: 'Tugma #2' },
        };
      }
    }

    // Doors
    for (const dr of this.room.doors) {
      if (Math.hypot(dr.x - this.px, dr.z - this.pz) < 4.0) {
        const text = dr.isExit && dr.locked
          ? `Chiqish kodi kiriting: ${dr.label} [E]`
          : dr.locked
            ? `Qulflangan: ${dr.label} [E]`
            : dr.open
              ? `Yopish: ${dr.label} [E]`
              : `Ochish: ${dr.label} [E]`;
        return {
          prompt: text,
          action: {
            kind: 'door',
            id: dr.id,
            label: dr.label,
            isExit: Boolean(dr.isExit),
            locked: dr.locked,
          },
        };
      }
    }

    return { prompt: null, action: null };
  }

  private bindEvents() {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    window.addEventListener('deviceorientation', this.handleGyro);
    document.addEventListener('pointerlockchange', this.handlePointerLock);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
  }

  private handleResize = () => {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer?.setSize(w, h);
    this.bloomPass?.setSize(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    this.keys.add(e.code);
    if (this.mode === 'playing') {
      if (e.code === 'KeyF') this.toggleFlashlight();
      if (e.code === 'KeyC' || e.code === 'ControlLeft') this.toggleCrouch();
      if (e.code === 'Space') {
        e.preventDefault();
        this.jump();
      }
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handleBlur = () => {
    this.keys.clear();
    this.touchMove.x = 0;
    this.touchMove.y = 0;
    this.draggingLook = false;
  };

  private handlePointerLock = () => {
    this.callbacks.onPointerLockChange(
      document.pointerLockElement === this.renderer.domElement,
    );
  };

  private handlePointerDown = (e: PointerEvent) => {
    if (this.mode !== 'playing') return;
    this.audio.unlock();
    this.draggingLook = true;
    this.lastPointer.x = e.clientX;
    this.lastPointer.y = e.clientY;
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (this.mode !== 'playing') return;
    const sens = 0.0028 * this.settings.sensitivity;
    const inv = this.settings.invertY ? -1 : 1;

    if (document.pointerLockElement === this.renderer.domElement) {
      this.yaw -= e.movementX * sens;
      this.pitch = THREE.MathUtils.clamp(this.pitch - e.movementY * sens * inv, -1.35, 1.35);
    } else if (this.draggingLook) {
      const dx = e.clientX - this.lastPointer.x;
      const dy = e.clientY - this.lastPointer.y;
      this.lastPointer.x = e.clientX;
      this.lastPointer.y = e.clientY;
      this.yaw -= dx * sens * 1.45;
      this.pitch = THREE.MathUtils.clamp(this.pitch - dy * sens * 1.45 * inv, -1.35, 1.35);
    }
  };

  private handlePointerUp = () => {
    this.draggingLook = false;
  };

  private handleGyro = (e: DeviceOrientationEvent) => {
    if (this.mode !== 'playing' || !this.settings.gyroscope || e.gamma == null) return;
    if (this.gyroBaseGamma === null) {
      this.gyroBaseGamma = e.gamma;
      return;
    }
    const delta = e.gamma - this.gyroBaseGamma;
    this.gyroBaseGamma = e.gamma;
    this.yaw -= THREE.MathUtils.degToRad(delta * 0.45 * this.settings.sensitivity);
  };

  public applyLookDelta(dx: number, dy: number) {
    const sens = 0.0042 * this.settings.sensitivity;
    const inv = this.settings.invertY ? -1 : 1;
    this.yaw -= dx * sens;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * sens * inv, -1.35, 1.35);
  }

  private afterDraw(cb: () => void) {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private loop = () => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    const dt = Math.min(rawDt, 0.05);
    this.lastTime = now;

    // FPS measurement
    this.fpsFrames++;
    if (now - this.fpsLastTime >= 500) {
      this.currentFps = Math.round((this.fpsFrames * 1000) / (now - this.fpsLastTime));
      this.fpsFrames = 0;
      this.fpsLastTime = now;
    }

    this.updateScene(dt, now);
    if (this.composer && this.settings.graphics !== 'LOW') {
      if (this.horrorPass) {
        this.horrorPass.uniforms.uTime.value = now * 0.001;
        this.horrorPass.uniforms.uDanger.value = this.dangerSmooth;
      }
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.loop);
    } else {
      this.frameId = requestAnimationFrame(this.loop);
    }
  };

  private updateScene(dt: number, nowMs: number) {
    const t = nowMs * 0.001;

    // Animate flickering lights & blackout state
    const isBlackout = Boolean(this.room && this.room.blackoutTimer > 0);
    if (this.builtMap) {
      for (const fl of this.builtMap.flickerLights) {
        const wave = Math.sin(t * fl.speed * 2.1) * Math.sin(t * fl.speed * 5.7);
        const flicker = wave > 0.78 ? 0.18 : 1.0;
        fl.light.intensity = isBlackout
          ? fl.baseIntensity * 0.08
          : fl.baseIntensity * flicker;
      }
      // Subtle animated water ripples & shimmer in Poolrooms
      if (this.builtMap.waterMesh) {
        this.builtMap.waterMesh.position.y =
          (MAPS.poolrooms.waterLevel ?? 0.28) + Math.sin(t * 1.4) * 0.018;
      }
      if (this.builtMap.waterNormal) {
        this.builtMap.waterNormal.offset.x = (t * 0.035) % 1;
        this.builtMap.waterNormal.offset.y = (t * 0.022) % 1;
      }
      this.builtMap.skyDome?.update(t);
      this.builtMap.groundMist?.update(dt, t);
      this.builtMap.airParticles.update(
        dt,
        this.camera.position.x,
        this.camera.position.y,
        this.camera.position.z,
      );
    }
    this.fpBeam.update(t);

    // Gently float world collectibles
    for (const [, mesh] of this.itemMeshes) {
      mesh.rotation.y += dt * 0.9;
      mesh.position.y = 0.28 + Math.sin(t * 2.4 + mesh.position.x) * 0.06;
    }

    // Smoothly swing doors
    for (const [, rig] of this.doorRigs) {
      const targetRot = rig.state.open ? -Math.PI * 0.52 : 0;
      rig.leafPivot.rotation.y = THREE.MathUtils.damp(
        rig.leafPivot.rotation.y,
        targetRot,
        7,
        dt,
      );
    }

    if (this.mode === 'menu') {
      // Atmospheric slow live-world camera pan over the selected horror map
      this.menuAngle += dt * 0.14;
      const r = this.currentMapId === 'dark_forest' ? 18 : 13;
      this.camera.position.set(
        Math.sin(this.menuAngle) * r,
        4.6 + Math.sin(this.menuAngle * 2) * 0.6,
        Math.cos(this.menuAngle) * r,
      );
      this.camera.lookAt(0, 1.8, -6);
      return;
    }

    // Playing mode — First Person movement
    const me = this.room?.players.find((p) => p.id === this.localPlayerId);
    const downed = Boolean(me?.downed);
    let moveX = this.touchMove.x;
    let moveZ = this.touchMove.y;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ += 1;
    if (this.settings.autoRun && Math.abs(moveZ) < 0.05) moveZ = -0.8;

    const inputLen = Math.hypot(moveX, moveZ);
    if (inputLen > 1) {
      moveX /= inputLen;
      moveZ /= inputLen;
    }

    const wantsSprint =
      (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchSprint) &&
      inputLen > 0.15 &&
      !this.crouching &&
      this.stamina > 8;
    this.sprinting = wantsSprint && !downed;

    if (this.sprinting) {
      this.stamina = Math.max(0, this.stamina - dt * 22);
    } else {
      this.stamina = Math.min(100, this.stamina + dt * (inputLen > 0.1 ? 8 : 18));
    }

    const speed = downed ? 0.6 : this.sprinting ? 6.6 : this.crouching ? 2.4 : 4.2;
    _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    _vec3.set(0, 0, 0);
    _vec3.addScaledVector(_forward, -moveZ * speed * dt);
    _vec3.addScaledVector(_right, moveX * speed * dt);

    const resolved = this.resolveCollisions(this.px + _vec3.x, this.pz + _vec3.z);
    const vx = dt > 0 ? (resolved.x - this.px) / dt : 0;
    const vz = dt > 0 ? (resolved.z - this.pz) / dt : 0;
    this.px = resolved.x;
    this.pz = resolved.z;

    // Gravity / jump
    if (!this.grounded) {
      this.vy -= 14.5 * dt;
      this.py += this.vy * dt;
      if (this.py <= 0) {
        this.py = 0;
        this.vy = 0;
        this.grounded = true;
      }
    }

    // Head bob & footsteps
    const hSpeed = Math.hypot(vx, vz);
    if (hSpeed > 0.5 && this.grounded) {
      this.bobTime += dt * (this.sprinting ? 12.5 : this.crouching ? 5.2 : 8.5);
      this.stepAccum += hSpeed * dt;
      this.noiseLevel = Math.min(
        1,
        Math.max(this.noiseLevel, this.sprinting ? 0.92 : this.crouching ? 0.18 : 0.48),
      );
      if (this.stepAccum > (this.sprinting ? 2.4 : 2.1)) {
        this.stepAccum = 0;
        const surf =
          this.currentMapId === 'poolrooms'
            ? 'water'
            : this.currentMapId === 'dark_forest'
              ? 'dirt'
              : 'concrete';
        this.audio.playFootstep(surf, this.sprinting);
      }
    } else {
      this.noiseLevel = Math.max(0, this.noiseLevel - dt * 1.4);
    }

    // Flashlight battery drain & low-power flicker
    if (this.flashlightOn && this.battery > 0) {
      this.battery = Math.max(0, this.battery - dt * 0.55);
      if (this.battery <= 0) {
        this.flashlightOn = false;
      }
    }
    const lowFlicker =
      this.battery > 0 && this.battery < 18 && Math.sin(t * 28) > 0.6 ? 0.25 : 1;
    const beamFactor = this.flashlightOn && this.battery > 0 ? lowFlicker : 0;
    this.fpFlashlight.intensity = 34 * beamFactor;
    this.fpBeam.setIntensity(beamFactor);

    // Camera transform + shake
    this.shakeAmp = THREE.MathUtils.damp(this.shakeAmp, 0, 7, dt);
    const shakeX = (Math.random() - 0.5) * this.shakeAmp;
    const shakeY = (Math.random() - 0.5) * this.shakeAmp;
    const eyeH = downed ? 0.65 : this.crouching ? PLAYER_CROUCH_HEIGHT : PLAYER_EYE_HEIGHT;
    const bobY = hSpeed > 0.5 && this.grounded ? Math.sin(this.bobTime) * 0.055 : 0;

    this.camera.position.set(this.px + shakeX, this.py + eyeH + bobY + shakeY, this.pz);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
    this.camera.rotation.z =
      hSpeed > 0.5 ? Math.cos(this.bobTime * 0.5) * 0.012 : 0;

    // Subtle flashlight sway
    this.fpGroup.position.set(
      Math.cos(this.bobTime * 0.5) * 0.012,
      Math.abs(Math.sin(this.bobTime)) * -0.015,
      0,
    );
    this.fpBodyShadow.position.set(this.px, 0.03, this.pz);

    // Interpolate remote players
    let dangerLevel = 0;
    if (this.room) {
      for (const p of this.room.players) {
        const rig = this.playerRigs.get(p.id);
        if (!rig) continue;
        rig.group.position.x = THREE.MathUtils.damp(rig.group.position.x, p.x, 12, dt);
        rig.group.position.y = THREE.MathUtils.damp(rig.group.position.y, p.y, 12, dt);
        rig.group.position.z = THREE.MathUtils.damp(rig.group.position.z, p.z, 12, dt);
        rig.group.rotation.y = p.yaw + Math.PI;
        rig.flashlightLight.intensity = p.flashlightOn && p.battery > 0 ? 16 : 0;
        (rig.speakingRing.material as THREE.MeshBasicMaterial).opacity = p.speaking ? 0.75 : 0;

        const pSpd = Math.hypot(p.vx, p.vz);
        rig.updateAnim(dt, pSpd, p.sprinting);
      }

      // Interpolate monsters & compute danger/heartbeat
      for (const m of this.room.monsters) {
        const rig = this.monsterRigs.get(m.id);
        if (!rig) continue;
        rig.group.position.x = THREE.MathUtils.damp(rig.group.position.x, m.x, 9, dt);
        rig.group.position.z = THREE.MathUtils.damp(rig.group.position.z, m.z, 9, dt);
        rig.group.rotation.y = m.yaw;

        rig.updateAnim(dt, t, m.aiState);

        const dist = Math.hypot(m.x - this.px, m.z - this.pz);
        const localDanger = Math.max(0, 1 - dist / 20);
        if (localDanger > dangerLevel) dangerLevel = localDanger;
      }
    }

    this.dangerSmooth = THREE.MathUtils.damp(this.dangerSmooth, dangerLevel, 5, dt);
    this.audio.updateHeartbeat(dangerLevel, nowMs);

    // Network position sync (12 Hz)
    if (nowMs - this.lastNetSend >= 82) {
      this.lastNetSend = nowMs;
      this.callbacks.onSendInput({
        x: this.px,
        y: this.py,
        z: this.pz,
        yaw: this.yaw,
        pitch: this.pitch,
        vx,
        vz,
        crouching: this.crouching,
        sprinting: this.sprinting,
        flashlightOn: this.flashlightOn,
        battery: this.battery,
        stamina: this.stamina,
        speaking: this.isSpeaking,
        noiseLevel: this.noiseLevel,
      });
    }

    // Throttled HUD updates (10 Hz) so React never causes frame drops
    if (nowMs - this.lastHudSend >= 100) {
      this.lastHudSend = nowMs;
      const interact = this.computeNearestInteract();
      this.callbacks.onHudUpdate({
        fps: this.currentFps,
        interactPrompt: interact.prompt,
        interactAction: interact.action,
        localX: this.px,
        localY: this.py,
        localZ: this.pz,
        localYaw: this.yaw,
        localPitch: this.pitch,
        battery: Math.round(this.battery),
        stamina: Math.round(this.stamina),
        flashlightOn: this.flashlightOn,
        crouching: this.crouching,
        sprinting: this.sprinting,
        dangerLevel,
        noiseLevel: this.noiseLevel,
        pointerLocked: document.pointerLockElement === this.renderer.domElement,
      });
    }
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    window.removeEventListener('deviceorientation', this.handleGyro);
    document.removeEventListener('pointerlockchange', this.handlePointerLock);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    this.exitPointerLock();
    this.fpBeam.dispose();
    if (this.builtMap) this.builtMap.dispose();
    this.envTex?.dispose();
    this.composer?.dispose();
    disposeRealPbrLibrary();
    this.textures.dispose();
    this.audio.dispose();
    this.renderer.dispose();
  }
}
