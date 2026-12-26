import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { BookOpen, Headphones, Laptop, Pause, Play, ShoppingBag } from 'lucide-react';

interface HeroScene3DProps {
  onSelectCategory?: (slug: string) => void;
  showObjects?: boolean;
  intensity?: 'normal' | 'subtle' | 'minimal';
  accentColorHex?: number;
}

type SceneFocus = 'all' | 'electronics' | 'books' | 'accessories';

// Module-scope reusable math helpers (zero GC inside animation loop)
const _targetCameraPos = new THREE.Vector3();

function createCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) draw(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function buildLaptopGroup(maxAnisotropy: number): THREE.Group {
  const group = new THREE.Group();

  const aluminumMat = new THREE.MeshPhysicalMaterial({
    color: 0xd4dbe5,
    metalness: 0.88,
    roughness: 0.24,
    clearcoat: 0.3,
  });

  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x151d2e,
    metalness: 0.55,
    roughness: 0.55,
  });

  // Base chassis
  const base = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.085, 1.72), aluminumMat);
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  // Subtle lime edge accent strip at front
  const frontLip = new THREE.Mesh(
    new THREE.BoxGeometry(0.48, 0.025, 0.025),
    new THREE.MeshStandardMaterial({
      color: 0xb8ff2c,
      emissive: 0xb8ff2c,
      emissiveIntensity: 0.55,
      roughness: 0.3,
    }),
  );
  frontLip.position.set(0, 0.015, 0.862);
  group.add(frontLip);

  // Keyboard texture
  const keyboardTex = createCanvasTexture(512, 256, (ctx) => {
    ctx.fillStyle = '#0e1422';
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = '#24314a';
    const rows = 5;
    for (let r = 0; r < rows; r++) {
      const cols = r === 4 ? 7 : 13;
      for (let c = 0; c < cols; c++) {
        const w = r === 4 && c === 3 ? 136 : 30;
        const x = r === 4 && c > 3 ? 28 + c * 36 + 100 : 22 + c * 36;
        const y = 26 + r * 42;
        if (x + w < 495) {
          ctx.beginPath();
          ctx.roundRect(x, y, w, 30, 5);
          ctx.fill();
        }
      }
    }
  });
  keyboardTex.anisotropy = maxAnisotropy;

  const keyDeck = new THREE.Mesh(
    new THREE.PlaneGeometry(2.22, 0.94),
    new THREE.MeshStandardMaterial({ map: keyboardTex, roughness: 0.65, metalness: 0.2 }),
  );
  keyDeck.rotation.x = -Math.PI / 2;
  keyDeck.position.set(0, 0.044, -0.18);
  group.add(keyDeck);

  // Trackpad recess
  const trackpad = new THREE.Mesh(
    new THREE.PlaneGeometry(0.84, 0.48),
    new THREE.MeshStandardMaterial({ color: 0xbec8d6, roughness: 0.35, metalness: 0.72 }),
  );
  trackpad.rotation.x = -Math.PI / 2;
  trackpad.position.set(0, 0.044, 0.54);
  group.add(trackpad);

  // Hinge bar
  const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 1.95, 20), darkMetalMat);
  hinge.rotation.z = Math.PI / 2;
  hinge.position.set(0, 0.05, -0.84);
  group.add(hinge);

  // Lid pivot group
  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0.05, -0.84);
  lidPivot.rotation.x = -0.32;

  const lidShell = new THREE.Mesh(new THREE.BoxGeometry(2.55, 1.62, 0.075), aluminumMat);
  lidShell.position.set(0, 0.81, -0.02);
  lidShell.castShadow = true;
  lidPivot.add(lidShell);

  const bezel = new THREE.Mesh(new THREE.BoxGeometry(2.46, 1.53, 0.02), darkMetalMat);
  bezel.position.set(0, 0.81, 0.02);
  lidPivot.add(bezel);

  // Glowing procedural marketplace screen
  const screenTex = createCanvasTexture(512, 320, (ctx) => {
    const grad = ctx.createLinearGradient(0, 0, 512, 320);
    grad.addColorStop(0, '#0b1224');
    grad.addColorStop(1, '#1a2342');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 320);

    // Top bar
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(24, 20, 464, 34);
    ctx.fillStyle = '#B8FF2C';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText('RESellit', 38, 44);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '13px sans-serif';
    ctx.fillText('Campus Market', 392, 42);

    // Mini cards grid (INR pricing)
    const cards = [
      { x: 24, y: 74, label: 'Ultrabook', price: '₹42,999' },
      { x: 184, y: 74, label: 'Textbooks', price: '₹1,299' },
      { x: 344, y: 74, label: 'ANC Audio', price: '₹3,499' },
    ];
    for (const c of cards) {
      ctx.fillStyle = 'rgba(30, 41, 59, 0.9)';
      ctx.beginPath();
      ctx.roundRect(c.x, c.y, 144, 154, 12);
      ctx.fill();
      ctx.fillStyle = 'rgba(79, 107, 255, 0.25)';
      ctx.beginPath();
      ctx.roundRect(c.x + 12, c.y + 12, 120, 74, 8);
      ctx.fill();
      ctx.fillStyle = '#f1f5f9';
      ctx.font = '600 14px sans-serif';
      ctx.fillText(c.label, c.x + 14, c.y + 112);
      ctx.fillStyle = '#B8FF2C';
      ctx.font = 'bold 16px monospace';
      ctx.fillText(c.price, c.x + 14, c.y + 136);
    }

    // Bottom graph bar motif
    ctx.fillStyle = 'rgba(184, 255, 44, 0.14)';
    ctx.beginPath();
    ctx.roundRect(24, 248, 464, 48, 10);
    ctx.fill();
    ctx.fillStyle = '#B8FF2C';
    ctx.beginPath();
    ctx.roundRect(42, 266, 210, 12, 6);
    ctx.fill();
    ctx.fillStyle = '#6366f1';
    ctx.beginPath();
    ctx.roundRect(262, 266, 128, 12, 6);
    ctx.fill();
  });
  screenTex.anisotropy = maxAnisotropy;

  const screenMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2.34, 1.38),
    new THREE.MeshStandardMaterial({
      map: screenTex,
      emissiveMap: screenTex,
      emissive: 0xffffff,
      emissiveIntensity: 0.72,
      roughness: 0.18,
      metalness: 0.05,
    }),
  );
  screenMesh.position.set(0, 0.82, 0.032);
  lidPivot.add(screenMesh);

  group.add(lidPivot);
  return group;
}

