import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { NavTab } from './TopNav';

interface AmbientBackdrop3DProps {
  activeTab: NavTab;
  isDark: boolean;
}

function detectSoftwareGl(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const renderer = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) ?? '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(renderer);
  } catch {
    return false;
  }
}

function createSoftParticleTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(size / 2, size / 2, 2, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.45)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface ModuleComposition {
  rigOffset: [number, number, number];
  ringTilt: [number, number, number];
  primaryColor: number;
  secondaryColor: number;
  emeraldColor: number;
  coralColor: number;
  waveHueLight: number;
  waveHueDark: number;
}

const MODULE_COMPOSITIONS: Record<NavTab, ModuleComposition> = {
  dashboard: {
    rigOffset: [1.6, 0.2, -1.2],
    ringTilt: [0.45, 0.25, -0.15],
    primaryColor: 0x2563eb,
    secondaryColor: 0x06b6d4,
    emeraldColor: 0x10b981,
    coralColor: 0x8b5cf6,
    waveHueLight: 0xdbeafe,
    waveHueDark: 0x1d4ed8,
  },
  marketplace: {
    rigOffset: [-1.8, 0.4, -0.8],
    ringTilt: [0.65, -0.45, 0.25],
    primaryColor: 0x06b6d4,
    secondaryColor: 0x8b5cf6,
    emeraldColor: 0x10b981,
    coralColor: 0xf43f5e,
    waveHueLight: 0xe0f2fe,
    waveHueDark: 0x0e7490,
  },
  wallet: {
    rigOffset: [2.1, -0.25, -0.6],
    ringTilt: [0.35, 0.55, 0.1],
    primaryColor: 0x10b981,
    secondaryColor: 0x06b6d4,
    emeraldColor: 0x34d399,
    coralColor: 0x3b82f6,
    waveHueLight: 0xd1fae5,
    waveHueDark: 0x047857,
  },
  sessions: {
    rigOffset: [-1.4, -0.35, -1.0],
    ringTilt: [0.85, 0.15, -0.3],
    primaryColor: 0x3b82f6,
    secondaryColor: 0xa855f7,
    emeraldColor: 0x22d3ee,
    coralColor: 0xfb7185,
    waveHueLight: 0xe0e7ff,
    waveHueDark: 0x4338ca,
  },
  mentor: {
    rigOffset: [1.4, 0.5, -1.0],
    ringTilt: [0.25, -0.5, 0.35],
    primaryColor: 0x8b5cf6,
    secondaryColor: 0x10b981,
    emeraldColor: 0x06b6d4,
    coralColor: 0xec4899,
    waveHueLight: 0xf3e8ff,
    waveHueDark: 0x6d28d9,
  },
};

const _bgLight = new THREE.Color(0xf4f6fc);
const _bgDark = new THREE.Color(0x050816);
const _targetColor = new THREE.Color();
const _targetVec = new THREE.Vector3();

