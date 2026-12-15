import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  ChevronDown,
  ChevronUp,
  Compass,
  Eye,
  Focus,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import type { AppState, Member } from '../types/skillswap';
import { getMemberActiveBookings, getMemberBalance } from '../engine/skillswapRules';

interface SkillExchange3DSceneProps {
  state: AppState;
  activeMember: Member;
  isDark: boolean;
  onSwitchMember: (memberId: string) => void;
}

type CameraPreset = 'overview' | 'focus' | 'top';

interface StudentComputedNode {
  member: Member;
  index: number;
  position: THREE.Vector3;
  balance: number;
  activeLearning: number;
  completedCount: number;
  incomingTeaching: number;
  accentHex: number;
  accentCss: string;
}

interface ExchangeArcDescriptor {
  id: string;
  learnerId: string;
  mentorId: string;
  status: 'Booked' | 'Completed';
  creditCost: number;
  offerTitle: string;
  curve: THREE.CatmullRomCurve3;
}

// Module-scoped reusable math objects to guarantee zero GC allocations per frame
const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _targetCameraPos = new THREE.Vector3();
const _targetControlsPos = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _bgLight = new THREE.Color('#eef0fb');
const _bgDark = new THREE.Color('#070b22');
const _currentBg = new THREE.Color('#070b22');
const _colorA = new THREE.Color();

const ORBIT_RADIUS = 4.25;
const MEMBER_ACCENTS: Array<{ hex: number; css: string }> = [
  { hex: 0x06b6d4, css: '#06b6d4' }, // Cyan
  { hex: 0x6366f1, css: '#6366f1' }, // Indigo
  { hex: 0x8b5cf6, css: '#8b5cf6' }, // Electric Violet
  { hex: 0x38bdf8, css: '#38bdf8' }, // Sky Cyan
  { hex: 0xa78bfa, css: '#a78bfa' }, // Soft Lavender
];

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

function createRadialShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(
      size / 2,
      size / 2,
      10,
      size / 2,
      size / 2,
      size / 2
    );
    grad.addColorStop(0, 'rgba(15, 23, 42, 0.34)');
    grad.addColorStop(0.5, 'rgba(15, 23, 42, 0.14)');
    grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createNameplateTexture(
  name: string,
  credits: number,
  isActive: boolean,
  isDark: boolean,
  accentCss: string
): THREE.CanvasTexture {
  const width = 320;
  const height = 96;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    ctx.clearRect(0, 0, width, height);

    const pillX = 14;
    const pillY = 12;
    const pillW = width - 28;
    const pillH = height - 24;
    const radius = 18;

    ctx.beginPath();
    ctx.roundRect(pillX, pillY, pillW, pillH, radius);
    ctx.fillStyle = isActive
      ? isDark
        ? 'rgba(79, 70, 229, 0.94)'
        : 'rgba(67, 56, 202, 0.96)'
      : isDark
      ? 'rgba(13, 19, 48, 0.9)'
      : 'rgba(255, 255, 255, 0.94)';
    ctx.fill();

    ctx.lineWidth = isActive ? 3 : 2;
    ctx.strokeStyle = isActive
      ? '#22d3ee'
      : isDark
      ? 'rgba(165, 180, 252, 0.35)'
      : 'rgba(49, 46, 129, 0.16)';
    ctx.stroke();

    // Accent dot
    ctx.beginPath();
    ctx.arc(42, height / 2, 8, 0, Math.PI * 2);
    ctx.fillStyle = isActive ? '#99f6e4' : accentCss;
    ctx.fill();

    // First name
    const firstName = name.split(' ')[0];
    ctx.font = '700 26px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = isActive
      ? '#ffffff'
      : isDark
      ? '#f8fafc'
      : '#0f172a';
    ctx.fillText(firstName, 64, height / 2);

    // Credit pill label on right
    const crText = `${credits} cr`;
    ctx.font = '700 22px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = 'right';
    ctx.fillStyle = isActive
      ? '#ccfbf1'
      : isDark
      ? '#2dd4bf'
      : '#0f766e';
    ctx.fillText(crText, width - 34, height / 2);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

function buildCoreGroup(isSoftwareGl: boolean): {
  group: THREE.Group;
  outerRing: THREE.Mesh;
  innerRing: THREE.Mesh;
  crystal: THREE.Mesh;
  haloMesh: THREE.InstancedMesh;
} {
  const group = new THREE.Group();
  group.name = 'TimeCreditCore';

  // Stepped Lathe pedestal seated cleanly at y = 0
  const lathePoints = [
    new THREE.Vector2(0, 0),
    new THREE.Vector2(1.42, 0),
    new THREE.Vector2(1.42, 0.1),
    new THREE.Vector2(1.18, 0.16),
    new THREE.Vector2(1.12, 0.3),
    new THREE.Vector2(0.84, 0.38),
    new THREE.Vector2(0.76, 0.52),
    new THREE.Vector2(0.45, 0.58),
    new THREE.Vector2(0, 0.58),
  ];
  const baseGeo = new THREE.LatheGeometry(lathePoints, 48);
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.42,
    metalness: 0.72,
  });
  const baseMesh = new THREE.Mesh(baseGeo, baseMat);
  baseMesh.castShadow = !isSoftwareGl;
  baseMesh.receiveShadow = !isSoftwareGl;
  group.add(baseMesh);

  // Brass/teal trim ring on base
  const collarGeo = new THREE.TorusGeometry(1.13, 0.035, 16, 64);
  collarGeo.rotateX(Math.PI / 2);
  const collarMat = new THREE.MeshStandardMaterial({
    color: 0x14b8a6,
    roughness: 0.25,
    metalness: 0.85,
  });
  const collarMesh = new THREE.Mesh(collarGeo, collarMat);
  collarMesh.position.y = 0.28;
  group.add(collarMesh);

  // Outer gimbal ring
  const outerGeo = new THREE.TorusGeometry(1.1, 0.042, 18, 72);
  const outerMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.22,
    metalness: 0.88,
  });
  const outerRing = new THREE.Mesh(outerGeo, outerMat);
  outerRing.position.y = 1.85;
  outerRing.castShadow = !isSoftwareGl;
  group.add(outerRing);

  // Inner gimbal ring
  const innerGeo = new THREE.TorusGeometry(0.82, 0.034, 16, 64);
  const innerMat = new THREE.MeshStandardMaterial({
    color: 0x10b981,
    roughness: 0.26,
    metalness: 0.82,
    emissive: 0x064e3b,
    emissiveIntensity: 0.35,
  });
  const innerRing = new THREE.Mesh(innerGeo, innerMat);
  innerRing.position.y = 1.85;
  innerRing.rotation.x = Math.PI / 3;
  group.add(innerRing);

  // Faceted center crystal (Physical material, software-GL safe)
  const crystalGeo = new THREE.OctahedronGeometry(0.46, 0);
  const crystalMat = isSoftwareGl
    ? new THREE.MeshPhysicalMaterial({
        color: 0x2dd4bf,
        emissive: 0x0f766e,
        emissiveIntensity: 0.45,
        roughness: 0.15,
        metalness: 0.15,
        transparent: true,
        opacity: 0.82,
      })
    : new THREE.MeshPhysicalMaterial({
        color: 0x5eead4,
        emissive: 0x0f766e,
        emissiveIntensity: 0.35,
        roughness: 0.08,
        metalness: 0.1,
        transmission: 0.55,
        thickness: 0.9,
        ior: 1.48,
      });
  const crystal = new THREE.Mesh(crystalGeo, crystalMat);
  crystal.position.y = 1.85;
  crystal.castShadow = !isSoftwareGl;
  group.add(crystal);

  // Instanced orbiting credit prisms around the core
  const prismGeo = new THREE.OctahedronGeometry(0.065, 0);
  const prismMat = new THREE.MeshStandardMaterial({
    color: 0x99f6e4,
    emissive: 0x14b8a6,
    emissiveIntensity: 0.5,
    roughness: 0.2,
    metalness: 0.8,
  });
  const haloMesh = new THREE.InstancedMesh(prismGeo, prismMat, 16);
  haloMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  group.add(haloMesh);

  return { group, outerRing, innerRing, crystal, haloMesh };
}