function buildBooksStackGroup(maxAnisotropy: number): THREE.Group {
  const group = new THREE.Group();

  const specs = [
    { color: 0x1d2d50, w: 1.38, h: 0.25, d: 1.02, rotY: 0.12, y: 0, label: 'ALGORITHMS' },
    { color: 0x3b3561, w: 1.26, h: 0.22, d: 0.94, rotY: -0.18, y: 0.24, label: 'PHYSICS IV' },
    { color: 0x26323f, w: 1.16, h: 0.19, d: 0.86, rotY: 0.08, y: 0.45, label: 'SEM NOTES' },
  ];

  const pageMat = new THREE.MeshStandardMaterial({ color: 0xefe9dc, roughness: 0.92, metalness: 0 });
  const limeTrimMat = new THREE.MeshStandardMaterial({
    color: 0xb8ff2c,
    roughness: 0.4,
    metalness: 0.1,
    emissive: 0xb8ff2c,
    emissiveIntensity: 0.2,
  });

  for (const spec of specs) {
    const book = new THREE.Group();
    const coverMat = new THREE.MeshStandardMaterial({
      color: spec.color,
      roughness: 0.72,
      metalness: 0.08,
    });

    const spineTex = createCanvasTexture(256, 64, (ctx) => {
      ctx.fillStyle = `#${spec.color.toString(16).padStart(6, '0')}`;
      ctx.fillRect(0, 0, 256, 64);
      ctx.fillStyle = '#B8FF2C';
      ctx.fillRect(16, 10, 6, 44);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText(spec.label, 38, 40);
    });
    spineTex.anisotropy = maxAnisotropy;

    const topCover = new THREE.Mesh(new THREE.BoxGeometry(spec.w, 0.032, spec.d), coverMat);
    topCover.position.y = spec.h / 2 - 0.016;
    topCover.castShadow = true;
    book.add(topCover);

    const botCover = new THREE.Mesh(new THREE.BoxGeometry(spec.w, 0.032, spec.d), coverMat);
    botCover.position.y = -spec.h / 2 + 0.016;
    book.add(botCover);

    const pages = new THREE.Mesh(
      new THREE.BoxGeometry(spec.w - 0.06, spec.h - 0.06, spec.d - 0.08),
      pageMat,
    );
    pages.position.x = 0.02;
    book.add(pages);

    const spine = new THREE.Mesh(
      new THREE.BoxGeometry(0.036, spec.h, spec.d),
      new THREE.MeshStandardMaterial({ map: spineTex, roughness: 0.65, metalness: 0.08 }),
    );
    spine.position.x = -spec.w / 2 + 0.018;
    book.add(spine);

    const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.015), limeTrimMat);
    ribbon.position.set(spec.w / 2 - 0.25, -spec.h / 2 - 0.02, spec.d / 2 - 0.18);
    book.add(ribbon);

    book.position.y = spec.y;
    book.rotation.y = spec.rotY;
    group.add(book);
  }

  return group;
}