export function AmbientBackdrop3D({ activeTab, isDark }: AmbientBackdrop3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;

  const isDarkRef = useRef(isDark);
  isDarkRef.current = isDark;

  const prefersReducedMotion = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  }, []);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    let isSoftwareGl = false;
    try {
      const probe = document.createElement('canvas');
      const glProbe = probe.getContext('webgl2') || probe.getContext('webgl');
      if (!glProbe) {
        setWebglFailed(true);
        return;
      }
      isSoftwareGl = detectSoftwareGl(glProbe);
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const isCompactViewport = window.innerWidth < 768;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, isCompactViewport ? 1.5 : 2)
    );
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const currentBg = (isDarkRef.current ? _bgDark : _bgLight).clone();
    scene.background = currentBg;
    scene.fog = new THREE.FogExp2(currentBg.getHex(), 0.042);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();

    const camera = new THREE.PerspectiveCamera(
      45,
      Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight),
      0.1,
      60
    );
    camera.position.set(0, 0.6, 11.5);

    // Multi-temperature lighting rig smoothly interpolated on theme switch
    const hemi = new THREE.HemisphereLight(
      isDarkRef.current ? 0xc7d2fe : 0xffffff,
      isDarkRef.current ? 0x0b1120 : 0xcbd5e1,
      isDarkRef.current ? 0.75 : 1.15
    );
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffffff, isDarkRef.current ? 1.65 : 2.1);
    keyLight.position.set(6, 9, 8);
    scene.add(keyLight);

    const cyanRim = new THREE.DirectionalLight(0x22d3ee, isDarkRef.current ? 1.5 : 0.9);
    cyanRim.position.set(-7, 3, -4);
    scene.add(cyanRim);

    const violetRim = new THREE.DirectionalLight(0x8b5cf6, isDarkRef.current ? 1.4 : 0.75);
    violetRim.position.set(7, -4, -3);
    scene.add(violetRim);

    // 1. Undulating 3D Gradient Wave Floor
    const waveSegX = isCompactViewport ? 22 : 34;
    const waveSegZ = isCompactViewport ? 14 : 20;
    const waveGeo = new THREE.PlaneGeometry(28, 16, waveSegX, waveSegZ);
    waveGeo.rotateX(-Math.PI / 2.25);
    const wavePosAttr = waveGeo.attributes.position as THREE.BufferAttribute;
    const baseWaveY = new Float32Array(wavePosAttr.count);
    const baseWaveZ = new Float32Array(wavePosAttr.count);
    for (let i = 0; i < wavePosAttr.count; i++) {
      baseWaveY[i] = wavePosAttr.getY(i);
      baseWaveZ[i] = wavePosAttr.getZ(i);
    }
    const waveMat = new THREE.MeshStandardMaterial({
      color: isDarkRef.current ? 0x1d4ed8 : 0xdbeafe,
      emissive: isDarkRef.current ? 0x0f172a : 0x000000,
      emissiveIntensity: isDarkRef.current ? 0.35 : 0,
      roughness: 0.45,
      metalness: 0.65,
      wireframe: true,
      transparent: true,
      opacity: isDarkRef.current ? 0.22 : 0.26,
    });
    const waveMesh = new THREE.Mesh(waveGeo, waveMat);
    waveMesh.position.set(0, -3.9, -4.5);
    scene.add(waveMesh);

    // 2. Sculptural Composition Group (repositions smoothly per active module)
    const sculptureRig = new THREE.Group();
    scene.add(sculptureRig);

    const silverMat = new THREE.MeshStandardMaterial({
      color: isDarkRef.current ? 0xcbd5e1 : 0xe2e8f0,
      roughness: 0.18,
      metalness: 0.92,
    });

    const ringOuterGeo = new THREE.TorusGeometry(3.35, 0.048, 16, 96);
    const ringOuter = new THREE.Mesh(ringOuterGeo, silverMat);
    sculptureRig.add(ringOuter);

    const ringMidGeo = new THREE.TorusGeometry(2.45, 0.036, 14, 80);
    const ringMidMat = new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x0891b2,
      emissiveIntensity: isDarkRef.current ? 0.55 : 0.15,
      roughness: 0.22,
      metalness: 0.85,
    });
    const ringMid = new THREE.Mesh(ringMidGeo, ringMidMat);
    ringMid.rotation.set(Math.PI / 3, 0.5, 0);
    sculptureRig.add(ringMid);

    const ringEmeraldGeo = new THREE.TorusGeometry(1.75, 0.028, 12, 64);
    const ringEmeraldMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: isDarkRef.current ? 0.45 : 0.12,
      roughness: 0.25,
      metalness: 0.82,
    });
    const ringEmerald = new THREE.Mesh(ringEmeraldGeo, ringEmeraldMat);
    ringEmerald.rotation.set(-Math.PI / 4, 0.8, 0.4);
    sculptureRig.add(ringEmerald);

    // 3. Floating Translucent Glass & Metallic Spheres / Polyhedra
    const glassMat = isSoftwareGl
      ? new THREE.MeshPhysicalMaterial({
          color: 0xc7d2fe,
          roughness: 0.2,
          metalness: 0.15,
          transparent: true,
          opacity: 0.28,
        })
      : new THREE.MeshPhysicalMaterial({
          color: 0xe0e7ff,
          roughness: 0.12,
          metalness: 0.08,
          transmission: 0.62,
          thickness: 0.5,
          ior: 1.45,
          clearcoat: 0.7,
        });

    const accentMatA = new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      emissive: 0x1d4ed8,
      emissiveIntensity: isDarkRef.current ? 0.4 : 0.1,
      roughness: 0.22,
      metalness: 0.78,
    });
    const accentMatB = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xe11d48,
      emissiveIntensity: isDarkRef.current ? 0.35 : 0.08,
      roughness: 0.24,
      metalness: 0.76,
    });

    interface FloaterItem {
      mesh: THREE.Mesh;
      basePos: THREE.Vector3;
      speed: number;
      phase: number;
      amp: number;
    }

    const floaters: FloaterItem[] = [];
    const floaterConfigs: Array<{
      geo: THREE.BufferGeometry;
      mat: THREE.Material;
      pos: [number, number, number];
      speed: number;
      amp: number;
    }> = [
      { geo: new THREE.IcosahedronGeometry(0.68, 0), mat: glassMat, pos: [-4.8, 2.2, -1.8], speed: 0.65, amp: 0.35 },
      { geo: new THREE.SphereGeometry(0.52, 28, 28), mat: glassMat, pos: [4.6, -1.9, -1.5], speed: 0.55, amp: 0.4 },
      { geo: new THREE.OctahedronGeometry(0.46, 0), mat: accentMatA, pos: [-4.2, -2.1, -2.5], speed: 0.8, amp: 0.3 },
      { geo: new THREE.DodecahedronGeometry(0.42, 0), mat: accentMatB, pos: [4.9, 2.3, -2.6], speed: 0.7, amp: 0.32 },
      { geo: new THREE.SphereGeometry(0.32, 24, 24), mat: silverMat, pos: [0.4, 3.1, -3.2], speed: 0.6, amp: 0.28 },
      { geo: new THREE.OctahedronGeometry(0.36, 0), mat: ringEmeraldMat, pos: [-2.1, 3.0, -2.9], speed: 0.75, amp: 0.26 },
    ];

    floaterConfigs.forEach((cfg, idx) => {
      const mesh = new THREE.Mesh(cfg.geo, cfg.mat);
      mesh.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
      scene.add(mesh);
      floaters.push({
        mesh,
        basePos: new THREE.Vector3(...cfg.pos),
        speed: cfg.speed,
        phase: idx * 1.15,
        amp: cfg.amp,
      });
    });

    // 4. Atmospheric Glowing Particles & Light Trails
    const particleTex = createSoftParticleTexture();
    const particleCount = isCompactViewport ? 65 : 115;
    const pPositions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      pPositions[i * 3] = (Math.random() - 0.5) * 20;
      pPositions[i * 3 + 1] = (Math.random() - 0.5) * 11;
      pPositions[i * 3 + 2] = (Math.random() - 0.5) * 9 - 2;
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(pPositions, 3));
    const particleMat = new THREE.PointsMaterial({
      map: particleTex,
      color: isDarkRef.current ? 0x67e8f9 : 0x3b82f6,
      size: isCompactViewport ? 0.16 : 0.2,
      transparent: true,
      opacity: isDarkRef.current ? 0.72 : 0.45,
      depthWrite: false,
      blending: isDarkRef.current ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);

    // Subtle light trail spline around viewport depth
    const trailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-8, -2.5, -4),
      new THREE.Vector3(-3, 2.4, -3.2),
      new THREE.Vector3(2.8, -1.6, -2.8),
      new THREE.Vector3(8, 2.2, -4),
    ]);
    const trailGeo = new THREE.TubeGeometry(trailCurve, 64, 0.022, 8, false);
    const trailMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x06b6d4,
      emissiveIntensity: isDarkRef.current ? 0.8 : 0.2,
      transparent: true,
      opacity: isDarkRef.current ? 0.48 : 0.22,
      roughness: 0.2,
      metalness: 0.5,
    });
    const trailMesh = new THREE.Mesh(trailGeo, trailMat);
    scene.add(trailMesh);

    let pointerX = 0;
    let pointerY = 0;
    const onPointerMove = (e: PointerEvent) => {
      if (prefersReducedMotion) return;
      pointerX = THREE.MathUtils.clamp((e.clientX / Math.max(1, window.innerWidth)) * 2 - 1, -1, 1);
      pointerY = THREE.MathUtils.clamp((e.clientY / Math.max(1, window.innerHeight)) * 2 - 1, -1, 1);
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const onResize = () => {
      const w = Math.max(320, window.innerWidth);
      const h = Math.max(320, window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize, { passive: true });

    let pageHidden = document.hidden;
    const onVisibilityChange = () => {
      pageHidden = document.hidden;
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    let contextLost = false;
    const onLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
    };
    const onRestored = () => {
      contextLost = false;
    };
    renderer.domElement.addEventListener('webglcontextlost', onLost);
    renderer.domElement.addEventListener('webglcontextrestored', onRestored);

    let rafId = 0;
    let timerId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsed = 0;

    function afterDraw(cb: () => void) {
      if (!isSoftwareGl) {
        rafId = requestAnimationFrame(cb);
        return;
      }
      const gl2 = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl2.fenceSync === 'function') {
        const sync = gl2.fenceSync(gl2.SYNC_GPU_COMMANDS_COMPLETE, 0);
        if (sync) {
          gl2.flush();
          const poll = () => {
            if (disposed) return;
            const status = gl2.clientWaitSync(sync, 0, 0);
            if (status === gl2.TIMEOUT_EXPIRED) {
              timerId = window.setTimeout(poll, 16);
              return;
            }
            gl2.deleteSync(sync);
            timerId = window.setTimeout(cb, 80);
          };
          timerId = window.setTimeout(poll, 16);
          return;
        }
      }
      timerId = window.setTimeout(cb, 80);
    }

    function tick() {
      if (disposed) return;
      if (pageHidden || contextLost) {
        timerId = window.setTimeout(() => afterDraw(tick), 200);
        return;
      }

      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      if (!prefersReducedMotion) {
        elapsed += dt;
      }

      const dark = isDarkRef.current;
      const comp = MODULE_COMPOSITIONS[activeTabRef.current] ?? MODULE_COMPOSITIONS.dashboard;
      // ~700ms exponential transition speed (tau ≈ 0.22s => 95% settled by ~680ms)
      const themeLerp = 1 - Math.exp(-4.4 * dt);
      const rigScale = window.innerWidth < 768 ? 0.72 : 1;

      // 1. Smoothly transition background & fog for Light Studio <-> Dark Space
      currentBg.lerp(dark ? _bgDark : _bgLight, themeLerp);
      if (scene.background instanceof THREE.Color) {
        scene.background.copy(currentBg);
      }
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.copy(currentBg);
      }

      // 2. Smoothly transition lighting & material palette
      hemi.intensity = THREE.MathUtils.lerp(hemi.intensity, dark ? 0.75 : 1.15, themeLerp);
      keyLight.intensity = THREE.MathUtils.lerp(keyLight.intensity, dark ? 1.65 : 2.1, themeLerp);
      cyanRim.intensity = THREE.MathUtils.lerp(cyanRim.intensity, dark ? 1.5 : 0.9, themeLerp);
      violetRim.intensity = THREE.MathUtils.lerp(violetRim.intensity, dark ? 1.4 : 0.75, themeLerp);

      _targetColor.setHex(dark ? comp.waveHueDark : comp.waveHueLight);
      waveMat.color.lerp(_targetColor, themeLerp);
      waveMat.emissiveIntensity = THREE.MathUtils.lerp(waveMat.emissiveIntensity, dark ? 0.38 : 0.02, themeLerp);
      waveMat.opacity = THREE.MathUtils.lerp(waveMat.opacity, dark ? 0.22 : 0.28, themeLerp);

      _targetColor.setHex(comp.primaryColor);
      accentMatA.color.lerp(_targetColor, themeLerp);
      accentMatA.emissiveIntensity = THREE.MathUtils.lerp(accentMatA.emissiveIntensity, dark ? 0.42 : 0.1, themeLerp);

      _targetColor.setHex(comp.secondaryColor);
      ringMidMat.color.lerp(_targetColor, themeLerp);
      ringMidMat.emissiveIntensity = THREE.MathUtils.lerp(ringMidMat.emissiveIntensity, dark ? 0.55 : 0.15, themeLerp);

      _targetColor.setHex(comp.emeraldColor);
      ringEmeraldMat.color.lerp(_targetColor, themeLerp);
      ringEmeraldMat.emissiveIntensity = THREE.MathUtils.lerp(ringEmeraldMat.emissiveIntensity, dark ? 0.45 : 0.12, themeLerp);

      _targetColor.setHex(comp.coralColor);
      accentMatB.color.lerp(_targetColor, themeLerp);
      accentMatB.emissiveIntensity = THREE.MathUtils.lerp(accentMatB.emissiveIntensity, dark ? 0.35 : 0.08, themeLerp);

      _targetColor.setHex(dark ? 0x67e8f9 : 0x3b82f6);
      particleMat.color.lerp(_targetColor, themeLerp);
      particleMat.opacity = THREE.MathUtils.lerp(particleMat.opacity, dark ? 0.72 : 0.42, themeLerp);
      trailMat.opacity = THREE.MathUtils.lerp(trailMat.opacity, dark ? 0.48 : 0.22, themeLerp);
      trailMat.emissiveIntensity = THREE.MathUtils.lerp(trailMat.emissiveIntensity, dark ? 0.78 : 0.18, themeLerp);

      // 3. Smoothly morph sculpture rig composition per module
      _targetVec.set(
        comp.rigOffset[0] * rigScale + pointerX * 0.35,
        comp.rigOffset[1] - pointerY * 0.25,
        comp.rigOffset[2]
      );
      sculptureRig.position.lerp(_targetVec, 1 - Math.exp(-3.2 * dt));
      sculptureRig.scale.setScalar(THREE.MathUtils.lerp(sculptureRig.scale.x, rigScale, 1 - Math.exp(-3.5 * dt)));

      sculptureRig.rotation.x = THREE.MathUtils.damp(
        sculptureRig.rotation.x,
        comp.ringTilt[0] - pointerY * 0.12,
        3.5,
        dt
      );
      sculptureRig.rotation.y = THREE.MathUtils.damp(
        sculptureRig.rotation.y,
        comp.ringTilt[1] + pointerX * 0.18 + elapsed * 0.08,
        3.5,
        dt
      );

      ringOuter.rotation.z = elapsed * 0.12;
      ringMid.rotation.z = -elapsed * 0.18;
      ringEmerald.rotation.y = elapsed * 0.22;

      // 4. Gently undulate 3D wave surface (zero GC)
      if (!prefersReducedMotion) {
        for (let i = 0; i < wavePosAttr.count; i++) {
          const x = wavePosAttr.getX(i);
          const z = baseWaveZ[i];
          const ripple = Math.sin(x * 0.35 + elapsed * 0.7) * 0.36 + Math.cos(z * 0.45 + elapsed * 0.55) * 0.24;
          wavePosAttr.setY(i, baseWaveY[i] + ripple);
        }
        wavePosAttr.needsUpdate = true;
      }

      // 5. Float geometric satellites & particles
      for (let i = 0; i < floaters.length; i++) {
        const f = floaters[i];
        f.mesh.position.y = f.basePos.y + Math.sin(elapsed * f.speed + f.phase) * f.amp;
        f.mesh.position.x = f.basePos.x * rigScale + pointerX * 0.22;
        f.mesh.rotation.x = elapsed * 0.22 + f.phase;
        f.mesh.rotation.y = elapsed * 0.3 + f.phase;
      }

      particles.rotation.y = elapsed * 0.025 + pointerX * 0.05;
      particles.rotation.x = -pointerY * 0.04;
      trailMesh.rotation.z = Math.sin(elapsed * 0.2) * 0.06;

      renderer.render(scene, camera);
      afterDraw(tick);
    }

    afterDraw(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      renderer.domElement.removeEventListener('webglcontextlost', onLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onRestored);

      particleTex.dispose();
      envTarget.dispose();
      pmrem.dispose();

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.Points) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material?.dispose();
          }
        }
      });

      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [prefersReducedMotion]);

  if (webglFailed) {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden theme-transition bg-[#f4f6fc] dark:bg-[#050816]"
      >
        <div className="absolute -top-32 left-1/4 h-[460px] w-[460px] rounded-full bg-blue-400/20 blur-[110px] animate-float-slow dark:bg-blue-600/25" />
        <div className="absolute top-1/3 -right-24 h-[420px] w-[420px] rounded-full bg-cyan-400/20 blur-[110px] dark:bg-cyan-500/20" />
        <div className="absolute bottom-0 left-1/3 h-[380px] w-[380px] rounded-full bg-emerald-400/15 blur-[110px] dark:bg-violet-600/20" />
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
    />
  );
}