interface StudentBeaconHandle {
  memberId: string;
  root: THREE.Group;
  hitTarget: THREE.Mesh;
  gem: THREE.Mesh;
  selectionRing: THREE.Mesh;
  creditColumn: THREE.Mesh;
  sprite: THREE.Sprite;
  spriteMat: THREE.SpriteMaterial;
  lastSpriteSignature: string;
  targetScaleY: number;
}

function buildStudentBeacon(
  node: StudentComputedNode,
  isActive: boolean,
  isDark: boolean,
  isSoftwareGl: boolean
): StudentBeaconHandle {
  const root = new THREE.Group();
  root.name = `StudentNode_${node.member.id}`;
  root.position.copy(node.position);

  // Circular platform base grounded at y = 0
  const plinthGeo = new THREE.CylinderGeometry(0.62, 0.72, 0.14, 32);
  const plinthMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.45,
    metalness: 0.65,
  });
  const plinth = new THREE.Mesh(plinthGeo, plinthMat);
  plinth.position.y = 0.07;
  plinth.castShadow = !isSoftwareGl;
  plinth.receiveShadow = !isSoftwareGl;
  root.add(plinth);

  // Accent rim ring around plinth
  const rimGeo = new THREE.TorusGeometry(0.63, 0.03, 12, 48);
  rimGeo.rotateX(Math.PI / 2);
  const rimMat = new THREE.MeshStandardMaterial({
    color: node.accentHex,
    roughness: 0.25,
    metalness: 0.78,
  });
  const rim = new THREE.Mesh(rimGeo, rimMat);
  rim.position.y = 0.14;
  root.add(rim);

  // Active selection halo ring on floor
  const selGeo = new THREE.RingGeometry(0.76, 0.9, 48);
  selGeo.rotateX(-Math.PI / 2);
  const selMat = new THREE.MeshStandardMaterial({
    color: 0x2dd4bf,
    emissive: 0x14b8a6,
    emissiveIntensity: 0.9,
    roughness: 0.2,
    metalness: 0.3,
    transparent: true,
    opacity: isActive ? 0.92 : 0,
    side: THREE.DoubleSide,
  });
  const selectionRing = new THREE.Mesh(selGeo, selMat);
  selectionRing.position.y = 0.015;
  root.add(selectionRing);

  // Brushed metallic support stem
  const stemGeo = new THREE.CylinderGeometry(0.055, 0.09, 0.65, 16);
  const stemMat = new THREE.MeshStandardMaterial({
    color: 0x94a3b8,
    roughness: 0.25,
    metalness: 0.85,
  });
  const stem = new THREE.Mesh(stemGeo, stemMat);
  stem.position.y = 0.46;
  stem.castShadow = !isSoftwareGl;
  root.add(stem);

  // Faceted student crystal beacon
  const gemGeo = new THREE.IcosahedronGeometry(0.32, 0);
  const gemMat = new THREE.MeshStandardMaterial({
    color: node.accentHex,
    emissive: node.accentHex,
    emissiveIntensity: isActive ? 0.48 : 0.16,
    roughness: 0.18,
    metalness: 0.35,
  });
  const gem = new THREE.Mesh(gemGeo, gemMat);
  gem.position.y = 1.05;
  gem.castShadow = !isSoftwareGl;
  root.add(gem);

  // Live credit balance bar beside the student beacon (pivot at bottom)
  const colGeo = new THREE.BoxGeometry(0.16, 1, 0.16);
  colGeo.translate(0, 0.5, 0);
  const colMat = new THREE.MeshStandardMaterial({
    color: 0x14b8a6,
    emissive: 0x0f766e,
    emissiveIntensity: 0.28,
    roughness: 0.22,
    metalness: 0.65,
  });
  const creditColumn = new THREE.Mesh(colGeo, colMat);
  creditColumn.position.set(0.42, 0.14, 0.15);
  const initialScale = Math.max(0.15, Math.min(1.6, node.balance * 0.085));
  creditColumn.scale.y = initialScale;
  creditColumn.castShadow = !isSoftwareGl;
  root.add(creditColumn);

  // Invisible generous raycast hit cylinder so clicking is effortless
  const hitGeo = new THREE.CylinderGeometry(0.75, 0.75, 1.75, 16);
  const hitMat = new THREE.MeshBasicMaterial({ visible: false });
  const hitTarget = new THREE.Mesh(hitGeo, hitMat);
  hitTarget.position.y = 0.85;
  hitTarget.userData.memberId = node.member.id;
  root.add(hitTarget);

  // High-DPI floating canvas nameplate sprite
  const signature = `${node.member.name}|${node.balance}|${isActive}|${isDark}`;
  const texture = createNameplateTexture(
    node.member.name,
    node.balance,
    isActive,
    isDark,
    node.accentCss
  );
  const spriteMat = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(spriteMat);
  sprite.position.set(0, 1.78, 0);
  sprite.scale.set(1.85, 0.56, 1);
  root.add(sprite);

  return {
    memberId: node.member.id,
    root,
    hitTarget,
    gem,
    selectionRing,
    creditColumn,
    sprite,
    spriteMat,
    lastSpriteSignature: signature,
    targetScaleY: initialScale,
  };
}