function buildShoppingBagGroup(maxAnisotropy: number): THREE.Group {
  const group = new THREE.Group();

  const bodyTex = createCanvasTexture(256, 320, (ctx) => {
    ctx.fillStyle = '#151c2c';
    ctx.fillRect(0, 0, 256, 320);
    // Subtle geometric lime accent mark
    ctx.fillStyle = '#B8FF2C';
    ctx.beginPath();
    ctx.roundRect(78, 96, 100, 100, 22);
    ctx.fill();
    ctx.fillStyle = '#090D16';
    ctx.font = 'bold 58px sans-serif';
    ctx.fillText('R', 107, 168);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 18px sans-serif';
    ctx.fillText('RESellit', 92, 232);
  });
  bodyTex.anisotropy = maxAnisotropy;

  const sideMat = new THREE.MeshStandardMaterial({
    color: 0x0f1522,
    roughness: 0.78,
    metalness: 0.1,
  });
  const frontMat = new THREE.MeshStandardMaterial({
    map: bodyTex,
    roughness: 0.52,
    metalness: 0.12,
  });

  const bagBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 1.12, 0.42),
    [sideMat, sideMat, sideMat, sideMat, frontMat, frontMat],
  );
  bagBody.castShadow = true;
  group.add(bagBody);

  // Folded lime top rim
  const rim = new THREE.Mesh(
    new THREE.BoxGeometry(0.97, 0.05, 0.44),
    new THREE.MeshStandardMaterial({ color: 0xb8ff2c, roughness: 0.38, metalness: 0.12 }),
  );
  rim.position.y = 0.54;
  group.add(rim);

  // Curved tubular handles
  const handleMat = new THREE.MeshStandardMaterial({
    color: 0xdbe2ee,
    roughness: 0.32,
    metalness: 0.72,
  });
  for (const z of [-0.12, 0.12]) {
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.024, 12, 32, Math.PI), handleMat);
    handle.position.set(0, 0.56, z);
    group.add(handle);
  }

  return group;
}

