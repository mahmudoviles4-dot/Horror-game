import * as THREE from 'three';

export interface ProceduralTextureSet {
  forestGround: THREE.CanvasTexture;
  forestBump: THREE.CanvasTexture;
  concrete: THREE.CanvasTexture;
  concreteRough: THREE.CanvasTexture;
  concreteBump: THREE.CanvasTexture;
  labWall: THREE.CanvasTexture;
  rustMetal: THREE.CanvasTexture;
  woodPlank: THREE.CanvasTexture;
  bark: THREE.CanvasTexture;
  poolTileYellow: THREE.CanvasTexture;
  poolTileWhite: THREE.CanvasTexture;
  poolBump: THREE.CanvasTexture;
  cobble: THREE.CanvasTexture;
  hazardStripe: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, anisotropy);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

function drawNoise(
  ctx: CanvasRenderingContext2D,
  size: number,
  amount: number,
  alpha = 0.25,
) {
  for (let i = 0; i < amount; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 1 + Math.random() * 3.5;
    const v = Math.floor(Math.random() * 255);
    ctx.fillStyle = `rgba(${v},${v},${v},${alpha * Math.random()})`;
    ctx.fillRect(x, y, r, r);
  }
}

export function createProceduralTextures(
  renderer: THREE.WebGLRenderer,
): ProceduralTextureSet {
  const aniso = renderer.capabilities.getMaxAnisotropy();
  const sz = 256;

  // Forest ground (mud, moss, fallen pine needles)
  const [fgC, fgCtx] = makeCanvas(sz);
  fgCtx.fillStyle = '#1f261e';
  fgCtx.fillRect(0, 0, sz, sz);
  for (let i = 0; i < 600; i++) {
    const x = Math.random() * sz;
    const y = Math.random() * sz;
    const w = 4 + Math.random() * 14;
    const h = 4 + Math.random() * 14;
    const tone = Math.random();
    fgCtx.fillStyle =
      tone < 0.4 ? 'rgba(28,36,24,0.55)' : tone < 0.75 ? 'rgba(42,35,26,0.48)' : 'rgba(54,60,40,0.38)';
    fgCtx.beginPath();
    fgCtx.ellipse(x, y, w * 0.5, h * 0.35, Math.random() * Math.PI, 0, Math.PI * 2);
    fgCtx.fill();
  }
  // Damp puddle streaks
  fgCtx.fillStyle = 'rgba(18,24,28,0.4)';
  fgCtx.fillRect(40, 80, 90, 26);
  drawNoise(fgCtx, sz, 1400, 0.18);
  const forestGround = finalizeTexture(fgC, true, aniso, 16, 16);

  const [fbC, fbCtx] = makeCanvas(sz);
  fbCtx.fillStyle = '#777';
  fbCtx.fillRect(0, 0, sz, sz);
  drawNoise(fbCtx, sz, 2200, 0.45);
  const forestBump = finalizeTexture(fbC, false, aniso, 16, 16);

  // Cracked damp concrete
  const [ccC, ccCtx] = makeCanvas(sz);
  ccCtx.fillStyle = '#484d52';
  ccCtx.fillRect(0, 0, sz, sz);
  for (let i = 0; i < 180; i++) {
    ccCtx.fillStyle = `rgba(30,33,36,${0.12 + Math.random() * 0.16})`;
    ccCtx.beginPath();
    ccCtx.arc(Math.random() * sz, Math.random() * sz, 6 + Math.random() * 24, 0, Math.PI * 2);
    ccCtx.fill();
  }
  // Expansion joints
  ccCtx.strokeStyle = 'rgba(18,20,22,0.55)';
  ccCtx.lineWidth = 2;
  ccCtx.beginPath();
  ccCtx.moveTo(0, sz / 2);
  ccCtx.lineTo(sz, sz / 2);
  ccCtx.moveTo(sz / 2, 0);
  ccCtx.lineTo(sz / 2, sz);
  ccCtx.stroke();
  // Fine cracks
  ccCtx.strokeStyle = 'rgba(20,22,24,0.6)';
  ccCtx.lineWidth = 1;
  for (let c = 0; c < 6; c++) {
    let cx = Math.random() * sz;
    let cy = Math.random() * sz;
    ccCtx.beginPath();
    ccCtx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (Math.random() - 0.5) * 44;
      cy += (Math.random() - 0.5) * 44;
      ccCtx.lineTo(cx, cy);
    }
    ccCtx.stroke();
  }
  drawNoise(ccCtx, sz, 1500, 0.16);
  const concrete = finalizeTexture(ccC, true, aniso, 6, 6);

  const [crC, crCtx] = makeCanvas(sz);
  crCtx.fillStyle = '#c8c8c8';
  crCtx.fillRect(0, 0, sz, sz);
  // Wet dark puddles -> low roughness
  crCtx.fillStyle = '#383838';
  crCtx.beginPath();
  crCtx.ellipse(90, 110, 58, 36, 0.4, 0, Math.PI * 2);
  crCtx.fill();
  crCtx.beginPath();
  crCtx.ellipse(195, 190, 40, 26, -0.3, 0, Math.PI * 2);
  crCtx.fill();
  drawNoise(crCtx, sz, 1000, 0.2);
  const concreteRough = finalizeTexture(crC, false, aniso, 6, 6);

  const [cbC, cbCtx] = makeCanvas(sz);
  cbCtx.fillStyle = '#808080';
  cbCtx.fillRect(0, 0, sz, sz);
  drawNoise(cbCtx, sz, 1800, 0.35);
  const concreteBump = finalizeTexture(cbC, false, aniso, 6, 6);

  // Peeling lab wall (dirty sterile green-grey with lower dado band)
  const [lwC, lwCtx] = makeCanvas(sz);
  lwCtx.fillStyle = '#6f7775';
  lwCtx.fillRect(0, 0, sz, sz * 0.58);
  lwCtx.fillStyle = '#3b4a4b';
  lwCtx.fillRect(0, sz * 0.58, sz, sz * 0.42);
  lwCtx.fillStyle = '#242b2c';
  lwCtx.fillRect(0, sz * 0.56, sz, 6);
  // Grime drips
  for (let i = 0; i < 36; i++) {
    const gx = Math.random() * sz;
    const gh = 20 + Math.random() * 85;
    lwCtx.fillStyle = 'rgba(28,24,18,0.28)';
    lwCtx.fillRect(gx, 0, 2 + Math.random() * 4, gh);
    lwCtx.fillRect(gx, sz * 0.58, 2 + Math.random() * 4, gh * 0.6);
  }
  // Rust stains
  for (let i = 0; i < 16; i++) {
    lwCtx.fillStyle = 'rgba(96,52,28,0.28)';
    lwCtx.beginPath();
    lwCtx.arc(Math.random() * sz, sz * 0.6 + Math.random() * sz * 0.38, 6 + Math.random() * 14, 0, Math.PI * 2);
    lwCtx.fill();
  }
  drawNoise(lwCtx, sz, 1400, 0.14);
  const labWall = finalizeTexture(lwC, true, aniso, 3, 1);

  // Rusted industrial steel
  const [rmC, rmCtx] = makeCanvas(sz);
  rmCtx.fillStyle = '#363c40';
  rmCtx.fillRect(0, 0, sz, sz);
  for (let i = 0; i < 40; i++) {
    rmCtx.fillStyle = `rgba(112,56,28,${0.18 + Math.random() * 0.35})`;
    rmCtx.beginPath();
    rmCtx.ellipse(
      Math.random() * sz,
      Math.random() * sz,
      10 + Math.random() * 28,
      6 + Math.random() * 18,
      Math.random() * Math.PI,
      0,
      Math.PI * 2,
    );
    rmCtx.fill();
  }
  // Rivets
  for (let r = 16; r < sz; r += 32) {
    rmCtx.fillStyle = 'rgba(20,22,24,0.85)';
    rmCtx.beginPath();
    rmCtx.arc(r, 12, 3, 0, Math.PI * 2);
    rmCtx.arc(r, sz - 12, 3, 0, Math.PI * 2);
    rmCtx.fill();
  }
  drawNoise(rmCtx, sz, 1200, 0.22);
  const rustMetal = finalizeTexture(rmC, true, aniso, 1, 1);

  // Weathered timber planks
  const [wpC, wpCtx] = makeCanvas(sz);
  wpCtx.fillStyle = '#473628';
  wpCtx.fillRect(0, 0, sz, sz);
  const plankH = sz / 6;
  for (let p = 0; p < 6; p++) {
    const shade = 52 + Math.floor(Math.random() * 26);
    wpCtx.fillStyle = `rgb(${shade + 12}, ${shade - 2}, ${shade - 16})`;
    wpCtx.fillRect(0, p * plankH + 1, sz, plankH - 2);
    for (let g = 0; g < 18; g++) {
      wpCtx.fillStyle = 'rgba(20,14,10,0.2)';
      wpCtx.fillRect(0, p * plankH + Math.random() * plankH, sz, 1.5);
    }
    wpCtx.fillStyle = '#140f0a';
    wpCtx.fillRect(0, p * plankH, sz, 2);
  }
  drawNoise(wpCtx, sz, 900, 0.14);
  const woodPlank = finalizeTexture(wpC, true, aniso, 2, 1);

  // Pine bark
  const [bkC, bkCtx] = makeCanvas(sz);
  bkCtx.fillStyle = '#2d231c';
  bkCtx.fillRect(0, 0, sz, sz);
  for (let i = 0; i < 65; i++) {
    const bx = Math.random() * sz;
    bkCtx.fillStyle = i % 2 === 0 ? 'rgba(20,14,10,0.65)' : 'rgba(62,48,38,0.45)';
    bkCtx.fillRect(bx, 0, 3 + Math.random() * 7, sz);
  }
  drawNoise(bkCtx, sz, 1000, 0.25);
  const bark = finalizeTexture(bkC, true, aniso, 1, 3);

  // Poolrooms ceramic tiles (faded mustard yellow)
  const drawTileCanvas = (baseHex: string, altHex: string) => {
    const [tC, tCtx] = makeCanvas(sz);
    tCtx.fillStyle = baseHex;
    tCtx.fillRect(0, 0, sz, sz);
    const cells = 8;
    const step = sz / cells;
    for (let y = 0; y < cells; y++) {
      for (let x = 0; x < cells; x++) {
        tCtx.fillStyle = Math.random() < 0.2 ? altHex : baseHex;
        tCtx.fillRect(x * step + 2, y * step + 2, step - 4, step - 4);
        // Subtle ceramic bevel highlight
        tCtx.fillStyle = 'rgba(255,255,255,0.08)';
        tCtx.fillRect(x * step + 2, y * step + 2, step - 4, 2);
      }
    }
    // Grout lines
    tCtx.strokeStyle = 'rgba(42,46,44,0.65)';
    tCtx.lineWidth = 2;
    for (let i = 0; i <= cells; i++) {
      tCtx.beginPath();
      tCtx.moveTo(i * step, 0);
      tCtx.lineTo(i * step, sz);
      tCtx.moveTo(0, i * step);
      tCtx.lineTo(sz, i * step);
      tCtx.stroke();
    }
    // Waterline grime
    const grad = tCtx.createLinearGradient(0, sz * 0.72, 0, sz);
    grad.addColorStop(0, 'rgba(30,40,34,0)');
    grad.addColorStop(1, 'rgba(30,40,34,0.38)');
    tCtx.fillStyle = grad;
    tCtx.fillRect(0, sz * 0.72, sz, sz * 0.28);
    drawNoise(tCtx, sz, 700, 0.08);
    return tC;
  };

  const poolTileYellow = finalizeTexture(
    drawTileCanvas('#9a8955', '#887846'),
    true,
    aniso,
    3,
    2,
  );
  const poolTileWhite = finalizeTexture(
    drawTileCanvas('#b8c0b8', '#a6b0a8'),
    true,
    aniso,
    3,
    2,
  );
  const [pbC, pbCtx] = makeCanvas(sz);
  pbCtx.fillStyle = '#ddd';
  pbCtx.fillRect(0, 0, sz, sz);
  pbCtx.strokeStyle = '#333';
  pbCtx.lineWidth = 3;
  for (let i = 0; i <= 8; i++) {
    const p = (i * sz) / 8;
    pbCtx.beginPath();
    pbCtx.moveTo(p, 0);
    pbCtx.lineTo(p, sz);
    pbCtx.moveTo(0, p);
    pbCtx.lineTo(sz, p);
    pbCtx.stroke();
  }
  const poolBump = finalizeTexture(pbC, false, aniso, 3, 2);

  // Muddy village cobblestone
  const [cb2C, cb2Ctx] = makeCanvas(sz);
  cb2Ctx.fillStyle = '#2b2824';
  cb2Ctx.fillRect(0, 0, sz, sz);
  const rows = 8;
  const cols = 6;
  const rh = sz / rows;
  const cw = sz / cols;
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : cw * 0.5;
    for (let c = -1; c <= cols; c++) {
      const sh = 62 + Math.floor(Math.random() * 28);
      cb2Ctx.fillStyle = `rgb(${sh}, ${sh - 4}, ${sh - 10})`;
      cb2Ctx.beginPath();
      cb2Ctx.roundRect(c * cw + offset + 3, r * rh + 3, cw - 6, rh - 6, 5);
      cb2Ctx.fill();
    }
  }
  drawNoise(cb2Ctx, sz, 1100, 0.16);
  const cobble = finalizeTexture(cb2C, true, aniso, 12, 12);

  // Hazard stripe
  const [hzC, hzCtx] = makeCanvas(sz);
  hzCtx.fillStyle = '#b98225';
  hzCtx.fillRect(0, 0, sz, sz);
  hzCtx.fillStyle = '#181818';
  for (let x = -sz; x < sz * 2; x += 48) {
    hzCtx.beginPath();
    hzCtx.moveTo(x, 0);
    hzCtx.lineTo(x + 24, 0);
    hzCtx.lineTo(x - sz + 24, sz);
    hzCtx.lineTo(x - sz, sz);
    hzCtx.closePath();
    hzCtx.fill();
  }
  drawNoise(hzCtx, sz, 600, 0.18);
  const hazardStripe = finalizeTexture(hzC, true, aniso, 2, 1);

  // Soft radial contact shadow
  const [csC, csCtx] = makeCanvas(128);
  const rad = csCtx.createRadialGradient(64, 64, 8, 64, 64, 60);
  rad.addColorStop(0, 'rgba(0,0,0,0.68)');
  rad.addColorStop(0.55, 'rgba(0,0,0,0.32)');
  rad.addColorStop(1, 'rgba(0,0,0,0)');
  csCtx.fillStyle = rad;
  csCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(csC);
  contactShadow.needsUpdate = true;

  const all = [
    forestGround,
    forestBump,
    concrete,
    concreteRough,
    concreteBump,
    labWall,
    rustMetal,
    woodPlank,
    bark,
    poolTileYellow,
    poolTileWhite,
    poolBump,
    cobble,
    hazardStripe,
    contactShadow,
  ];

  return {
    forestGround,
    forestBump,
    concrete,
    concreteRough,
    concreteBump,
    labWall,
    rustMetal,
    woodPlank,
    bark,
    poolTileYellow,
    poolTileWhite,
    poolBump,
    cobble,
    hazardStripe,
    contactShadow,
    dispose: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
