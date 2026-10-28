import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Sliders, RotateCcw, Eye, Sparkles, ChevronDown, ChevronUp } from 'lucide-react';

interface ThreeHeroSceneProps {
  onStartCourse?: () => void;
  lang?: 'en' | 'he';
}

// Module-level reusable math objects for zero GC in animation loop
const _dummyVec = new THREE.Vector3();
const _colorA = new THREE.Color();
const _colorB = new THREE.Color();

export const ThreeHeroScene: React.FC<ThreeHeroSceneProps> = ({ onStartCourse, lang = 'en' }) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [wireframe, setWireframe] = useState<boolean>(false);
  const [autoRotate, setAutoRotate] = useState<boolean>(true);
  const [particleDensity, setParticleDensity] = useState<number>(1200);
  const [activeTheme, setActiveTheme] = useState<'amber' | 'cyan' | 'solar'>('amber');
  const [isControlsOpen, setIsControlsOpen] = useState<boolean>(true);

  // References for live modification in render loop
  const materialRef = useRef<THREE.MeshStandardMaterial | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const sparkPointsRef = useRef<THREE.Points | null>(null);
  const burstParticlesRef = useRef<{
    pos: Float32Array;
    vel: Float32Array;
    lifetimes: Float32Array;
    geometry: THREE.BufferGeometry;
    points: THREE.Points;
  } | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // 1. Software WebGL Guard
    const isSoftwareGl = (() => {
      try {
        const gl = document.createElement('canvas').getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return false;
      }
    })();

    // 2. Scene & Camera Setup
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || 650;
    const scene = new THREE.Scene();
    sceneRef.current = scene;

    // Dark sleek obsidian background with matching fog
    const bgColor = new THREE.Color(0x0a0a0c);
    scene.background = bgColor;
    scene.fog = new THREE.FogExp2(0x0a0a0c, 0.05);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.set(0, 1.2, 8.5);

    // 3. Renderer Configuration
    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    container.appendChild(renderer.domElement);

    // 4. Studio Environment
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    pmremGenerator.dispose();

    // 5. Studio Lighting Rig
    const warmKeyLight = new THREE.DirectionalLight(0xffb84d, 2.8);
    warmKeyLight.position.set(5, 7, 6);
    warmKeyLight.castShadow = !isSoftwareGl;
    if (warmKeyLight.castShadow) {
      warmKeyLight.shadow.mapSize.width = 1024;
      warmKeyLight.shadow.mapSize.height = 1024;
      warmKeyLight.shadow.bias = -0.0005;
    }
    scene.add(warmKeyLight);

    const coolFillLight = new THREE.HemisphereLight(0x38bdf8, 0x1c1917, 1.2);
    scene.add(coolFillLight);

    const rimLight = new THREE.DirectionalLight(0xf59e0b, 2.0);
    rimLight.position.set(-6, -2, -6);
    scene.add(rimLight);

    // 6. Hero 3D Object: Multi-part Torus Knot + Core Energy Orb
    const knotGroup = new THREE.Group();
    scene.add(knotGroup);

    // Main Torus Knot
    const knotGeometry = new THREE.TorusKnotGeometry(1.6, 0.45, 220, 36, 2, 3);
    const knotMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xd97706, // Amber gold
      emissive: 0x78350f,
      emissiveIntensity: 0.35,
      roughness: 0.22,
      metalness: 0.88,
      clearcoat: 0.8,
      clearcoatRoughness: 0.15,
      wireframe: false,
    });
    materialRef.current = knotMaterial;

    const knotMesh = new THREE.Mesh(knotGeometry, knotMaterial);
    knotMesh.castShadow = !isSoftwareGl;
    knotMesh.receiveShadow = !isSoftwareGl;
    knotGroup.add(knotMesh);

    // Inner Glowing Core Sphere
    const coreGeo = new THREE.IcosahedronGeometry(0.7, 4);
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.8,
      roughness: 0.3,
      metalness: 0.1,
      wireframe: true,
    });
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    knotGroup.add(coreMesh);

    // Outer Thin Orbit Ring
    const ringGeo = new THREE.TorusGeometry(2.8, 0.02, 16, 100);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.4,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = Math.PI / 2.3;
    knotGroup.add(ringMesh);

    // Contact shadow plane beneath the knot
    const shadowGeo = new THREE.PlaneGeometry(8, 8);
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 128;
    shadowCanvas.height = 128;
    const sCtx = shadowCanvas.getContext('2d')!;
    const gradient = sCtx.createRadialGradient(64, 64, 0, 64, 64, 64);
    gradient.addColorStop(0, 'rgba(0, 0, 0, 0.7)');
    gradient.addColorStop(0.5, 'rgba(0, 0, 0, 0.25)');
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
    sCtx.fillStyle = gradient;
    sCtx.fillRect(0, 0, 128, 128);
    const shadowTexture = new THREE.CanvasTexture(shadowCanvas);
    shadowTexture.colorSpace = THREE.SRGBColorSpace;

    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTexture,
      transparent: true,
      depthWrite: false,
    });
    const shadowPlane = new THREE.Mesh(shadowGeo, shadowMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -2.8;
    scene.add(shadowPlane);

    // 7. Ambient Floating Spark Particle System (Sparks & Embers)
    const particleCount = 1400;
    const particlePositions = new Float32Array(particleCount * 3);
    const particleVelocities = new Float32Array(particleCount * 3);
    const particleSizes = new Float32Array(particleCount);

    for (let i = 0; i < particleCount; i++) {
      const radius = 2.0 + Math.random() * 5.0;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);

      particlePositions[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      particlePositions[i * 3 + 1] = radius * Math.sin(phi) * Math.sin(theta);
      particlePositions[i * 3 + 2] = radius * Math.cos(phi);

      particleVelocities[i * 3] = (Math.random() - 0.5) * 0.008;
      particleVelocities[i * 3 + 1] = 0.004 + Math.random() * 0.012; // upward spark float
      particleVelocities[i * 3 + 2] = (Math.random() - 0.5) * 0.008;

      particleSizes[i] = 0.04 + Math.random() * 0.09;
    }

    const sparkGeo = new THREE.BufferGeometry();
    sparkGeo.setAttribute('position', new THREE.BufferAttribute(particlePositions, 3));
    sparkGeo.setAttribute('size', new THREE.BufferAttribute(particleSizes, 1));

    // Procedural glowing circular point texture
    const sparkCanvas = document.createElement('canvas');
    sparkCanvas.width = 64;
    sparkCanvas.height = 64;
    const pCtx = sparkCanvas.getContext('2d')!;
    const pGrad = pCtx.createRadialGradient(32, 32, 0, 32, 32, 32);
    pGrad.addColorStop(0, 'rgba(255, 250, 230, 1)');
    pGrad.addColorStop(0.35, 'rgba(245, 158, 11, 0.85)');
    pGrad.addColorStop(0.7, 'rgba(217, 119, 6, 0.35)');
    pGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    pCtx.fillStyle = pGrad;
    pCtx.fillRect(0, 0, 64, 64);
    const pTexture = new THREE.CanvasTexture(sparkCanvas);
    pTexture.colorSpace = THREE.SRGBColorSpace;

    const sparkMat = new THREE.PointsMaterial({
      color: 0xfbbf24,
      size: 0.16,
      map: pTexture,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const sparkPoints = new THREE.Points(sparkGeo, sparkMat);
    scene.add(sparkPoints);
    sparkPointsRef.current = sparkPoints;

    // 8. Interactive Click Spark Burst System
    const burstCount = 200;
    const burstPos = new Float32Array(burstCount * 3);
    const burstVel = new Float32Array(burstCount * 3);
    const burstLifetimes = new Float32Array(burstCount);

    const burstGeo = new THREE.BufferGeometry();
    burstGeo.setAttribute('position', new THREE.BufferAttribute(burstPos, 3));

    const burstMat = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.22,
      map: pTexture,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const burstPoints = new THREE.Points(burstGeo, burstMat);
    scene.add(burstPoints);

    burstParticlesRef.current = {
      pos: burstPos,
      vel: burstVel,
      lifetimes: burstLifetimes,
      geometry: burstGeo,
      points: burstPoints,
    };

    // 9. OrbitControls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.05;
    controls.enableZoom = false; // keep view intact for landing header
    controls.autoRotate = true;
    controls.autoRotateSpeed = 1.2;
    controls.maxPolarAngle = Math.PI * 0.65;
    controls.minPolarAngle = Math.PI * 0.3;
    controlsRef.current = controls;

    // 10. Click Raycast to trigger Spark Burst
    const raycaster = new THREE.Raycaster();
    const mouseVec = new THREE.Vector2();

    const handlePointerDown = (event: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      mouseVec.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      mouseVec.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(mouseVec, camera);
      const intersects = raycaster.intersectObject(knotMesh);

      const targetX = intersects.length > 0 ? intersects[0].point.x : 0;
      const targetY = intersects.length > 0 ? intersects[0].point.y : 0;
      const targetZ = intersects.length > 0 ? intersects[0].point.z : 0;

      // Ignite burst sparks
      if (burstParticlesRef.current) {
        const { pos, vel, lifetimes, geometry } = burstParticlesRef.current;
        for (let i = 0; i < burstCount; i++) {
          pos[i * 3] = targetX;
          pos[i * 3 + 1] = targetY;
          pos[i * 3 + 2] = targetZ;

          const speed = 0.05 + Math.random() * 0.12;
          const theta = Math.random() * Math.PI * 2;
          const phi = Math.acos(2 * Math.random() - 1);
          vel[i * 3] = Math.sin(phi) * Math.cos(theta) * speed;
          vel[i * 3 + 1] = Math.sin(phi) * Math.sin(theta) * speed;
          vel[i * 3 + 2] = Math.cos(phi) * speed;
          lifetimes[i] = 1.0;
        }
        geometry.attributes.position.needsUpdate = true;
      }
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);

    // 11. Animation Loop with Software WebGL Guard (afterDraw pattern)
    let animationFrameId = 0;
    const startTime = performance.now();
    let lastTime = startTime;

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          animationFrameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          animationFrameId = window.setTimeout(cb, 80);
        }
      };
      animationFrameId = window.setTimeout(poll, 5);
    }

    const animate = () => {
      const now = performance.now();
      const delta = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;
      const elapsed = (now - startTime) / 1000;

      // Rotate group and pulsating energy core
      knotGroup.rotation.y = elapsed * 0.35;
      knotGroup.rotation.x = Math.sin(elapsed * 0.25) * 0.2;
      coreMesh.rotation.y = -elapsed * 0.8;
      coreMesh.scale.setScalar(1 + Math.sin(elapsed * 4) * 0.08);

      // Animate ambient floating sparks
      const posAttr = sparkGeo.attributes.position as THREE.BufferAttribute;
      const posArray = posAttr.array as Float32Array;

      for (let i = 0; i < particleCount; i++) {
        posArray[i * 3 + 1] += particleVelocities[i * 3 + 1];
        posArray[i * 3] += Math.sin(elapsed + i) * 0.002;

        // Reset if float out of bounds
        if (posArray[i * 3 + 1] > 5) {
          posArray[i * 3 + 1] = -4;
        }
      }
      posAttr.needsUpdate = true;

      // Animate click burst sparks
      if (burstParticlesRef.current) {
        const { pos, vel, lifetimes, geometry } = burstParticlesRef.current;
        let activeAny = false;
        for (let i = 0; i < burstCount; i++) {
          if (lifetimes[i] > 0) {
            activeAny = true;
            lifetimes[i] -= delta * 1.5;
            pos[i * 3] += vel[i * 3];
            pos[i * 3 + 1] += vel[i * 3 + 1];
            pos[i * 3 + 2] += vel[i * 3 + 2];
            vel[i * 3 + 1] -= 0.001; // subtle gravity
          } else {
            pos[i * 3] = 999; // move off-screen
          }
        }
        if (activeAny) {
          geometry.attributes.position.needsUpdate = true;
        }
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(animate);
      } else {
        animationFrameId = requestAnimationFrame(animate);
      }
    };

    animate();

    // 12. Handle Window Resize
    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = container.clientHeight || 650;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };

    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      cancelAnimationFrame(animationFrameId);
      clearTimeout(animationFrameId);

      // Clean disposal
      knotGeometry.dispose();
      knotMaterial.dispose();
      coreGeo.dispose();
      coreMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      sparkGeo.dispose();
      sparkMat.dispose();
      burstGeo.dispose();
      burstMat.dispose();
      pTexture.dispose();
      shadowTexture.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode) {
        renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Update Wireframe mode
  useEffect(() => {
    if (materialRef.current) {
      materialRef.current.wireframe = wireframe;
    }
  }, [wireframe]);

  // Update Auto-rotation
  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate;
    }
  }, [autoRotate]);

  // Update Theme Color
  useEffect(() => {
    if (!materialRef.current || !sparkPointsRef.current) return;
    const sparkMat = sparkPointsRef.current.material as THREE.PointsMaterial;

    if (activeTheme === 'amber') {
      _colorA.setHex(0xd97706);
      materialRef.current.color = _colorA;
      materialRef.current.emissive.setHex(0x78350f);
      sparkMat.color.setHex(0xfbbf24);
    } else if (activeTheme === 'cyan') {
      _colorA.setHex(0x0284c7);
      materialRef.current.color = _colorA;
      materialRef.current.emissive.setHex(0x0c4a6e);
      sparkMat.color.setHex(0x38bdf8);
    } else if (activeTheme === 'solar') {
      _colorA.setHex(0xe11d48);
      materialRef.current.color = _colorA;
      materialRef.current.emissive.setHex(0x881337);
      sparkMat.color.setHex(0xfb7185);
    }
  }, [activeTheme]);

  const isHe = lang === 'he';

  return (
    <div className="relative w-full h-[620px] lg:h-[720px] overflow-hidden bg-neutral-950 border-b border-neutral-800">
      {/* 3D WebGL Canvas Mount Container */}
      <div ref={mountRef} className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Hero Headline Overlay (Clean non-occluding typography) */}
      <div className="absolute top-8 inset-x-0 pointer-events-none z-10 flex flex-col items-center text-center px-4">
        <div className="inline-flex items-center gap-2 text-xs font-mono text-amber-400/90 mb-3 tracking-widest uppercase">
          <span>{isHe ? 'מנוע אימון בינה מלאכותית' : 'Autonomous AI Model Pipeline'}</span>
          <span aria-hidden="true">·</span>
          <span>{isHe ? 'זַהַר-איי (zami-A-i)' : 'SparkAI'}</span>
        </div>
        <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white max-w-4xl text-balance drop-shadow-md">
          {isHe
            ? 'הפיכת נתונים גולמיים לבינה מכווננת בלחיצה אחת'
            : 'Turn Raw Datasets into Fine-Tuned AI Power'}
        </h1>
        <p className="mt-4 text-base sm:text-lg text-neutral-300 max-w-2xl text-balance">
          {isHe
            ? 'זַהַר-איי – כל מאגר נתונים, כל מודל, ניצוץ אחד של גאונות. אימון LoRA מואץ, בדיקת PII מובנית והסקה מבודדת.'
            : 'SparkAI – every dataset, every model, one flicker of brilliance. Automatic PII quarantine, LoRA acceleration, and safe isolated inference.'}
        </p>

        {/* Primary Call to Action */}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-4 pointer-events-auto">
          <button
            onClick={onStartCourse}
            className="px-6 py-3 text-sm font-semibold text-neutral-950 bg-gradient-to-r from-amber-400 to-amber-500 rounded-lg hover:from-amber-300 hover:to-amber-400 shadow-lg shadow-amber-500/20 transition-all cursor-pointer whitespace-nowrap active:scale-95"
          >
            {isHe ? 'התחל עכשיו ב-$310' : 'Start for $310 · Full Engine License'}
          </button>
          <span className="text-xs text-neutral-400 font-mono">
            {isHe ? 'כולל גישה לקוד, דוקר ומשאבי הדרכה' : 'Includes FastAPI + Docker + Weights Registry'}
          </span>
        </div>
      </div>

      {/* Floating Interaction Hint (Discreet corner) */}
      <div className="absolute top-4 right-4 z-10 hidden sm:flex items-center gap-2 text-xs font-mono text-neutral-400 bg-neutral-900/70 border border-neutral-800 rounded-md px-3 py-1.5 pointer-events-none">
        <Sparkles className="w-3.5 h-3.5 text-amber-400" />
        <span>{isHe ? 'לחץ על הצורה לשחרור ניצוצות · גרור לסיבוב' : 'Click mesh for spark burst · Drag to rotate'}</span>
      </div>

      {/* Collapsible Unified Bottom Control Dock (Compliant with Three.js Skill layout) */}
      <div className="absolute bottom-5 left-1/2 -translate-x-1/2 z-20 w-[94%] max-w-3xl">
        {/* Collapse Toggle Tab */}
        <div className="flex justify-center -mb-px">
          <button
            onClick={() => setIsControlsOpen(!isControlsOpen)}
            className="flex items-center gap-1.5 px-3 py-1 text-xs font-medium text-neutral-300 bg-neutral-900/90 hover:bg-neutral-800 border-t border-x border-neutral-700 rounded-t-lg transition-colors cursor-pointer"
          >
            {isControlsOpen ? (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span>{isHe ? 'הסתר בקרת תלת-ממד' : 'Hide 3D Controls'}</span>
              </>
            ) : (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                <span>{isHe ? 'הצג בקרת תלת-ממד' : 'Show 3D Controls'}</span>
              </>
            )}
          </button>
        </div>

        {/* Dock Surface */}
        {isControlsOpen && (
          <div className="p-3 bg-neutral-900/95 border border-neutral-700 rounded-xl shadow-2xl backdrop-blur-md flex flex-wrap items-center justify-between gap-4">
            {/* Color Swatches */}
            <div className="flex items-center gap-2">
              <span className="text-xs text-neutral-400 font-mono">{isHe ? 'ערכת גוונים:' : 'Finish:'}</span>
              <button
                onClick={() => setActiveTheme('amber')}
                className={`px-2.5 py-1 text-xs rounded-md font-medium transition-colors cursor-pointer ${
                  activeTheme === 'amber'
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                {isHe ? 'זהב זַהַר' : 'Spark Amber'}
              </button>
              <button
                onClick={() => setActiveTheme('cyan')}
                className={`px-2.5 py-1 text-xs rounded-md font-medium transition-colors cursor-pointer ${
                  activeTheme === 'cyan'
                    ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                {isHe ? 'ציאן קוואנטי' : 'Electric Cyan'}
              </button>
              <button
                onClick={() => setActiveTheme('solar')}
                className={`px-2.5 py-1 text-xs rounded-md font-medium transition-colors cursor-pointer ${
                  activeTheme === 'solar'
                    ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                    : 'text-neutral-400 hover:text-white'
                }`}
              >
                {isHe ? 'להבת פלזמה' : 'Solar Plasma'}
              </button>
            </div>

            {/* Wireframe Toggle */}
            <div className="flex items-center gap-2">
              <button
                onClick={() => setWireframe(!wireframe)}
                className={`px-3 py-1 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                  wireframe
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                    : 'bg-neutral-800 text-neutral-300 border-neutral-700 hover:border-neutral-600'
                }`}
              >
                {wireframe ? (isHe ? 'מצב מלא' : 'PBR Surface') : (isHe ? 'רשת Wireframe' : 'Wireframe')}
              </button>

              {/* Auto-Rotate Toggle */}
              <button
                onClick={() => setAutoRotate(!autoRotate)}
                className={`px-3 py-1 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                  autoRotate
                    ? 'bg-neutral-800 text-neutral-200 border-neutral-700'
                    : 'bg-neutral-800/40 text-neutral-500 border-neutral-800'
                }`}
              >
                {autoRotate ? (isHe ? 'סיבוב פעיל' : 'Rotating') : (isHe ? 'מושהה' : 'Paused')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
