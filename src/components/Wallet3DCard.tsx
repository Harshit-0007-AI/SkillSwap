import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Member } from '../types/skillswap';

interface Wallet3DCardProps {
  member: Member;
  balance: number;
  rollNumber: string;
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

function createCardShape(w: number, h: number, r: number): THREE.Shape {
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

function createWalletFaceTexture(
  member: Member,
  balance: number,
  rollNumber: string,
  isDark: boolean,
  maxAnisotropy: number = 1
): THREE.CanvasTexture {
  const width = 1024;
  const height = 640;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Rich midnight-indigo-violet metallic gradient
    const bgGrad = ctx.createLinearGradient(0, 0, width, height);
    if (isDark) {
      bgGrad.addColorStop(0, '#0f172a');
      bgGrad.addColorStop(0.45, '#1e1b4b');
      bgGrad.addColorStop(0.85, '#312e81');
      bgGrad.addColorStop(1, '#0e7490');
    } else {
      bgGrad.addColorStop(0, '#1e1b4b');
      bgGrad.addColorStop(0.55, '#3730a3');
      bgGrad.addColorStop(1, '#0284c7');
    }
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    // Subtle diagonal glass light reflection
    const sheen = ctx.createLinearGradient(0, 0, width * 0.7, height * 0.7);
    sheen.addColorStop(0, 'rgba(255,255,255,0.16)');
    sheen.addColorStop(0.5, 'rgba(196,181,253,0.06)');
    sheen.addColorStop(1, 'rgba(34,211,238,0.12)');
    ctx.fillStyle = sheen;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(width * 0.65, 0);
    ctx.lineTo(width * 0.35, height);
    ctx.lineTo(0, height);
    ctx.closePath();
    ctx.fill();

    // Decorative circuit rings
    ctx.strokeStyle = 'rgba(165, 243, 252, 0.14)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(width - 140, 140, 180, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(width - 140, 140, 115, 0, Math.PI * 2);
    ctx.stroke();

    // Brand label
    ctx.font = '800 34px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('SkillSwap', 64, 92);

    ctx.font = '600 20px "DM Sans", system-ui, sans-serif';
    ctx.fillStyle = '#a5f3fc';
    ctx.fillText('TIME-CREDIT WALLET', 64, 128);

    // Metallic smart chip
    const chipX = 64;
    const chipY = 186;
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.roundRect(chipX, chipY, 94, 68, 12);
    ctx.fill();
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2;
    ctx.strokeRect(chipX + 14, chipY + 14, 66, 40);

    // Live Balance Hero Readout
    ctx.font = '600 22px "DM Sans", system-ui, sans-serif';
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText('AVAILABLE TIME CREDITS', 64, 342);

    ctx.font = '800 92px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(`${balance} CR`, 64, 438);

    // Bottom member & roll number bar
    ctx.font = '600 20px "DM Sans", system-ui, sans-serif';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText('STUDENT HOLDER', 64, 526);
    ctx.fillText('ROLL NUMBER', 620, 526);

    ctx.font = '700 30px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(member.name, 64, 568);

    ctx.font = '700 30px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillStyle = '#67e8f9';
    ctx.fillText(rollNumber, 620, 568);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

export function Wallet3DCard({ member, balance, rollNumber, isDark }: Wallet3DCardProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const propsRef = useRef({ member, balance, rollNumber, isDark });
  propsRef.current = { member, balance, rollNumber, isDark };
  const updateTextureRef = useRef<(() => void) | null>(null);

  const prefersReducedMotion = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  }, []);

  useEffect(() => {
    updateTextureRef.current?.();
  }, [member.id, member.name, balance, rollNumber, isDark]);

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
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 420, container.clientHeight || 260);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();

    const camera = new THREE.PerspectiveCamera(
      34,
      (container.clientWidth || 420) / (container.clientHeight || 260),
      0.1,
      30
    );
    camera.position.set(0, 0.25, 5.4);

    const hemi = new THREE.HemisphereLight(0xe0e7ff, 0x0f172a, 0.9);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(3, 5, 6);
    scene.add(key);
    const cyanRim = new THREE.DirectionalLight(0x22d3ee, 1.3);
    cyanRim.position.set(-4, -2, 3);
    scene.add(cyanRim);

    const cardGroup = new THREE.Group();
    scene.add(cardGroup);

