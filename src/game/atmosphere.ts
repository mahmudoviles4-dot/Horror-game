import * as THREE from 'three';
import { MapId } from '../shared/types';

/**
 * Photorealistic procedural night sky dome with moonlit gradient,
 * glowing full moon corona, twinkling stars, and drifting FBM storm clouds.
 */
export function buildNightSkyDome(mapId: MapId): {
  mesh: THREE.Mesh;
  update: (elapsed: number) => void;
  dispose: () => void;
} {
  const isVillage = mapId === 'abandoned_village';
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTime: { value: 0 },
      uZenith: { value: new THREE.Color(isVillage ? 0x060911 : 0x040912) },
      uHorizon: { value: new THREE.Color(isVillage ? 0x1c2530 : 0x132230) },
      uMoonDir: { value: new THREE.Vector3(0.42, 0.38, -0.82).normalize() },
      uMoonColor: { value: new THREE.Color(isVillage ? 0xdde5ef : 0xcce0f5) },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vDir = normalize(position);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uZenith;
      uniform vec3 uHorizon;
      uniform vec3 uMoonDir;
      uniform vec3 uMoonColor;
      varying vec3 vDir;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
      }
      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p *= 2.06;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 d = normalize(vDir);
        float elev = clamp(d.y, 0.0, 1.0);
        vec3 sky = mix(uHorizon, uZenith, pow(elev, 0.55));

        // Stars
        if (d.y > 0.05) {
          vec2 st = floor(d.xz / (d.y + 0.12) * 140.0);
          float s = hash(st);
          if (s > 0.9945) {
            float twinkle = 0.65 + 0.35 * sin(uTime * 2.2 + s * 200.0);
            sky += vec3(0.75, 0.85, 1.0) * twinkle * smoothstep(0.05, 0.35, d.y) * 0.85;
          }
        }

        // Moon disk + atmospheric Mie glow
        float mDot = max(dot(d, uMoonDir), 0.0);
        float moonDisk = smoothstep(0.9986, 0.9993, mDot);
        float moonHalo = pow(mDot, 22.0) * 0.38 + pow(mDot, 160.0) * 0.65;
        sky += uMoonColor * (moonDisk * 1.45 + moonHalo);

        // Drifting moonlit storm clouds
        if (d.y > 0.02) {
          vec2 uv = d.xz / (d.y + 0.18) * 1.65 + vec2(uTime * 0.008, uTime * 0.004);
          float cl = fbm(uv);
          float cloudMask = smoothstep(0.42, 0.78, cl) * smoothstep(0.02, 0.24, d.y);
          vec3 cloudCol = mix(vec3(0.04, 0.06, 0.09), uMoonColor * 0.36, pow(mDot, 3.0) * 0.9 + 0.12);
          sky = mix(sky, cloudCol, cloudMask * 0.72);
        }

        // Ground horizon mist fade
        float mist = smoothstep(0.18, -0.05, d.y);
        sky = mix(sky, uHorizon * 0.78, mist);

        gl_FragColor = vec4(sky, 1.0);
      }
    `,
  });

  const geo = new THREE.SphereGeometry(135, 32, 20);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;

  return {
    mesh,
    update: (elapsed: number) => {
      mat.uniforms.uTime.value = elapsed;
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}

/**
 * Volumetric additive light cone attached to the player's flashlight so
 * the beam visibly cuts through dense night fog and airborne dust.
 */
export function buildVolumetricBeam(): {
  mesh: THREE.Mesh;
  setIntensity: (val: number) => void;
  update: (elapsed: number) => void;
  dispose: () => void;
} {
  const geo = new THREE.ConeGeometry(2.35, 11.5, 24, 1, true);
  // Tip at origin pointing along -Z
  geo.translate(0, -11.5 / 2, 0);
  geo.rotateX(Math.PI / 2);

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 1.0 },
      uColor: { value: new THREE.Color(0xffe7ba) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vUv = uv;
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mvPos.xyz);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform float uIntensity;
      uniform vec3 uColor;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vViewDir;

      void main() {
        // vUv.y == 1 at cone tip, 0 at far open end
        float along = vUv.y;
        float distFade = smoothstep(0.0, 0.72, along) * smoothstep(1.0, 0.88, along);
        float edge = pow(abs(dot(normalize(vNormal), normalize(vViewDir))), 2.2);
        float shimmer = 0.88 + 0.12 * sin(uTime * 1.4 + along * 8.0 + vUv.x * 12.56);
        float alpha = distFade * edge * shimmer * 0.095 * uIntensity;
        gl_FragColor = vec4(uColor * alpha, alpha);
      }
    `,
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(0.28, -0.205, -0.78);
  mesh.frustumCulled = false;

  return {
    mesh,
    setIntensity: (val: number) => {
      mat.uniforms.uIntensity.value = val;
      mesh.visible = val > 0.01;
    },
    update: (elapsed: number) => {
      mat.uniforms.uTime.value = elapsed;
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
    },
  };
}

function makeSoftParticleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.35, 'rgba(220,235,245,0.45)');
  g.addColorStop(1, 'rgba(200,220,235,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.needsUpdate = true;
  return t;
}

/**
 * Floating 3D atmospheric dust motes / mist / ash particles drifting in the air.
 */
export function buildAirParticles(mapId: MapId): {
  points: THREE.Points;
  update: (dt: number, cx: number, cy: number, cz: number) => void;
  dispose: () => void;
} {
  const count = 240;
  const spread = 24;
  const positions = new Float32Array(count * 3);
  const speeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    positions[i * 3 + 0] = (Math.random() - 0.5) * spread;
    positions[i * 3 + 1] = Math.random() * 5.2 + 0.2;
    positions[i * 3 + 2] = (Math.random() - 0.5) * spread;
    speeds[i] = 0.14 + Math.random() * 0.28;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const tex = makeSoftParticleTexture();
  const col =
    mapId === 'underground_bunker'
      ? 0xd4b998
      : mapId === 'poolrooms'
        ? 0xc4e8ee
        : 0xaabfd4;
  const mat = new THREE.PointsMaterial({
    color: col,
    map: tex,
    size: 0.14,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;

  return {
    points,
    update: (dt: number, cx: number, cy: number, cz: number) => {
      points.position.set(cx, Math.max(0, cy - 1.4), cz);
      const arr = geo.attributes.position.array as Float32Array;
      for (let i = 0; i < count; i++) {
        arr[i * 3 + 1] += speeds[i] * dt * 0.45;
        arr[i * 3 + 0] += Math.sin(arr[i * 3 + 1] * 1.3 + i) * dt * 0.18;
        if (arr[i * 3 + 1] > 5.8) arr[i * 3 + 1] = 0.2;
      }
      geo.attributes.position.needsUpdate = true;
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
      tex.dispose();
    },
  };
}

/**
 * Low-lying creeping fog wisps drifting across outdoor horror ground.
 */
export function buildGroundMist(arenaSize: number): {
  group: THREE.Group;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
} {
  const group = new THREE.Group();
  const tex = makeSoftParticleTexture();
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    color: 0x6f8496,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
  });
  const geo = new THREE.PlaneGeometry(18, 18);
  const wisps: { mesh: THREE.Mesh; speed: number; baseX: number }[] = [];

  for (let i = 0; i < 20; i++) {
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    const baseX = (Math.random() - 0.5) * arenaSize * 1.45;
    m.position.set(
      baseX,
      0.18 + (i % 4) * 0.16,
      (Math.random() - 0.5) * arenaSize * 1.45,
    );
    m.scale.setScalar(0.8 + Math.random() * 0.9);
    group.add(m);
    wisps.push({ mesh: m, speed: 0.25 + Math.random() * 0.45, baseX });
  }

  return {
    group,
    update: (_dt: number, elapsed: number) => {
      for (let i = 0; i < wisps.length; i++) {
        const w = wisps[i];
        w.mesh.position.x = w.baseX + Math.sin(elapsed * 0.18 * w.speed + i) * 3.8;
      }
    },
    dispose: () => {
      geo.dispose();
      mat.dispose();
      tex.dispose();
    },
  };
}

/**
 * Cinema-grade horror post-processing shader: subtle 35mm film grain,
 * cool-shadow / warm-highlight grading, edge vignette, and dynamic danger pulse.
 */
export const HorrorPostShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uDanger: { value: 0 },
    uGrain: { value: 0.032 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uDanger;
    uniform float uGrain;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 centered = vUv - 0.5;
      float dist = length(centered);

      // Subtle lens chromatic aberration only near corners or when in danger
      float ca = (0.0008 + uDanger * 0.0032) * dist;
      float r = texture2D(tDiffuse, vUv + centered * ca).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - centered * ca).b;
      vec3 col = vec3(r, g, b);

      // Filmic split-tone: slightly cooler deep shadows, warmer highlights
      float luma = dot(col, vec3(0.299, 0.587, 0.114));
      vec3 shadowTint = vec3(0.92, 0.98, 1.08);
      vec3 highTint = vec3(1.06, 1.0, 0.92);
      col *= mix(shadowTint, highTint, smoothstep(0.15, 0.85, luma));

      // Gentle contrast S-curve
      col = mix(col, col * col * (3.0 - 2.0 * col), 0.18);

      // Animated fine 35mm grain
      float grain = (rand(vUv + fract(uTime * 0.7)) - 0.5) * uGrain;
      col += grain;

      // Vignette + danger crimson heartbeat edge
      float vig = smoothstep(0.32, 0.92, dist);
      col *= (1.0 - vig * 0.42);
      float pulse = 0.5 + 0.5 * sin(uTime * 7.5);
      col.r += vig * uDanger * (0.14 + pulse * 0.16);

      gl_FragColor = vec4(max(col, 0.0), 1.0);
    }
  `,
};
