import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

interface HeroSculpture3DProps {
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

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const shape = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  shape.moveTo(x + r, y);
  shape.lineTo(x + w - r, y);
  shape.quadraticCurveTo(x + w, y, x + w, y + r);
  shape.lineTo(x + w, y + h - r);
  shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  shape.lineTo(x + r, y + h);
  shape.quadraticCurveTo(x, y + h, x, y + h - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);
  return shape;
}

export function HeroSculpture3D({ isDark }: HeroSculpture3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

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
      const probeCanvas = document.createElement('canvas');
      const glProbe = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
      if (!glProbe) {
        setWebglFailed(true);
        return;
      }
      isSoftwareGl = detectSoftwareGl(glProbe);
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 460, container.clientHeight || 360);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();

    const camera = new THREE.PerspectiveCamera(
      39,
      (container.clientWidth || 460) / (container.clientHeight || 360),
      0.1,
      50
    );
    camera.position.set(0, 0.35, 7.7);

    // Cinematic studio lighting
    const hemi = new THREE.HemisphereLight(0xe0e7ff, 0x0f172a, 0.85);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffffff, 2.4);
    keyLight.position.set(4.5, 6.5, 6);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 20;
    keyLight.shadow.camera.left = -3.6;
    keyLight.shadow.camera.right = 3.6;
    keyLight.shadow.camera.top = 3.6;
    keyLight.shadow.camera.bottom = -3.6;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const violetRim = new THREE.DirectionalLight(0x8b5cf6, 1.9);
    violetRim.position.set(-5, 2.5, -3);
    scene.add(violetRim);

    const cyanFill = new THREE.DirectionalLight(0x22d3ee, 1.35);
    cyanFill.position.set(4, -3, 2);
    scene.add(cyanFill);

    const emeraldRim = new THREE.DirectionalLight(0x10b981, 0.95);
    emeraldRim.position.set(-3, -4, 3);
    scene.add(emeraldRim);

    // Master sculptural rig
    const masterGroup = new THREE.Group();
    scene.add(masterGroup);

    // 1. Layered Frosted Glass Backing Panels (Mako-style spatial UI layers)
    const glassMat = isSoftwareGl
      ? new THREE.MeshPhysicalMaterial({
          color: isDarkRef.current ? 0xc4b5fd : 0xe0f2fe,
          roughness: 0.2,
          metalness: 0.1,
          transparent: true,
          opacity: 0.28,
        })
      : new THREE.MeshPhysicalMaterial({
          color: isDarkRef.current ? 0xe0e7ff : 0xf8fafc,
          roughness: 0.14,
          metalness: 0.05,
          transmission: 0.68,
          thickness: 0.45,
          ior: 1.45,
          clearcoat: 0.6,
        });

    const backPlateGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(2.75, 2.75, 0.36), {
      depth: 0.06,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.025,
      bevelSegments: 3,
    });
    backPlateGeo.center();
    const backPlate = new THREE.Mesh(backPlateGeo, glassMat);
    backPlate.position.set(-0.32, -0.05, -0.75);
    backPlate.rotation.set(0.12, -0.22, 0.08);
    backPlate.receiveShadow = !isSoftwareGl;
    masterGroup.add(backPlate);

    const frontGlassGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(1.5, 0.95, 0.18), {
      depth: 0.04,
      bevelEnabled: true,
      bevelThickness: 0.015,
      bevelSize: 0.015,
      bevelSegments: 2,
    });
    frontGlassGeo.center();
    const frontGlass = new THREE.Mesh(frontGlassGeo, glassMat);
    frontGlass.position.set(1.25, -0.95, 0.85);
    frontGlass.rotation.set(-0.18, -0.32, 0.12);
    masterGroup.add(frontGlass);

    // 2. Central Sculptural SkillSwap Emblem (Twisted electric-blue/violet knot + silver & emerald orbital rings + glowing cyan core)
    const emblemGroup = new THREE.Group();
    masterGroup.add(emblemGroup);

    const knotGeo = new THREE.TorusKnotGeometry(0.74, 0.165, 110, 22, 2, 3);
    const knotMat = new THREE.MeshStandardMaterial({
      color: 0x3b82f6,
      emissive: 0x4c1d95,
      emissiveIntensity: 0.38,
      roughness: 0.2,
      metalness: 0.84,
    });
    const knotMesh = new THREE.Mesh(knotGeo, knotMat);
    knotMesh.castShadow = !isSoftwareGl;
    emblemGroup.add(knotMesh);

    const silverRingGeo = new THREE.TorusGeometry(1.18, 0.045, 18, 84);
    const silverMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.16,
      metalness: 0.94,
    });
    const silverRing = new THREE.Mesh(silverRingGeo, silverMat);
    silverRing.rotation.set(Math.PI / 3, 0.4, 0);
    emblemGroup.add(silverRing);

    const emeraldRingGeo = new THREE.TorusGeometry(1.38, 0.025, 14, 72);
    const emeraldRingMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x059669,
      emissiveIntensity: 0.4,
      roughness: 0.22,
      metalness: 0.85,
    });
    const emeraldRing = new THREE.Mesh(emeraldRingGeo, emeraldRingMat);
    emeraldRing.rotation.set(-Math.PI / 3.2, -0.45, 0.3);
    emblemGroup.add(emeraldRing);

    const coreSphereGeo = new THREE.SphereGeometry(0.32, 32, 32);
    const coreSphereMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x0891b2,
      emissiveIntensity: 0.72,
      roughness: 0.12,
      metalness: 0.35,
    });
    const coreSphere = new THREE.Mesh(coreSphereGeo, coreSphereMat);
    emblemGroup.add(coreSphere);

    // 3. Floating Educational & Creative 3D Objects
    // Object A: Beveled 3D Knowledge Tablet / Book Slab (top-left)
    const bookGroup = new THREE.Group();
    const bookCoverGeo = new THREE.ExtrudeGeometry(createRoundedRectShape(0.86, 1.08, 0.1), {
      depth: 0.14,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 3,
    });
    bookCoverGeo.center();
    const bookMat = new THREE.MeshStandardMaterial({
      color: 0x1e1b4b,
      roughness: 0.3,
      metalness: 0.7,
    });
    const bookCover = new THREE.Mesh(bookCoverGeo, bookMat);
    bookGroup.add(bookCover);

    const screenGeo = new THREE.BoxGeometry(0.62, 0.78, 0.03);
    const screenMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x06b6d4,
      emissiveIntensity: 0.55,
      roughness: 0.15,
      metalness: 0.3,
    });
    const screen = new THREE.Mesh(screenGeo, screenMat);
    screen.position.z = 0.095;
    bookGroup.add(screen);
    bookGroup.position.set(-1.62, 0.96, 0.52);
    bookGroup.rotation.set(0.24, 0.42, -0.18);
    masterGroup.add(bookGroup);

    // Object B: Faceted Polyhedral Code / Math Prism + Coral Accent (top-right)
    const prismGroup = new THREE.Group();
    const prismGeo = new THREE.IcosahedronGeometry(0.46, 0);
    const prismMat = new THREE.MeshStandardMaterial({
      color: 0xc4b5fd,
      emissive: 0x7c3aed,
      emissiveIntensity: 0.25,
      roughness: 0.16,
      metalness: 0.85,
    });
    const prismMesh = new THREE.Mesh(prismGeo, prismMat);
    prismGroup.add(prismMesh);
    const prismHaloGeo = new THREE.TorusGeometry(0.62, 0.022, 12, 48);
    const prismHalo = new THREE.Mesh(prismHaloGeo, silverMat);
    prismHalo.rotation.x = Math.PI / 2.4;
    prismGroup.add(prismHalo);
    const coralGemGeo = new THREE.OctahedronGeometry(0.16, 0);
    const coralGemMat = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xe11d48,
      emissiveIntensity: 0.42,
      roughness: 0.2,
      metalness: 0.75,
    });
    const coralGem = new THREE.Mesh(coralGemGeo, coralGemMat);
    coralGem.position.set(0.56, 0.32, 0.2);
    prismGroup.add(coralGem);
    prismGroup.position.set(1.64, 0.92, 0.15);
    masterGroup.add(prismGroup);

    // Object C: Sculptural Time-Credit Coin Stack (bottom-left)
    const coinGroup = new THREE.Group();
    const coinGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.11, 36);
    const coinMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      roughness: 0.2,
      metalness: 0.86,
    });
    const coinCyanMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      roughness: 0.22,
      metalness: 0.86,
    });
    for (let i = 0; i < 3; i++) {
      const coin = new THREE.Mesh(coinGeo, i === 2 ? silverMat : i === 1 ? coinMat : coinCyanMat);
      coin.position.set(i * 0.06, i * 0.14 - 0.12, 0);
      coin.rotation.z = (i - 1) * 0.05;
      coinGroup.add(coin);
    }
    coinGroup.position.set(-1.48, -1.02, 0.65);
    coinGroup.rotation.set(0.35, 0.25, 0.15);
    masterGroup.add(coinGroup);

    // 4. Atmospheric Floating Knowledge Particles
    const particleCount = 72;
    const positions = new Float32Array(particleCount * 3);
    for (let i = 0; i < particleCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 6.8;
      positions[i * 3 + 1] = (Math.random() - 0.5) * 4.4;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 3.4 - 0.5;
    }
    const particleGeo = new THREE.BufferGeometry();
    particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const particleMat = new THREE.PointsMaterial({
      color: isDarkRef.current ? 0xa5f3fc : 0x6366f1,
      size: 0.05,
      transparent: true,
      opacity: 0.65,
    });
    const particles = new THREE.Points(particleGeo, particleMat);
    scene.add(particles);

    // Mouse parallax (scoped gently to window pointer)
    let pointerX = 0;
    let pointerY = 0;
    const onPointerMove = (e: PointerEvent) => {
      if (prefersReducedMotion) return;
      const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
      pointerX = THREE.MathUtils.clamp(nx, -1, 1);
      pointerY = THREE.MathUtils.clamp(ny, -1, 1);
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    // ResizeObserver
    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(220, Math.floor(entry.contentRect.width));
      const h = Math.max(220, Math.floor(entry.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // Pause when scrolled offscreen so zero GPU budget is wasted
    let isVisible = true;
    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        isVisible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0.05 }
    );
    intersectionObserver.observe(container);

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
      if (!isVisible || contextLost) {
        timerId = window.setTimeout(() => afterDraw(tick), 180);
        return;
      }

      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      if (!prefersReducedMotion) {
        elapsed += dt;
      }

      const dark = isDarkRef.current;
      const themeLerp = 1 - Math.exp(-4.4 * dt);

      // Smoothly animate lighting & glass appearance for White 3D Studio <-> Futuristic 3D Space
      hemi.intensity = THREE.MathUtils.lerp(hemi.intensity, dark ? 0.85 : 1.25, themeLerp);
      violetRim.intensity = THREE.MathUtils.lerp(violetRim.intensity, dark ? 1.9 : 1.05, themeLerp);
      cyanFill.intensity = THREE.MathUtils.lerp(cyanFill.intensity, dark ? 1.35 : 0.95, themeLerp);
      emeraldRim.intensity = THREE.MathUtils.lerp(emeraldRim.intensity, dark ? 0.95 : 0.65, themeLerp);
      knotMat.emissiveIntensity = THREE.MathUtils.lerp(knotMat.emissiveIntensity, dark ? 0.38 : 0.12, themeLerp);
      emeraldRingMat.emissiveIntensity = THREE.MathUtils.lerp(emeraldRingMat.emissiveIntensity, dark ? 0.42 : 0.14, themeLerp);
      particleMat.color.lerp(new THREE.Color(dark ? 0xa5f3fc : 0x2563eb), themeLerp);

      // Gentle mouse parallax + natural floating
      masterGroup.rotation.y = THREE.MathUtils.damp(
        masterGroup.rotation.y,
        pointerX * 0.22 + Math.sin(elapsed * 0.35) * 0.08,
        4.5,
        dt
      );
      masterGroup.rotation.x = THREE.MathUtils.damp(
        masterGroup.rotation.x,
        -pointerY * 0.14,
        4.5,
        dt
      );

      emblemGroup.position.y = Math.sin(elapsed * 1.1) * 0.09;
      knotMesh.rotation.y = elapsed * 0.24;
      knotMesh.rotation.x = Math.sin(elapsed * 0.5) * 0.25;
      silverRing.rotation.z = -elapsed * 0.32;
      emeraldRing.rotation.z = elapsed * 0.22;

      bookGroup.position.y = 0.96 + Math.sin(elapsed * 1.2 + 0.8) * 0.11;
      bookGroup.rotation.y = 0.42 + Math.sin(elapsed * 0.7) * 0.1;

      prismGroup.position.y = 0.92 + Math.sin(elapsed * 1.3 + 2.0) * 0.1;
      prismMesh.rotation.y = elapsed * 0.48;
      prismMesh.rotation.x = elapsed * 0.28;
      coralGem.rotation.y = -elapsed * 0.65;

      coinGroup.position.y = -1.02 + Math.sin(elapsed * 1.15 + 3.4) * 0.09;
      coinGroup.rotation.y = 0.25 + elapsed * 0.25;

      backPlate.position.y = -0.05 + Math.sin(elapsed * 0.9) * 0.05;
      frontGlass.position.y = -0.95 + Math.cos(elapsed * 1.0) * 0.06;

      particles.rotation.y = elapsed * 0.04;

      renderer.render(scene, camera);
      afterDraw(tick);
    }

    afterDraw(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      window.removeEventListener('pointermove', onPointerMove);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onRestored);

      envTarget.dispose();
      pmremGenerator.dispose();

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
      <div className="flex h-[240px] items-center justify-center sm:h-[320px] lg:h-[360px]">
        <div className="relative flex h-48 w-48 items-center justify-center rounded-3xl border border-indigo-400/30 bg-gradient-to-br from-blue-600/20 via-violet-600/20 to-cyan-500/25 shadow-2xl">
          <div className="h-24 w-24 rotate-12 rounded-2xl border border-cyan-300/60 bg-gradient-to-tr from-blue-600 via-emerald-500 to-cyan-400 shadow-lg" />
        </div>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      aria-hidden="true"
      className="h-[240px] w-full select-none sm:h-[320px] lg:h-[360px]"
    />
  );
}