function buildHeadphonesGroup(): THREE.Group {
  const group = new THREE.Group();

  const matteMat = new THREE.MeshStandardMaterial({
    color: 0x161b26,
    roughness: 0.65,
    metalness: 0.18,
  });
  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0x9aa6b8,
    roughness: 0.25,
    metalness: 0.9,
  });
  const limeRingMat = new THREE.MeshStandardMaterial({
    color: 0xb8ff2c,
    roughness: 0.3,
    emissive: 0xb8ff2c,
    emissiveIntensity: 0.35,
  });

  // Headband arch
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.068, 16, 48, Math.PI), matteMat);
  band.position.y = 0.05;
  band.castShadow = true;
  group.add(band);

  // Yoke arms & earcups
  for (const side of [-1, 1]) {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.28, 14), titaniumMat);
    stem.position.set(side * 0.56, -0.06, 0);
    group.add(stem);

    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.17, 28), matteMat);
    cup.rotation.z = Math.PI / 2;
    cup.position.set(side * 0.52, -0.24, 0);
    cup.castShadow = true;
    group.add(cup);

    const accentRing = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.012, 10, 32), limeRingMat);
    accentRing.rotation.y = Math.PI / 2;
    accentRing.position.set(side * 0.608, -0.24, 0);
    group.add(accentRing);
  }

  return group;
}

