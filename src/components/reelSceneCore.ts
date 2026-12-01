import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CatmullRomCurve3,
  ConeGeometry,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  Material,
  Mesh,
  MeshStandardMaterial,
  Path,
  PerspectiveCamera,
  PMREMGenerator,
  PointLight,
  Points,
  Scene,
  ShaderMaterial,
  Shape,
  Sphere,
  Vector3,
  WebGLRenderer
} from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { isFinePointer, prefersReducedMotion } from '../services/motion';

export function mountReelScene(host: HTMLElement): () => void {
  const reduced = prefersReducedMotion();
  const finePointer = isFinePointer();

  const geometries: BufferGeometry[] = [];
  const materials: Material[] = [];
  const trackGeo = <T extends BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const renderer = new WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: 'low-power'
  });
  renderer.setClearColor(0x000000, 0);
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  canvas.style.width = '100%';
  canvas.style.height = '100%';
  canvas.style.display = 'block';
  canvas.style.pointerEvents = 'none';
  host.appendChild(canvas);

  const scene = new Scene();
  const camera = new PerspectiveCamera(36, 1, 0.1, 40);
  camera.position.set(0.25, 0.08, 4.9);
  camera.lookAt(0, -0.05, 0);

  // PMREM RoomEnvironment at 0.55 intensity
  const pmrem = new PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const roomEnv = new RoomEnvironment();
  const envRT = pmrem.fromScene(roomEnv, 0.04);
  roomEnv.dispose();
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.55;

  // Warm projector amber point light + cool sky rim light
  const amberLight = new PointLight(0xf0a04b, 7.5, 16, 1.5);
  amberLight.position.set(2.4, 1.65, 2.6);
  scene.add(amberLight);

  const skyRim = new DirectionalLight(0x86b7de, 1.45);
  skyRim.position.set(-2.8, -1.7, -1.8);
  scene.add(skyRim);

  // ---- Brushed-metal Film Reel ----
  const reelPivot = new Group();
  const baseRotY = -0.34;
  const baseRotX = 0.16;
  reelPivot.position.set(0.32, 0.06, 0);
  reelPivot.rotation.set(baseRotX, baseRotY, 0);
  scene.add(reelPivot);

  const reelSpinGroup = new Group();
  reelPivot.add(reelSpinGroup);

  const outerR = 1.28;
  const flangeShape = new Shape();
  flangeShape.absarc(0, 0, outerR, 0, Math.PI * 2, false);

  const centerHole = new Path();
  centerHole.absarc(0, 0, outerR * 0.19, 0, Math.PI * 2, true);
  flangeShape.holes.push(centerHole);

  const holeRingR = outerR * 0.57;
  const holeR = outerR * 0.22;
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const hx = Math.cos(angle) * holeRingR;
    const hy = Math.sin(angle) * holeRingR;
    const hole = new Path();
    hole.absarc(hx, hy, holeR, 0, Math.PI * 2, true);
    flangeShape.holes.push(hole);
  }

  const flangeGeo = trackGeo(
    new ExtrudeGeometry(flangeShape, {
      depth: 0.036,
      bevelEnabled: true,
      bevelThickness: 0.01,
      bevelSize: 0.01,
      bevelSegments: 2,
      curveSegments: 48
    })
  );
  flangeGeo.center();

  const metalMat = trackMat(
    new MeshStandardMaterial({
      color: 0xc9c1b4,
      metalness: 0.88,
      roughness: 0.28
    })
  );

  const frontFlange = new Mesh(flangeGeo, metalMat);
  frontFlange.position.z = 0.155;
  reelSpinGroup.add(frontFlange);

  const backFlange = new Mesh(flangeGeo, metalMat);
  backFlange.position.z = -0.155;
  reelSpinGroup.add(backFlange);

  const filmSpoolGeo = trackGeo(
    new CylinderGeometry(outerR * 0.84, outerR * 0.84, 0.275, 56, 1)
  );
  filmSpoolGeo.rotateX(Math.PI / 2);
  const filmSpoolMat = trackMat(
    new MeshStandardMaterial({
      color: 0x171310,
      metalness: 0.24,
      roughness: 0.58
    })
  );
  reelSpinGroup.add(new Mesh(filmSpoolGeo, filmSpoolMat));

  const hubGeo = trackGeo(
    new CylinderGeometry(outerR * 0.205, outerR * 0.205, 0.37, 36)
  );
  hubGeo.rotateX(Math.PI / 2);
  const hubMat = trackMat(
    new MeshStandardMaterial({
      color: 0xe6dfd3,
      metalness: 0.95,
      roughness: 0.17
    })
  );
  reelSpinGroup.add(new Mesh(hubGeo, hubMat));

  const spindleGeo = trackGeo(
    new CylinderGeometry(outerR * 0.075, outerR * 0.075, 0.43, 24)
  );
  spindleGeo.rotateX(Math.PI / 2);
  const spindleMat = trackMat(
    new MeshStandardMaterial({
      color: 0x2a241e,
      metalness: 0.7,
      roughness: 0.35
    })
  );
  reelSpinGroup.add(new Mesh(spindleGeo, spindleMat));

  // Curling film ribbon tail
  const ribbonCurve = new CatmullRomCurve3([
    new Vector3(-outerR * 0.82, -0.12, 0),
    new Vector3(-outerR * 0.96, -0.68, 0.08),
    new Vector3(-outerR * 0.74, -1.24, 0.28),
    new Vector3(-outerR * 1.08, -1.72, 0.14),
    new Vector3(-outerR * 1.48, -2.02, -0.08)
  ]);
  const segs = 44;
  const halfWidth = 0.125;
  const ribbonPositions = new Float32Array((segs + 1) * 2 * 3);
  const ribbonIndices: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const pt = ribbonCurve.getPoint(t);
    const twist = t * 0.55;
    const ox = Math.sin(twist) * halfWidth * 0.35;
    const oz = Math.cos(twist) * halfWidth;
    const base = i * 6;
    ribbonPositions[base] = pt.x - ox;
    ribbonPositions[base + 1] = pt.y;
    ribbonPositions[base + 2] = pt.z - oz;
    ribbonPositions[base + 3] = pt.x + ox;
    ribbonPositions[base + 4] = pt.y;
    ribbonPositions[base + 5] = pt.z + oz;
    if (i < segs) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      ribbonIndices.push(a, b, c, b, d, c);
    }
  }
  const ribbonGeo = trackGeo(new BufferGeometry());
  ribbonGeo.setAttribute('position', new BufferAttribute(ribbonPositions, 3));
  ribbonGeo.setIndex(ribbonIndices);
  ribbonGeo.computeVertexNormals();
  const ribbonMat = trackMat(
    new MeshStandardMaterial({
      color: 0x2b1d11,
      metalness: 0.36,
      roughness: 0.32,
      side: DoubleSide
    })
  );
  reelPivot.add(new Mesh(ribbonGeo, ribbonMat));

  // ---- Volumetric Projector Beam ----
  const beamLength = 5.8;
  const beamRadius = 1.65;
  const beamGeo = trackGeo(new ConeGeometry(beamRadius, beamLength, 48, 1, true));
  beamGeo.translate(0, -beamLength / 2, 0);

  const beamUniforms = {
    uTime: { value: 0 }
  };

  const beamMat = trackMat(
    new ShaderMaterial({
      uniforms: beamUniforms,
      transparent: true,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending,
      vertexShader: /* glsl */ `
        varying vec3 vViewNormal;
        varying vec3 vViewPos;
        varying vec2 vUv;
        void main() {
          vUv = uv;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vViewPos = -mvPos.xyz;
          vViewNormal = normalize(normalMatrix * normal);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec3 vViewNormal;
        varying vec3 vViewPos;
        varying vec2 vUv;
        void main() {
          vec3 n = normalize(vViewNormal);
          vec3 v = normalize(vViewPos);
          float edge = pow(clamp(abs(dot(n, v)), 0.0, 1.0), 1.9);
          float along = smoothstep(0.0, 0.88, vUv.y) * smoothstep(1.0, 0.86, vUv.y);
          float fadeLen = pow(vUv.y, 1.25) * smoothstep(0.0, 0.16, vUv.y);
          float shimmer = 0.91 + 0.09 * sin(uTime * 1.15 + vUv.y * 6.0 + vUv.x * 12.566);
          vec3 lampColor = vec3(0.95, 0.64, 0.30);
          float alpha = edge * fadeLen * shimmer * 0.155 * (0.65 + 0.35 * along);
          gl_FragColor = vec4(lampColor * alpha, alpha);
        }
      `
    })
  );

  const beamGroup = new Group();
  beamGroup.position.set(2.35, 1.72, -0.55);
  beamGroup.rotation.z = -0.98;
  beamGroup.rotation.x = 0.18;
  beamGroup.add(new Mesh(beamGeo, beamMat));
  scene.add(beamGroup);

  // ---- ~360 Dust Motes (100% GPU Vertex Shader, Zero Per-Frame CPU Updates) ----
  const particleCount = 360;
  const pSeeds = new Float32Array(particleCount * 3);
  const pPhase = new Float32Array(particleCount);
  const dummyPos = new Float32Array(particleCount * 3);

  for (let i = 0; i < particleCount; i++) {
    pSeeds[i * 3] = Math.random();
    pSeeds[i * 3 + 1] = Math.random() * Math.PI * 2;
    pSeeds[i * 3 + 2] = Math.random();
    pPhase[i] = Math.random() * 100.0;
  }

  const dustGeo = trackGeo(new BufferGeometry());
  dustGeo.setAttribute('position', new BufferAttribute(dummyPos, 3));
  dustGeo.setAttribute('aSeed', new BufferAttribute(pSeeds, 3));
  dustGeo.setAttribute('aPhase', new BufferAttribute(pPhase, 1));
  dustGeo.boundingSphere = new Sphere(new Vector3(0, -beamLength * 0.5, 0), beamLength);

  const dustUniforms = {
    uTime: { value: 0 },
    uPixelRatio: { value: 1 },
    uBeamLength: { value: beamLength },
    uBeamRadius: { value: beamRadius }
  };

  const dustMat = trackMat(
    new ShaderMaterial({
      uniforms: dustUniforms,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec3 aSeed;
        attribute float aPhase;
        uniform float uTime;
        uniform float uPixelRatio;
        uniform float uBeamLength;
        uniform float uBeamRadius;
        varying float vAlpha;
        void main() {
          float tLong = fract(aSeed.z + uTime * (0.018 + 0.014 * fract(aPhase * 0.17)));
          float y = -tLong * uBeamLength;
          float maxR = tLong * uBeamRadius * 0.88;
          float r = sqrt(aSeed.x) * maxR;
          float ang = aSeed.y + sin(uTime * 0.28 + aPhase) * 0.45;
          vec3 localPos = vec3(
            cos(ang) * r + sin(uTime * 0.42 + aPhase * 1.3) * 0.05,
            y + cos(uTime * 0.33 + aPhase) * 0.06,
            sin(ang) * r
          );
          vec4 mvPos = modelViewMatrix * vec4(localPos, 1.0);
          float radialFade = 1.0 - smoothstep(0.45, 1.0, sqrt(aSeed.x));
          float lenFade = smoothstep(0.04, 0.22, tLong) * (1.0 - smoothstep(0.68, 1.0, tLong));
          float twinkle = 0.55 + 0.45 * sin(uTime * 1.6 + aPhase * 3.1);
          vAlpha = radialFade * lenFade * twinkle * 0.55;
          float size = (1.6 + 2.2 * fract(aPhase * 0.37)) * uPixelRatio;
          gl_PointSize = clamp(size * (4.2 / max(1.0, -mvPos.z)), 1.0, 9.0);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: /* glsl */ `
        varying float vAlpha;
        void main() {
          vec2 c = gl_PointCoord - vec2(0.5);
          float d = length(c);
          if (d > 0.5) discard;
          float soft = pow(1.0 - d * 2.0, 1.8);
          vec3 col = vec3(0.98, 0.76, 0.46);
          float a = soft * vAlpha;
          gl_FragColor = vec4(col * a, a);
        }
      `
    })
  );

  const dustPoints = new Points(dustGeo, dustMat);
  dustPoints.frustumCulled = false;
  beamGroup.add(dustPoints);

  // ---- Sizing, DPR Cap, Pause/Resume & Render Loop ----
  let rafId = 0;
  let isRunning = false;
  let isVisibleInViewport = true;
  let lastMs = performance.now();
  let elapsed = 0;
  let targetOffsetY = 0;
  let currentOffsetY = 0;

  const updateSize = () => {
    const w = Math.max(1, host.clientWidth);
    const h = Math.max(1, host.clientHeight);
    const maxDpr = w < 700 ? 1.5 : 2;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    dustUniforms.uPixelRatio.value = dpr;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (reduced) {
      renderer.render(scene, camera);
    }
  };

  updateSize();

  const renderFrame = (nowMs: number) => {
    if (!isRunning) return;
    const dt = Math.min(0.05, Math.max(0, (nowMs - lastMs) / 1000));
    lastMs = nowMs;
    elapsed += dt;

    reelSpinGroup.rotation.z -= dt * 0.22;
    currentOffsetY += (targetOffsetY - currentOffsetY) * Math.min(1, dt * 4.5);
    reelPivot.rotation.y = baseRotY + currentOffsetY;

    beamUniforms.uTime.value = elapsed;
    dustUniforms.uTime.value = elapsed;

    renderer.render(scene, camera);
    rafId = window.requestAnimationFrame(renderFrame);
  };

  const syncLoopState = () => {
    if (reduced) return;
    const shouldRun = !document.hidden && isVisibleInViewport;
    if (shouldRun && !isRunning) {
      isRunning = true;
      lastMs = performance.now();
      rafId = window.requestAnimationFrame(renderFrame);
    } else if (!shouldRun && isRunning) {
      isRunning = false;
      window.cancelAnimationFrame(rafId);
    }
  };

  const resizeObserver = new ResizeObserver(() => {
    updateSize();
  });
  resizeObserver.observe(host);

  let intersectionObserver: IntersectionObserver | null = null;
  if (typeof IntersectionObserver !== 'undefined') {
    intersectionObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          isVisibleInViewport = entry.isIntersecting;
          syncLoopState();
        }
      },
      { threshold: 0.01 }
    );
    intersectionObserver.observe(host);
  }

  const onVisibilityChange = () => {
    syncLoopState();
  };

  const onPointerMove = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    targetOffsetY = Math.max(-0.22, Math.min(0.22, nx * 0.22));
  };

  if (reduced) {
    renderer.render(scene, camera);
  } else {
    document.addEventListener('visibilitychange', onVisibilityChange);
    if (finePointer) {
      window.addEventListener('pointermove', onPointerMove, { passive: true });
    }
    syncLoopState();
  }

  return () => {
    isRunning = false;
    window.cancelAnimationFrame(rafId);
    resizeObserver.disconnect();
    intersectionObserver?.disconnect();
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('pointermove', onPointerMove);

    for (const g of geometries) g.dispose();
    for (const m of materials) m.dispose();
    envRT.dispose();
    pmrem.dispose();
    renderer.dispose();
    try {
      renderer.forceContextLoss();
    } catch {
      // ignore
    }
    if (canvas.parentNode) {
      canvas.parentNode.removeChild(canvas);
    }
  };
}