export function SkillExchange3DScene({
  state,
  activeMember,
  isDark,
  onSwitchMember,
}: SkillExchange3DSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [hoveredMemberId, setHoveredMemberId] = useState<string | null>(null);
  const [autoOrbit, setAutoOrbit] = useState(true);
  const [dockCollapsed, setDockCollapsed] = useState(false);

  const prefersReducedMotion = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  }, []);

  // Compute deterministic student orbital layout & live exchange arcs from state
  const computedSceneData = useMemo(() => {
    const count = Math.max(1, state.members.length);
    const nodes: StudentComputedNode[] = state.members.map((member, index) => {
      const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
      const position = new THREE.Vector3(
        Math.cos(angle) * ORBIT_RADIUS,
        0,
        Math.sin(angle) * ORBIT_RADIUS
      );
      const balance = getMemberBalance(member.id, state.ledger);
      const activeLearning = getMemberActiveBookings(member.id, state.bookings).length;
      const completedCount = state.bookings.filter(
        (b) =>
          b.status === 'Completed' &&
          (b.learnerId === member.id || b.mentorId === member.id)
      ).length;
      const incomingTeaching = state.bookings.filter(
        (b) => b.mentorId === member.id && b.status === 'Booked'
      ).length;
      const accent = MEMBER_ACCENTS[index % MEMBER_ACCENTS.length];
      return {
        member,
        index,
        position,
        balance,
        activeLearning,
        completedCount,
        incomingTeaching,
        accentHex: accent.hex,
        accentCss: accent.css,
      };
    });

    const nodeById = new Map(nodes.map((n) => [n.member.id, n]));
    const arcs: ExchangeArcDescriptor[] = [];

    state.bookings.forEach((b, idx) => {
      if (b.status === 'Cancelled') return;
      const learner = nodeById.get(b.learnerId);
      const mentor = nodeById.get(b.mentorId);
      if (!learner || !mentor) return;

      const start = learner.position.clone().setY(1.05);
      const end = mentor.position.clone().setY(1.05);
      const mid = start.clone().lerp(end, 0.5);
      // Separate overlapping arcs slightly in height and lateral pull
      const arcHeight = 2.35 + (idx % 4) * 0.34;
      mid.y = arcHeight;
      mid.x *= 0.68;
      mid.z *= 0.68;

      const curve = new THREE.CatmullRomCurve3([start, mid, end]);
      arcs.push({
        id: b.id,
        learnerId: b.learnerId,
        mentorId: b.mentorId,
        status: b.status,
        creditCost: b.creditCost,
        offerTitle: b.offerTitle,
        curve,
      });
    });

    return { nodes, arcs };
  }, [state.members, state.ledger, state.bookings]);

  // Refs synced to latest React props/state so WebGL renderer is never recreated on state changes
  const sceneDataRef = useRef(computedSceneData);
  sceneDataRef.current = computedSceneData;

  const activeMemberIdRef = useRef(activeMember.id);
  activeMemberIdRef.current = activeMember.id;

  const isDarkRef = useRef(isDark);
  isDarkRef.current = isDark;

  const autoOrbitRef = useRef(autoOrbit && !prefersReducedMotion);
  autoOrbitRef.current = autoOrbit && !prefersReducedMotion;

  const onSwitchMemberRef = useRef(onSwitchMember);
  onSwitchMemberRef.current = onSwitchMember;

  // Imperative camera preset trigger ref
  const cameraPresetRequestRef = useRef<{
    preset: CameraPreset;
    nonce: number;
  } | null>(null);

  const rebuildArcsRef = useRef<(() => void) | null>(null);
  const syncBeaconsRef = useRef<(() => void) | null>(null);

  // Trigger lightweight scene updates whenever state or theme changes
  useEffect(() => {
    syncBeaconsRef.current?.();
    rebuildArcsRef.current?.();
  }, [computedSceneData, activeMember.id, isDark]);

  // Mount Three.js scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer;
    try {
      const testCanvas = document.createElement('canvas');
      const glProbe =
        testCanvas.getContext('webgl2') || testCanvas.getContext('webgl');
      if (!glProbe) {
        setWebglFailed(true);
        return;
      }
      const software = detectSoftwareGl(glProbe);
      renderer = new THREE.WebGLRenderer({
        antialias: !software,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const gl = renderer.getContext();
    const isSoftwareGl = detectSoftwareGl(gl);

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 800, container.clientHeight || 420);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    _currentBg.copy(isDarkRef.current ? _bgDark : _bgLight);
    scene.background = _currentBg.clone();
    scene.fog = new THREE.FogExp2(_currentBg.getHex(), 0.032);

    // PMREM Studio Environment for realistic metallic & crystal reflections
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();

    const camera = new THREE.PerspectiveCamera(
      42,
      (container.clientWidth || 800) / (container.clientHeight || 420),
      0.1,
      80
    );
    camera.position.set(0, 5.9, 10.1);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.85, 0);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 5.4;
    controls.maxDistance = 14.5;
    controls.minPolarAngle = 0.22;
    controls.maxPolarAngle = Math.PI / 2 - 0.08;
    controls.autoRotate = !isSoftwareGl && autoOrbitRef.current;
    controls.autoRotateSpeed = 0.55;
    controls.update();

    // Three-point architectural lighting rig
    const hemiLight = new THREE.HemisphereLight(0xf0fdfa, 0x1e293b, 0.72);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfffbeb, 2.2);
    keyLight.position.set(6, 11, 7);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 28;
    keyLight.shadow.camera.left = -7;
    keyLight.shadow.camera.right = 7;
    keyLight.shadow.camera.top = 7;
    keyLight.shadow.camera.bottom = -7;
    keyLight.shadow.bias = -0.0005;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x8b5cf6, 1.15);
    rimLight.position.set(-7, 5, -6);
    scene.add(rimLight);

    // Studio stage & grounding platform at y = 0
    const stageGroup = new THREE.Group();
    scene.add(stageGroup);

    const stageGeo = new THREE.CylinderGeometry(5.6, 5.85, 0.24, 72);
    const stageMat = new THREE.MeshStandardMaterial({
      color: isDarkRef.current ? 0x0b1129 : 0xf8fafc,
      roughness: 0.65,
      metalness: 0.18,
    });
    const stageMesh = new THREE.Mesh(stageGeo, stageMat);
    stageMesh.position.y = -0.12;
    stageMesh.receiveShadow = !isSoftwareGl;
    stageGroup.add(stageMesh);

    const orbitTrackGeo = new THREE.RingGeometry(ORBIT_RADIUS - 0.035, ORBIT_RADIUS + 0.035, 96);
    orbitTrackGeo.rotateX(-Math.PI / 2);
    const orbitTrackMat = new THREE.MeshStandardMaterial({
      color: 0x6366f1,
      roughness: 0.28,
      metalness: 0.78,
      transparent: true,
      opacity: 0.52,
      side: THREE.DoubleSide,
    });
    const orbitTrack = new THREE.Mesh(orbitTrackGeo, orbitTrackMat);
    orbitTrack.position.y = 0.004;
    stageGroup.add(orbitTrack);

    const shadowTex = createRadialShadowTexture();
    const contactPlaneGeo = new THREE.PlaneGeometry(14, 14);
    contactPlaneGeo.rotateX(-Math.PI / 2);
    const contactPlaneMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    });
    const contactPlane = new THREE.Mesh(contactPlaneGeo, contactPlaneMat);
    contactPlane.position.y = 0.002;
    stageGroup.add(contactPlane);

    // Core centerpiece
    const core = buildCoreGroup(isSoftwareGl);
    scene.add(core.group);

    // Student beacons
    const beaconHandles = new Map<string, StudentBeaconHandle>();
    const raycastTargets: THREE.Mesh[] = [];

    sceneDataRef.current.nodes.forEach((node) => {
      const handle = buildStudentBeacon(
        node,
        node.member.id === activeMemberIdRef.current,
        isDarkRef.current,
        isSoftwareGl
      );
      beaconHandles.set(node.member.id, handle);
      raycastTargets.push(handle.hitTarget);
      scene.add(handle.root);
    });

    // Live Exchange Arcs Group + Instanced flowing credit tokens
    const arcsGroup = new THREE.Group();
    scene.add(arcsGroup);

    const arcTokenGeo = new THREE.SphereGeometry(0.075, 12, 12);
    const arcTokenMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0x14b8a6,
      emissiveIntensity: 0.85,
      roughness: 0.15,
      metalness: 0.5,
    });
    const MAX_ARC_TOKENS = 48;
    const arcTokensMesh = new THREE.InstancedMesh(arcTokenGeo, arcTokenMat, MAX_ARC_TOKENS);
    arcTokensMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    arcTokensMesh.count = 0;
    scene.add(arcTokensMesh);

    const activeArcMeshes: Array<{ mesh: THREE.Mesh; geo: THREE.BufferGeometry; mat: THREE.Material }> = [];

    const rebuildArcs = () => {
      activeArcMeshes.forEach(({ mesh, geo, mat }) => {
        arcsGroup.remove(mesh);
        geo.dispose();
        mat.dispose();
      });
      activeArcMeshes.length = 0;

      const arcs = sceneDataRef.current.arcs;
      arcs.forEach((arc) => {
        const isCompleted = arc.status === 'Completed';
        const isConnectedToActive =
          arc.learnerId === activeMemberIdRef.current ||
          arc.mentorId === activeMemberIdRef.current;

        const tubeGeo = new THREE.TubeGeometry(
          arc.curve,
          36,
          isConnectedToActive ? 0.036 : 0.022,
          8,
          false
        );
        const tubeMat = new THREE.MeshStandardMaterial({
          color: isCompleted ? 0x10b981 : 0x0ea5e9,
          emissive: isCompleted ? 0x059669 : 0x0284c7,
          emissiveIntensity: isConnectedToActive ? 0.6 : 0.22,
          roughness: 0.25,
          metalness: 0.4,
          transparent: true,
          opacity: isConnectedToActive ? 0.92 : 0.45,
        });
        const mesh = new THREE.Mesh(tubeGeo, tubeMat);
        arcsGroup.add(mesh);
        activeArcMeshes.push({ mesh, geo: tubeGeo, mat: tubeMat });
      });
    };

    const syncBeacons = () => {
      const nodes = sceneDataRef.current.nodes;
      const activeId = activeMemberIdRef.current;
      const dark = isDarkRef.current;

      stageMat.color.setHex(dark ? 0x0f172a : 0xf8fafc);

      nodes.forEach((node) => {
        const handle = beaconHandles.get(node.member.id);
        if (!handle) return;
        const isActive = node.member.id === activeId;
        handle.targetScaleY = Math.max(0.16, Math.min(1.75, node.balance * 0.088));

        const gemMat = handle.gem.material as THREE.MeshStandardMaterial;
        gemMat.emissiveIntensity = isActive ? 0.55 : 0.18;

        const selMat = handle.selectionRing.material as THREE.MeshStandardMaterial;
        selMat.opacity = isActive ? 0.95 : 0;

        const nextSig = `${node.member.name}|${node.balance}|${isActive}|${dark}`;
        if (nextSig !== handle.lastSpriteSignature) {
          handle.lastSpriteSignature = nextSig;
          const prevMap = handle.spriteMat.map;
          handle.spriteMat.map = createNameplateTexture(
            node.member.name,
            node.balance,
            isActive,
            dark,
            node.accentCss
          );
          handle.spriteMat.needsUpdate = true;
          prevMap?.dispose();
        }
      });
    };

    rebuildArcsRef.current = rebuildArcs;
    syncBeaconsRef.current = syncBeacons;
    rebuildArcs();
    syncBeacons();

    // Pointer hover & click raycasting
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };
    let lastRaycastMs = 0;
    let currentHoveredId: string | null = null;
    let cameraLerpActive = false;

    const updatePointer = (ev: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    };

    const handlePointerMove = (ev: PointerEvent) => {
      const now = performance.now();
      if (now - lastRaycastMs < 55) return;
      lastRaycastMs = now;
      updatePointer(ev);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(raycastTargets, false);
      const hitId = (hits[0]?.object.userData.memberId as string | undefined) ?? null;
      if (hitId !== currentHoveredId) {
        currentHoveredId = hitId;
        renderer.domElement.style.cursor = hitId ? 'pointer' : 'grab';
        setHoveredMemberId(hitId);
      }
    };

    const handlePointerDown = (ev: PointerEvent) => {
      pointerDownPos = { x: ev.clientX, y: ev.clientY };
      // User grabbing canvas yields camera preset animation cleanly
      cameraLerpActive = false;
    };

    const handlePointerUp = (ev: PointerEvent) => {
      const dist = Math.hypot(
        ev.clientX - pointerDownPos.x,
        ev.clientY - pointerDownPos.y
      );
      if (dist > 6) return; // Dragging orbit, not clicking
      updatePointer(ev);
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(raycastTargets, false);
      const hitId = hits[0]?.object.userData.memberId as string | undefined;
      if (hitId && hitId !== activeMemberIdRef.current) {
        onSwitchMemberRef.current(hitId);
      }
    };

    const handlePointerLeave = () => {
      if (currentHoveredId !== null) {
        currentHoveredId = null;
        renderer.domElement.style.cursor = 'grab';
        setHoveredMemberId(null);
      }
    };

    renderer.domElement.style.cursor = 'grab';
    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);
    renderer.domElement.addEventListener('pointerleave', handlePointerLeave);

    // ResizeObserver for crisp responsive viewport
    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.max(240, Math.floor(entry.contentRect.width));
      const h = Math.max(240, Math.floor(entry.contentRect.height));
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

    // WebGL Context Loss safety
    let contextLost = false;
    const onContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
    };
    const onContextRestored = () => {
      contextLost = false;
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // Frame pacing loop (handles software GL safely via fenceSync + 80ms cadence)
    let rafId = 0;
    let timerId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsed = 0;
    let handledPresetNonce = -1;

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

      // Smooth 700ms theme color interpolation
      const targetBg = isDarkRef.current ? _bgDark : _bgLight;
      const themeLerp = 1 - Math.exp(-4.4 * dt);
      _currentBg.lerp(targetBg, themeLerp);
      stageMat.color.lerp(isDarkRef.current ? new THREE.Color(0x0f172a) : new THREE.Color(0xf8fafc), themeLerp);
      if (scene.background instanceof THREE.Color) {
        scene.background.copy(_currentBg);
      }
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.copy(_currentBg);
      }

      // Check camera preset request
      const presetReq = cameraPresetRequestRef.current;
      if (presetReq && presetReq.nonce !== handledPresetNonce) {
        handledPresetNonce = presetReq.nonce;
        cameraLerpActive = true;
        if (presetReq.preset === 'overview') {
          _targetCameraPos.set(0, 5.9, 10.1);
          _targetControlsPos.set(0, 0.85, 0);
        } else if (presetReq.preset === 'top') {
          _targetCameraPos.set(0, 11.4, 2.2);
          _targetControlsPos.set(0, 0.4, 0);
        } else if (presetReq.preset === 'focus') {
          const activeNode = sceneDataRef.current.nodes.find(
            (n) => n.member.id === activeMemberIdRef.current
          );
          if (activeNode) {
            _vec3A.copy(activeNode.position).normalize();
            _targetControlsPos.copy(activeNode.position).setY(0.9);
            _targetCameraPos
              .copy(activeNode.position)
              .addScaledVector(_vec3A, 4.4)
              .setY(3.35);
          }
        }
      }

      if (cameraLerpActive) {
        const factor = 1 - Math.exp(-5.5 * dt);
        camera.position.lerp(_targetCameraPos, factor);
        controls.target.lerp(_targetControlsPos, factor);
        if (
          camera.position.distanceTo(_targetCameraPos) < 0.04 &&
          controls.target.distanceTo(_targetControlsPos) < 0.04
        ) {
          cameraLerpActive = false;
        }
      }

      controls.autoRotate = !isSoftwareGl && autoOrbitRef.current && !cameraLerpActive;
      controls.update();

      // Animate Center Time-Credit Core
      core.outerRing.rotation.y = elapsed * 0.28;
      core.outerRing.rotation.x = Math.sin(elapsed * 0.4) * 0.25;
      core.innerRing.rotation.z = -elapsed * 0.42;
      core.crystal.rotation.y = elapsed * 0.55;
      core.crystal.position.y = 1.85 + Math.sin(elapsed * 1.4) * 0.07;

      // Update instanced orbiting credit halo
      for (let i = 0; i < 16; i++) {
        const angle = (i / 16) * Math.PI * 2 + elapsed * 0.35;
        const r = 1.65;
        _dummy.position.set(
          Math.cos(angle) * r,
          1.35 + Math.sin(elapsed * 1.8 + i) * 0.12,
          Math.sin(angle) * r
        );
        _dummy.rotation.set(elapsed + i, angle, 0);
        _dummy.scale.setScalar(1);
        _dummy.updateMatrix();
        core.haloMesh.setMatrixAt(i, _dummy.matrix);
      }
      core.haloMesh.instanceMatrix.needsUpdate = true;

      // Animate student beacons & credit bar heights smoothly
      beaconHandles.forEach((handle) => {
        const isActive = handle.memberId === activeMemberIdRef.current;
        const isHovered = handle.memberId === currentHoveredId;
        const targetGemY = isActive ? 1.18 : isHovered ? 1.12 : 1.04;
        const bob = prefersReducedMotion ? 0 : Math.sin(elapsed * 1.6 + handle.root.position.x) * 0.04;
        handle.gem.position.y = THREE.MathUtils.damp(
          handle.gem.position.y,
          targetGemY + bob,
          6,
          dt
        );
        handle.gem.rotation.y += dt * (isActive ? 0.95 : 0.35);
        handle.creditColumn.scale.y = THREE.MathUtils.damp(
          handle.creditColumn.scale.y,
          handle.targetScaleY,
          7,
          dt
        );
        const targetRingScale = isActive ? 1.06 + Math.sin(elapsed * 2.2) * 0.04 : 0.85;
        handle.selectionRing.scale.setScalar(
          THREE.MathUtils.damp(handle.selectionRing.scale.x, targetRingScale, 6, dt)
        );
      });

      // Animate instanced credit pulses gliding along live exchange arcs
      const arcs = sceneDataRef.current.arcs;
      let tokenIdx = 0;
      for (let a = 0; a < arcs.length && tokenIdx < MAX_ARC_TOKENS; a++) {
        const arc = arcs[a];
        const pulseCount = arc.status === 'Completed' ? 2 : 1;
        for (let p = 0; p < pulseCount && tokenIdx < MAX_ARC_TOKENS; p++) {
          const speed = arc.status === 'Completed' ? 0.24 : 0.18;
          const t = (elapsed * speed + a * 0.21 + p * 0.5) % 1;
          arc.curve.getPointAt(t, _vec3B);
          _dummy.position.copy(_vec3B);
          _dummy.scale.setScalar(
            arc.learnerId === activeMemberIdRef.current ||
              arc.mentorId === activeMemberIdRef.current
              ? 1.15
              : 0.78
          );
          _dummy.updateMatrix();
          arcTokensMesh.setMatrixAt(tokenIdx, _dummy.matrix);
          _colorA.setHex(arc.status === 'Completed' ? 0x34d399 : 0x38bdf8);
          arcTokensMesh.setColorAt(tokenIdx, _colorA);
          tokenIdx++;
        }
      }
      arcTokensMesh.count = tokenIdx;
      arcTokensMesh.instanceMatrix.needsUpdate = true;
      if (arcTokensMesh.instanceColor) {
        arcTokensMesh.instanceColor.needsUpdate = true;
      }

      renderer.render(scene, camera);
      afterDraw(tick);
    }

    afterDraw(tick);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      clearTimeout(timerId);
      resizeObserver.disconnect();
      intersectionObserver.disconnect();
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      renderer.domElement.removeEventListener('pointerleave', handlePointerLeave);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);

      activeArcMeshes.forEach(({ geo, mat }) => {
        geo.dispose();
        mat.dispose();
      });

      beaconHandles.forEach((h) => {
        h.spriteMat.map?.dispose();
        h.spriteMat.dispose();
      });

      shadowTex.dispose();
      envTarget.dispose();
      pmremGenerator.dispose();

      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
          obj.geometry?.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material?.dispose();
          }
        }
      });

      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [prefersReducedMotion]);

  const hoveredNode = useMemo(
    () =>
      hoveredMemberId
        ? computedSceneData.nodes.find((n) => n.member.id === hoveredMemberId) ?? null
        : null,
    [hoveredMemberId, computedSceneData.nodes]
  );

  const activeNodeStats = useMemo(
    () =>
      computedSceneData.nodes.find((n) => n.member.id === activeMember.id) ??
      computedSceneData.nodes[0],
    [computedSceneData.nodes, activeMember.id]
  );

  function triggerCameraPreset(preset: CameraPreset) {
    cameraPresetRequestRef.current = {
      preset,
      nonce: (cameraPresetRequestRef.current?.nonce ?? 0) + 1,
    };
  }

  return (
    <section
      aria-label="Interactive 3D skill exchange visualization"
      className="overflow-hidden rounded-2xl border border-indigo-200/80 bg-white/85 backdrop-blur-xl glass-3d-surface dark:border-indigo-400/20 dark:bg-[#0d1433]/85"
    >
      {/* Clean Top Header Bar Outside WebGL Canvas */}
      <div className="flex flex-col gap-2 border-b border-indigo-100/80 px-5 py-4 sm:flex-row sm:items-center sm:justify-between dark:border-indigo-400/15">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-indigo-700 dark:text-cyan-400">
            <Compass className="h-4 w-4" />
            <span>Live Peer Exchange Constellation</span>
          </div>
          <h2 className="mt-0.5 font-display text-lg font-bold text-slate-900 dark:text-white">
            3D Skill Network &amp; Credit Flow
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-sky-500" aria-hidden="true" />
            <span>Booked Exchange ({computedSceneData.arcs.filter((a) => a.status === 'Booked').length})</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" aria-hidden="true" />
            <span>Completed Transfer ({computedSceneData.arcs.filter((a) => a.status === 'Completed').length})</span>
          </span>
          <span className="text-slate-500 dark:text-slate-400">
            Drag to orbit · Click any student node to switch
          </span>
        </div>
      </div>

      {/* 3D Viewport Area (Isolated canvas container + clean non-blurring HUD) */}
      <div className="relative h-[300px] w-full sm:h-[380px] lg:h-[430px]">
        {webglFailed ? (
          /* Graceful 2D Interactive Constellation Fallback */
          <div className="flex h-full flex-col items-center justify-center bg-slate-50 p-6 text-center dark:bg-slate-950">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              Interactive Skill Exchange Ring
            </p>
            <p className="mt-1 max-w-md text-xs text-slate-600 dark:text-slate-400">
              Select any student node below to switch active view and inspect live time credits.
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              {computedSceneData.nodes.map((node) => {
                const isSelected = node.member.id === activeMember.id;
                return (
                  <button
                    key={node.member.id}
                    type="button"
                    onClick={() => onSwitchMember(node.member.id)}
                    className={`rounded-xl border px-4 py-3 text-left text-xs transition-all ${
                      isSelected
                        ? 'border-teal-600 bg-teal-50 text-teal-950 shadow-sm dark:border-teal-400 dark:bg-teal-950/60 dark:text-teal-50'
                        : 'border-slate-200 bg-white text-slate-800 hover:border-teal-400 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200'
                    }`}
                  >
                    <div className="font-bold">{node.member.name}</div>
                    <div className="mt-0.5 font-mono-tabular text-teal-700 dark:text-teal-400">
                      {node.balance} credits · {node.activeLearning} booked
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <>
            {/* Dedicated empty mount ref for Three.js WebGL canvas */}
            <div ref={mountRef} className="h-full w-full select-none" />

            {/* Crisp Non-Blurring Inspection Readout (Bottom-Left) */}
            <div className="pointer-events-none absolute bottom-3 left-3 z-10 hidden max-w-xs rounded-xl border border-slate-200/90 bg-white/95 px-3.5 py-2.5 text-xs shadow-md sm:block dark:border-slate-700 dark:bg-slate-900/95">
              {hoveredNode ? (
                <div>
                  <div className="font-semibold text-slate-900 dark:text-slate-50">
                    {hoveredNode.member.name}
                  </div>
                  <div className="mt-0.5 text-slate-500 dark:text-slate-400">
                    {hoveredNode.member.major} · {hoveredNode.balance} credits
                  </div>
                  <div className="mt-1 font-medium text-teal-700 dark:text-teal-400">
                    {hoveredNode.member.id === activeMember.id
                      ? 'Currently active student'
                      : 'Click beacon to switch to this student'}
                  </div>
                </div>
              ) : (
                <div>
                  <div className="font-semibold text-slate-900 dark:text-slate-50">
                    Active: {activeNodeStats.member.name}
                  </div>
                  <div className="mt-0.5 text-slate-500 tabular-nums dark:text-slate-400">
                    {activeNodeStats.balance} cr · {activeNodeStats.activeLearning} learning ·{' '}
                    {activeNodeStats.incomingTeaching} teaching
                  </div>
                </div>
              )}
            </div>

            {/* Single Collapsible Bottom-Center Camera Dock (no backdrop-blur over WebGL) */}
            <div className="absolute bottom-3 left-1/2 z-10 -translate-x-1/2 sm:left-auto sm:right-3 sm:translate-x-0">
              <div className="flex items-center gap-1 rounded-xl border border-slate-200/90 bg-white/95 p-1 shadow-md dark:border-slate-700 dark:bg-slate-900/95">
                {!dockCollapsed && (
                  <>
                    <button
                      type="button"
                      onClick={() => triggerCameraPreset('overview')}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                      title="Reset 3D overview camera"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Overview</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerCameraPreset('focus')}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                      title="Focus camera on active student"
                    >
                      <Focus className="h-3.5 w-3.5" />
                      <span>Focus</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerCameraPreset('top')}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                      title="Architectural top view"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      <span>Top</span>
                    </button>
                    {!prefersReducedMotion && (
                      <button
                        type="button"
                        onClick={() => setAutoOrbit((prev) => !prev)}
                        aria-pressed={autoOrbit}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                          autoOrbit
                            ? 'bg-teal-50 text-teal-800 dark:bg-teal-950/70 dark:text-teal-300'
                            : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                        }`}
                        title="Toggle gentle orbit rotation"
                      >
                        {autoOrbit ? (
                          <Pause className="h-3.5 w-3.5" />
                        ) : (
                          <Play className="h-3.5 w-3.5" />
                        )}
                        <span>Orbit</span>
                      </button>
                    )}
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setDockCollapsed((prev) => !prev)}
                  aria-label={dockCollapsed ? 'Show 3D controls' : 'Hide 3D controls'}
                  className="inline-flex items-center justify-center rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                >
                  {dockCollapsed ? (
                    <ChevronUp className="h-4 w-4" />
                  ) : (
                    <ChevronDown className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