export function HeroScene3D({
  onSelectCategory,
  showObjects = true,
  intensity = 'normal',
  accentColorHex = 0xb8ff2c,
}: HeroScene3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglReady, setWebglReady] = useState(true);
  const [paused, setPaused] = useState(false);
  const [focus, setFocus] = useState<SceneFocus>('all');
  const pausedRef = useRef(false);
  const focusRef = useRef<SceneFocus>('all');
  const showObjectsRef = useRef(showObjects);
  const intensityRef = useRef(intensity);
  const accentColorRef = useRef(accentColorHex);
  const accentHandlersRef = useRef<Array<(hex: number) => void>>([]);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    focusRef.current = focus;
  }, [focus]);

  useEffect(() => {
    showObjectsRef.current = showObjects;
  }, [showObjects]);

  useEffect(() => {
    intensityRef.current = intensity;
  }, [intensity]);

  useEffect(() => {
    accentColorRef.current = accentColorHex;
    accentHandlersRef.current.forEach((fn) => fn(accentColorHex));
  }, [accentColorHex]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) {
      setPaused(true);
      pausedRef.current = true;
    }

    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglReady(false);
      return;
    }

    const width = container.clientWidth || 560;
    const height = container.clientHeight || 460;
    const isMobileViewport = width < 640;

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, isMobileViewport ? 1.25 : 1.5),
    );
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl && !isMobileViewport;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglReady(false);
    };
    const onContextRestored = () => {
      setWebglReady(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x090d16, 0.048);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 60);
    camera.position.set(0.3, 1.4, 7.6);
    camera.lookAt(0, 0.25, 0);

    // Warm/cool studio lighting rig
    const hemi = new THREE.HemisphereLight(0xa5b4fc, 0x0f172a, 0.95);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff4e0, 2.3);
    keyLight.position.set(4.5, 6.2, 5.2);
    keyLight.castShadow = !isSoftwareGl;
    if (!isSoftwareGl) {
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLime = new THREE.DirectionalLight(accentColorRef.current, 1.45);
    rimLime.position.set(-4.8, 2.8, -3.5);
    scene.add(rimLime);

    const rimViolet = new THREE.PointLight(0x6366f1, 14, 16, 2);
    rimViolet.position.set(3.4, -0.6, -2.5);
    scene.add(rimViolet);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // Master floating cluster
    const cluster = new THREE.Group();
    scene.add(cluster);

    const laptop = buildLaptopGroup(maxAniso);
    laptop.position.set(0.05, 0.05, 0.2);
    laptop.rotation.set(0.14, -0.34, 0.02);
    cluster.add(laptop);

    const books = buildBooksStackGroup(maxAniso);
    books.position.set(-2.05, -0.45, -0.45);
    books.rotation.set(0.08, 0.45, -0.05);
    cluster.add(books);

    const bag = buildShoppingBagGroup(maxAniso);
    bag.position.set(2.1, -0.35, -0.3);
    bag.rotation.set(0.04, -0.42, 0.07);
    cluster.add(bag);

    const headphones = buildHeadphonesGroup();
    headphones.position.set(1.45, 1.45, -0.75);
    headphones.rotation.set(0.28, -0.55, -0.22);
    cluster.add(headphones);

    // Subtle precision orbital ring behind cluster
    const ringMat = new THREE.MeshStandardMaterial({
      color: 0x3b4d78,
      metalness: 0.78,
      roughness: 0.28,
      transparent: true,
      opacity: 0.55,
    });
    const orbitRing = new THREE.Mesh(new THREE.TorusGeometry(2.95, 0.014, 12, 96), ringMat);
    orbitRing.rotation.set(Math.PI / 2.65, 0.22, 0);
    orbitRing.position.set(0, 0.1, -0.8);
    cluster.add(orbitRing);

    // Instanced subtle geometric particles
    const nodeGeo = new THREE.OctahedronGeometry(0.055, 0);
    const nodeMat = new THREE.MeshStandardMaterial({
      color: accentColorRef.current,
      emissive: accentColorRef.current,
      emissiveIntensity: 0.5,
      roughness: 0.35,
    });
    const nodeCount = 26;
    const nodes = new THREE.InstancedMesh(nodeGeo, nodeMat, nodeCount);
    const dummy = new THREE.Object3D();
    const nodeSeeds: Array<{ angle: number; radius: number; y: number; speed: number; scale: number }> = [];
    for (let i = 0; i < nodeCount; i++) {
      const seed = {
        angle: (i / nodeCount) * Math.PI * 2,
        radius: 2.3 + (i % 5) * 0.42,
        y: ((i % 7) - 3) * 0.46,
        speed: 0.18 + (i % 4) * 0.05,
        scale: 0.6 + (i % 3) * 0.35,
      };
      nodeSeeds.push(seed);
      dummy.position.set(
        Math.cos(seed.angle) * seed.radius,
        seed.y,
        Math.sin(seed.angle) * seed.radius * 0.55 - 0.5,
      );
      dummy.scale.setScalar(seed.scale);
      dummy.updateMatrix();
      nodes.setMatrixAt(i, dummy.matrix);
    }
    nodes.instanceMatrix.needsUpdate = true;
    nodes.computeBoundingSphere();
    cluster.add(nodes);

    // Collect accent-colored materials so theme preset changes apply live
    const accentMats: THREE.MeshStandardMaterial[] = [nodeMat];
    cluster.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const m of mats) {
          if (m instanceof THREE.MeshStandardMaterial && m.color.getHex() === 0xb8ff2c && m !== nodeMat) {
            accentMats.push(m);
          }
        }
      }
    });
    const applyAccent = (hex: number) => {
      rimLime.color.setHex(hex);
      for (const m of accentMats) {
        m.color.setHex(hex);
        if (m.emissiveIntensity > 0) m.emissive.setHex(hex);
      }
    };
    applyAccent(accentColorRef.current);
    accentHandlersRef.current = [applyAccent];

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let mouseX = 0;
    let mouseY = 0;
    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      mouseX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      mouseY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    let cameraZScale = 1;
    const applyResponsiveScale = (w: number, h: number) => {
      const aspect = w / Math.max(1, h);
      if (w < 420) {
        cluster.scale.setScalar(0.68);
        cameraZScale = 1.28;
      } else if (w < 640) {
        cluster.scale.setScalar(0.76);
        cameraZScale = 1.2;
      } else if (w < 1024 || aspect < 1.05) {
        cluster.scale.setScalar(0.88);
        cameraZScale = 1.1;
      } else {
        cluster.scale.setScalar(1);
        cameraZScale = 1;
      }
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    applyResponsiveScale(width, height);

    const onResize = () => {
      const w = container.clientWidth || 560;
      const h = container.clientHeight || 460;
      applyResponsiveScale(w, h);
    };
    const resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(container);

    let frameId = 0;
    let disposed = false;
    let isInView = true;
    let isTabVisible = document.visibilityState !== 'hidden';
    let loopRunning = false;
    let elapsed = 0;
    let lastTime = performance.now();

    const scheduleNext = () => {
      if (disposed || !isInView || !isTabVisible) {
        loopRunning = false;
        return;
      }
      loopRunning = true;
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    const resumeLoop = () => {
      if (disposed || loopRunning || !isInView || !isTabVisible) return;
      lastTime = performance.now();
      loopRunning = true;
      tick();
    };

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        isInView = entries[0]?.isIntersecting ?? true;
        if (isInView && isTabVisible) resumeLoop();
      },
      { threshold: 0.02 },
    );
    intersectionObserver.observe(container);

    const onVisibilityChange = () => {
      isTabVisible = document.visibilityState !== 'hidden';
      if (isInView && isTabVisible) resumeLoop();
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 8);
        } else {
          if (sync && gl.deleteSync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 8);
    }

    const tick = () => {
      if (disposed || !isInView || !isTabVisible) {
        loopRunning = false;
        return;
      }
      const now = performance.now();
      const delta = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      books.visible = showObjectsRef.current;
      bag.visible = showObjectsRef.current;
      headphones.visible = showObjectsRef.current;
      nodes.visible = showObjectsRef.current;

      const speedMul =
        intensityRef.current === 'minimal' ? 0.08 : intensityRef.current === 'subtle' ? 0.45 : 1;

      if (!pausedRef.current) {
        elapsed += delta * speedMul;
        laptop.position.y = 0.05 + Math.sin(elapsed * 1.15) * 0.11;
        laptop.rotation.y = -0.34 + Math.sin(elapsed * 0.5) * 0.08;

        books.position.y = -0.45 + Math.sin(elapsed * 0.95 + 1.1) * 0.14;
        books.rotation.z = -0.05 + Math.cos(elapsed * 0.6) * 0.04;

        bag.position.y = -0.35 + Math.sin(elapsed * 1.05 + 2.2) * 0.15;
        bag.rotation.y = -0.42 + Math.sin(elapsed * 0.55 + 1) * 0.12;

        headphones.position.y = 1.45 + Math.sin(elapsed * 1.25 + 3.1) * 0.12;
        headphones.rotation.y = -0.55 + Math.cos(elapsed * 0.65) * 0.15;

        orbitRing.rotation.z = elapsed * 0.14;

        for (let i = 0; i < nodeCount; i++) {
          const s = nodeSeeds[i];
          const a = s.angle + elapsed * s.speed;
          dummy.position.set(
            Math.cos(a) * s.radius,
            s.y + Math.sin(elapsed * 1.4 + i) * 0.12,
            Math.sin(a) * s.radius * 0.55 - 0.5,
          );
          dummy.rotation.set(elapsed * 0.5 + i, elapsed * 0.4, 0);
          dummy.scale.setScalar(s.scale);
          dummy.updateMatrix();
          nodes.setMatrixAt(i, dummy.matrix);
        }
        nodes.instanceMatrix.needsUpdate = true;
      }

      // Smooth focus camera preset & mouse parallax
      const currentFocus = focusRef.current;
      if (currentFocus === 'electronics') {
        _targetCameraPos.set(0.35 + mouseX * 0.25, 1.1 + mouseY * -0.18, 5.2 * cameraZScale);
      } else if (currentFocus === 'books') {
        _targetCameraPos.set(-1.5 + mouseX * 0.25, 0.55 + mouseY * -0.18, 5.4 * cameraZScale);
      } else if (currentFocus === 'accessories') {
        _targetCameraPos.set(1.6 + mouseX * 0.25, 1.35 + mouseY * -0.18, 5.6 * cameraZScale);
      } else {
        _targetCameraPos.set(0.25 + mouseX * 0.45, 1.25 + mouseY * -0.32, 7.6 * cameraZScale);
      }

      camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetCameraPos.x, 4.5, delta);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetCameraPos.y, 4.5, delta);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetCameraPos.z, 4.5, delta);

      const lookX =
        currentFocus === 'books' ? -1.4 : currentFocus === 'accessories' ? 1.15 : 0.0;
      const lookY = currentFocus === 'accessories' ? 0.55 : 0.15;
      camera.lookAt(lookX, lookY, 0);

      renderer.render(scene, camera);

      scheduleNext();
    };

    loopRunning = true;
    tick();

    return () => {
      disposed = true;
      accentHandlersRef.current = [];
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      intersectionObserver.disconnect();
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      envTarget.dispose();
      renderer.dispose();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.geometry.dispose();
          if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
          else mesh.material.dispose();
        }
      });
    };
  }, []);

  return (
    <div className="relative w-full h-[240px] sm:h-[350px] lg:h-[500px] flex flex-col justify-end overflow-hidden">
      {/* Subtle atmospheric glow behind canvas */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-6 rounded-full opacity-55"
        style={{
          background:
            'radial-gradient(circle at 50% 48%, rgba(79, 107, 255, 0.24), rgba(124, 92, 255, 0.14) 42%, transparent 72%)',
        }}
      />

      {webglReady ? (
        <div
          ref={mountRef}
          className="absolute inset-0 w-full h-full"
          aria-label="Interactive 3D marketplace scene featuring floating laptop, textbooks, shopping bag, and headphones"
        />
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center rounded-3xl glass-surface p-8 text-center">
          <div className="grid grid-cols-2 gap-4 mb-5">
            <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-700/60">
              <Laptop className="w-8 h-8 text-[#B8FF2C] mx-auto" />
            </div>
            <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-700/60">
              <BookOpen className="w-8 h-8 text-indigo-400 mx-auto" />
            </div>
            <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-700/60">
              <ShoppingBag className="w-8 h-8 text-violet-400 mx-auto" />
            </div>
            <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-700/60">
              <Headphones className="w-8 h-8 text-[#B8FF2C] mx-auto" />
            </div>
          </div>
          <p className="text-sm text-slate-300">Campus essentials ready to explore</p>
        </div>
      )}

      {/* Compact non-blurring control bar below the center subject */}
      <div className="relative z-10 mx-auto mb-1.5 sm:mb-2 max-w-full flex items-center gap-1 sm:gap-1.5 rounded-xl bg-[#0C1220]/92 border border-slate-700/60 px-1.5 sm:px-2 py-1 sm:py-1.5">
        {(
          [
            { id: 'all', label: 'Overview' },
            { id: 'electronics', label: 'Laptop' },
            { id: 'books', label: 'Books' },
            { id: 'accessories', label: 'Audio' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setFocus(item.id);
              if (item.id !== 'all' && onSelectCategory) {
                onSelectCategory(item.id);
              }
            }}
            className={`px-2 sm:px-3 py-1 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              focus === item.id
                ? 'bg-accent'
                : 'text-slate-300 hover:text-white hover:bg-slate-800/80'
            }`}
          >
            {item.label}
          </button>
        ))}
        <span aria-hidden="true" className="h-3.5 sm:h-4 w-px bg-slate-700/70 mx-0.5" />
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          aria-label={paused ? 'Resume 3D motion' : 'Pause 3D motion'}
          className="p-1 sm:p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800/80 transition-colors cursor-pointer shrink-0"
        >
          {paused ? <Play className="w-3 h-3 sm:w-3.5 sm:h-3.5" /> : <Pause className="w-3 h-3 sm:w-3.5 sm:h-3.5" />}
        </button>
      </div>
    </div>
  );
}