    // Metallic silver extruded bevel body
    const bodyGeo = new THREE.ExtrudeGeometry(createCardShape(3.56, 2.22, 0.18), {
      depth: 0.09,
      bevelEnabled: true,
      bevelThickness: 0.028,
      bevelSize: 0.025,
      bevelSegments: 4,
    });
    bodyGeo.center();
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.22,
      metalness: 0.9,
    });
    const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
    cardGroup.add(bodyMesh);

    const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy() || 1);

    // Front textured face plane slightly proud of metallic body
    const faceGeo = new THREE.PlaneGeometry(3.48, 2.16);
    let faceTex = createWalletFaceTexture(
      propsRef.current.member,
      propsRef.current.balance,
      propsRef.current.rollNumber,
      propsRef.current.isDark,
      maxAnisotropy
    );
    const faceMat = new THREE.MeshStandardMaterial({
      map: faceTex,
      roughness: 0.28,
      metalness: 0.35,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const faceMesh = new THREE.Mesh(faceGeo, faceMat);
    faceMesh.position.z = 0.078;
    cardGroup.add(faceMesh);

    // Orbiting miniature cyan credit torus ring around the card corner
    const orbitRingGeo = new THREE.TorusGeometry(0.36, 0.035, 16, 48);
    const orbitRingMat = new THREE.MeshStandardMaterial({
      color: 0x22d3ee,
      emissive: 0x0891b2,
      emissiveIntensity: 0.65,
      roughness: 0.2,
      metalness: 0.85,
    });
    const orbitRing = new THREE.Mesh(orbitRingGeo, orbitRingMat);
    orbitRing.position.set(1.55, 0.88, 0.18);
    cardGroup.add(orbitRing);

    // Floating metallic emerald & electric-blue time-credit coins
    const coinGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.06, 32);
    const emeraldCoinMat = new THREE.MeshStandardMaterial({
      color: 0x10b981,
      emissive: 0x047857,
      emissiveIntensity: 0.35,
      roughness: 0.18,
      metalness: 0.88,
    });
    const blueCoinMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.35,
      roughness: 0.2,
      metalness: 0.88,
    });
    const emeraldCoin = new THREE.Mesh(coinGeo, emeraldCoinMat);
    emeraldCoin.position.set(-1.68, 0.84, 0.28);
    emeraldCoin.rotation.set(Math.PI / 2.6, 0.4, 0.2);
    cardGroup.add(emeraldCoin);

    const blueCoin = new THREE.Mesh(coinGeo, blueCoinMat);
    blueCoin.scale.setScalar(0.82);
    blueCoin.position.set(-1.42, -0.95, 0.34);
    blueCoin.rotation.set(Math.PI / 2.2, -0.35, 0.3);
    cardGroup.add(blueCoin);

    updateTextureRef.current = () => {
      const nextTex = createWalletFaceTexture(
        propsRef.current.member,
        propsRef.current.balance,
        propsRef.current.rollNumber,
        propsRef.current.isDark,
        maxAnisotropy
      );
      faceMat.map = nextTex;
      faceMat.needsUpdate = true;
      faceTex.dispose();
      faceTex = nextTex;
    };

    let targetRotX = 0.08;
    let targetRotY = -0.18;
    const onPointerMove = (e: PointerEvent) => {
      if (prefersReducedMotion) return;
      const rect = renderer.domElement.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      targetRotY = nx * 0.42;
      targetRotX = ny * 0.26;
    };
    const onPointerLeave = () => {
      targetRotX = 0.08;
      targetRotY = -0.18;
    };
    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerleave', onPointerLeave);

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(220, Math.floor(entry.contentRect.width));
      const h = Math.max(180, Math.floor(entry.contentRect.height));
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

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

      const dark = propsRef.current.isDark;
      const themeLerp = 1 - Math.exp(-4.4 * dt);
      hemi.intensity = THREE.MathUtils.lerp(hemi.intensity, dark ? 0.9 : 1.25, themeLerp);
      cyanRim.intensity = THREE.MathUtils.lerp(cyanRim.intensity, dark ? 1.3 : 0.85, themeLerp);
      emeraldCoinMat.emissiveIntensity = THREE.MathUtils.lerp(
        emeraldCoinMat.emissiveIntensity,
        dark ? 0.38 : 0.12,
        themeLerp
      );

      const idleY = prefersReducedMotion ? 0 : Math.sin(elapsed * 0.9) * 0.08;
      cardGroup.rotation.y = THREE.MathUtils.damp(cardGroup.rotation.y, targetRotY + idleY, 5, dt);
      cardGroup.rotation.x = THREE.MathUtils.damp(cardGroup.rotation.x, targetRotX, 5, dt);
      cardGroup.position.y = prefersReducedMotion ? 0 : Math.sin(elapsed * 1.4) * 0.05;

      orbitRing.rotation.x = elapsed * 0.7;
      orbitRing.rotation.y = elapsed * 0.9;
      emeraldCoin.position.y = 0.84 + Math.sin(elapsed * 1.5) * 0.08;
      emeraldCoin.rotation.z = elapsed * 0.55;
      blueCoin.position.y = -0.95 + Math.cos(elapsed * 1.35) * 0.07;
      blueCoin.rotation.z = -elapsed * 0.65;

      renderer.render(scene, camera);
      afterDraw(tick);
    }

    afterDraw(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('webglcontextlost', onLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onRestored);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();

      faceTex.dispose();
      envTarget.dispose();
      pmrem.dispose();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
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
      <div className="rounded-2xl border border-indigo-400/30 bg-gradient-to-br from-[#0f172a] via-[#1e1b4b] to-[#0e7490] p-6 text-white shadow-2xl">
        <div className="text-xs font-semibold tracking-wider text-cyan-300">
          SKILLSWAP TIME-CREDIT WALLET
        </div>
        <div className="mt-4 font-mono-tabular text-4xl font-extrabold">{balance} CR</div>
        <div className="mt-4 flex items-center justify-between text-xs text-slate-300">
          <span>{member.name}</span>
          <span className="font-mono-tabular text-cyan-300">{rollNumber}</span>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      aria-label={`3D credit wallet card for ${member.name} showing ${balance} credits`}
      className="h-[250px] w-full cursor-grab select-none sm:h-[270px]"
    />
  );
}
