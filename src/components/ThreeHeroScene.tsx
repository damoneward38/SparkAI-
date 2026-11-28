import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Cpu, Sparkles } from 'lucide-react';
import { StudioControls } from './StudioControls';
import { STUDIO_PALETTES } from '../three/StudioSettings';
import { useStudioControls } from '../three/useStudioControls';
import { SparkBurstController } from '../three/SparkBurst';
import { createSparkGlowTexture, SparkParticleSystem } from '../three/SparkParticleSystem';
import type { Language } from '../types';

interface ThreeHeroSceneProps {
  onStartCourse?: () => void;
  lang?: Language;
}

const _colorTemp = new THREE.Color();

export const ThreeHeroScene: React.FC<ThreeHeroSceneProps> = ({ onStartCourse, lang = 'en' }) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const [webglUnavailable, setWebglUnavailable] = useState(false);

  const {
    theme,
    wireframe,
    autoRotate,
    controlsOpen,
    prefersReducedMotion,
    setTheme,
    toggleWireframe,
    toggleAutoRotate,
    toggleControlsOpen,
  } = useStudioControls();

  const materialRef = useRef<THREE.MeshPhysicalMaterial | null>(null);
  const ringMatRef = useRef<THREE.MeshBasicMaterial | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const sparkSystemRef = useRef<SparkParticleSystem | null>(null);
  const burstControllerRef = useRef<SparkBurstController | null>(null);
  const reducedMotionRef = useRef(prefersReducedMotion);

  useEffect(() => {
    reducedMotionRef.current = prefersReducedMotion;
  }, [prefersReducedMotion]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Detect WebGL capability cleanly before instantiating renderer
    let hasWebgl = false;
    let isSoftwareGl = false;
    try {
      const testCanvas = document.createElement('canvas');
      const gl =
        (testCanvas.getContext('webgl2') as WebGL2RenderingContext | null) ||
        (testCanvas.getContext('webgl') as WebGLRenderingContext | null);
      if (gl) {
        hasWebgl = true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      }
    } catch {
      hasWebgl = false;
    }

    if (!hasWebgl) {
      setWebglUnavailable(true);
      return;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      setWebglUnavailable(true);
      return;
    }

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || 650;
    const scene = new THREE.Scene();

    scene.background = new THREE.Color(0x0a0a0c);
    scene.fog = new THREE.FogExp2(0x0a0a0c, 0.05);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.set(0, 1.2, 8.5);

    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFShadowMap;

    container.appendChild(renderer.domElement);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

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

    const knotGroup = new THREE.Group();
    scene.add(knotGroup);

    const initialPalette = STUDIO_PALETTES[theme];
    const knotGeometry = new THREE.TorusKnotGeometry(1.6, 0.45, 220, 36, 2, 3);
    const knotMaterial = new THREE.MeshPhysicalMaterial({
      color: initialPalette.knotColorHex,
      emissive: initialPalette.knotEmissiveHex,
      emissiveIntensity: 0.35,
      roughness: 0.22,
      metalness: 0.88,
      clearcoat: 0.8,
      clearcoatRoughness: 0.15,
      wireframe,
    });
    materialRef.current = knotMaterial;

    const knotMesh = new THREE.Mesh(knotGeometry, knotMaterial);
    knotMesh.castShadow = !isSoftwareGl;
    knotMesh.receiveShadow = !isSoftwareGl;
    knotGroup.add(knotMesh);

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

    const ringGeo = new THREE.TorusGeometry(2.8, 0.02, 16, 100);
    const ringMat = new THREE.MeshBasicMaterial({
      color: initialPalette.ringColorHex,
      transparent: true,
      opacity: 0.4,
    });
    ringMatRef.current = ringMat;
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.rotation.x = Math.PI / 2.3;
    knotGroup.add(ringMesh);

    // Contact shadow plane
    const shadowGeo = new THREE.PlaneGeometry(8, 8);
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 128;
    shadowCanvas.height = 128;
    const sCtx = shadowCanvas.getContext('2d');
    if (sCtx) {
      const gradient = sCtx.createRadialGradient(64, 64, 0, 64, 64, 64);
      gradient.addColorStop(0, 'rgba(0, 0, 0, 0.7)');
      gradient.addColorStop(0.5, 'rgba(0, 0, 0, 0.25)');
      gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
      sCtx.fillStyle = gradient;
      sCtx.fillRect(0, 0, 128, 128);
    }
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

    const pTexture = createSparkGlowTexture();
    const sparkSystem = new SparkParticleSystem(pTexture, isSoftwareGl ? 600 : 1200);
    sparkSystem.setColorHex(initialPalette.sparkColorHex);
    scene.add(sparkSystem.points);
    sparkSystemRef.current = sparkSystem;

    const burstController = new SparkBurstController(pTexture, 200);
    scene.add(burstController.points);
    burstControllerRef.current = burstController;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.05;
    controls.enableZoom = false;
    controls.autoRotate = autoRotate && !prefersReducedMotion;
    controls.autoRotateSpeed = 1.2;
    controls.maxPolarAngle = Math.PI * 0.65;
    controls.minPolarAngle = Math.PI * 0.3;
    controlsRef.current = controls;

    const raycaster = new THREE.Raycaster();
    const mouseVec = new THREE.Vector2();

    const handlePointerDown = (event: MouseEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      mouseVec.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      mouseVec.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(mouseVec, camera);
      const intersects = raycaster.intersectObject(knotMesh);
      const hit = intersects.length > 0 ? intersects[0].point : null;
      burstController.trigger(hit ? hit.x : 0, hit ? hit.y : 0, hit ? hit.z : 0);
    };
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);

    let animationFrameId = 0;
    let disposed = false;
    const startTime = performance.now();
    let lastTime = startTime;

    function afterDraw(cb: () => void) {
      if (disposed) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      if (!sync) {
        animationFrameId = window.setTimeout(cb, 80);
        return;
      }
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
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
      if (disposed) return;
      const now = performance.now();
      const delta = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;
      const elapsed = (now - startTime) / 1000;

      if (!reducedMotionRef.current) {
        knotGroup.rotation.y = elapsed * 0.35;
        knotGroup.rotation.x = Math.sin(elapsed * 0.25) * 0.2;
        coreMesh.rotation.y = -elapsed * 0.8;
        coreMesh.scale.setScalar(1 + Math.sin(elapsed * 4) * 0.08);
        sparkSystem.step(elapsed);
      }

      burstController.step(delta);
      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(animate);
      } else {
        animationFrameId = requestAnimationFrame(animate);
      }
    };

    animate();

    const handleResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || 650;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      disposed = true;
      window.removeEventListener('resize', handleResize);
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      cancelAnimationFrame(animationFrameId);
      clearTimeout(animationFrameId);

      controls.dispose();
      knotGeometry.dispose();
      knotMaterial.dispose();
      coreGeo.dispose();
      coreMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      shadowGeo.dispose();
      shadowMat.dispose();
      shadowTexture.dispose();
      sparkSystem.dispose();
      burstController.dispose();
      pTexture.dispose();
      envTarget.dispose();
      renderer.dispose();

      if (renderer.domElement.parentNode) {
        renderer.domElement.parentNode.removeChild(renderer.domElement);
      }
    };
  }, []);

  useEffect(() => {
    if (materialRef.current) {
      materialRef.current.wireframe = wireframe;
    }
  }, [wireframe]);

  useEffect(() => {
    if (controlsRef.current) {
      controlsRef.current.autoRotate = autoRotate && !prefersReducedMotion;
    }
  }, [autoRotate, prefersReducedMotion]);

  useEffect(() => {
    const pal = STUDIO_PALETTES[theme];
    if (materialRef.current) {
      _colorTemp.setHex(pal.knotColorHex);
      materialRef.current.color.copy(_colorTemp);
      materialRef.current.emissive.setHex(pal.knotEmissiveHex);
    }
    if (ringMatRef.current) {
      ringMatRef.current.color.setHex(pal.ringColorHex);
    }
    if (sparkSystemRef.current) {
      sparkSystemRef.current.setColorHex(pal.sparkColorHex);
    }
  }, [theme]);

  const isHe = lang === 'he';

  return (
    <div className="relative w-full h-[620px] lg:h-[720px] overflow-hidden bg-neutral-950 border-b border-neutral-800">
      {webglUnavailable ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-b from-neutral-950 via-neutral-900 to-neutral-950 px-6 text-center">
          <div className="w-24 h-24 rounded-full border border-amber-500/40 bg-amber-500/10 flex items-center justify-center mb-6">
            <Cpu className="w-10 h-10 text-amber-400" />
          </div>
          <p className="text-xs font-mono text-amber-400 uppercase tracking-widest mb-2">
            WebGL Unavailable — Accessible Studio Fallback
          </p>
        </div>
      ) : (
        <div ref={mountRef} className="absolute inset-0 w-full h-full cursor-grab active:cursor-grabbing" />
      )}

      {/* Hero Headline Overlay */}
      <div className="absolute top-8 inset-x-0 pointer-events-none z-10 flex flex-col items-center text-center px-4">
        <div className="inline-flex items-center gap-2 text-xs font-mono text-amber-400/90 mb-3 tracking-widest uppercase">
          <span>{isHe ? 'מנוע אימון בינה מלאכותית' : 'Persisted AI Fine-Tuning Pipeline'}</span>
          <span aria-hidden="true">·</span>
          <span>{isHe ? 'זַהַר-איי (zami-A-i)' : 'SparkAI'}</span>
        </div>
        <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white max-w-4xl text-balance drop-shadow-md">
          {isHe
            ? 'הפיכת נתונים גולמיים לבינה מכווננת בלחיצה אחת'
            : 'Turn Raw Datasets into Verified Fine-Tuned Models'}
        </h1>
        <p className="mt-4 text-base sm:text-lg text-neutral-300 max-w-2xl text-balance">
          {isHe
            ? 'זַהַר-איי – כל מאגר נתונים, כל מודל, ניצוץ אחד של גאונות. סריקת PII, אימון LoRA והסקה מבודדת.'
            : 'SparkAI – every dataset, every model, one flicker of brilliance. PII quarantine, deterministic splits, CPU LoRA training, and isolated inference.'}
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-4 pointer-events-auto">
          <button
            type="button"
            onClick={onStartCourse}
            className="px-6 py-3 text-sm font-semibold text-neutral-950 bg-gradient-to-r from-amber-400 to-amber-500 rounded-lg hover:from-amber-300 hover:to-amber-400 shadow-lg shadow-amber-500/20 transition-all cursor-pointer whitespace-nowrap active:scale-95"
          >
            {isHe ? 'התחל עכשיו ב-$310' : 'Start for $310'}
          </button>
          <span className="text-xs text-neutral-400 font-mono">
            {isHe
              ? 'קוד מלא + סביבת Node/SQLite + תבניות Docker'
              : 'Full Source License + SQLite Runtime + Docker Templates'}
          </span>
        </div>
      </div>

      {!webglUnavailable && (
        <div className="absolute top-4 right-4 z-10 hidden sm:flex items-center gap-2 text-xs font-mono text-neutral-400 bg-neutral-900/70 border border-neutral-800 rounded-md px-3 py-1.5 pointer-events-none">
          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
          <span>
            {prefersReducedMotion
              ? 'Reduced motion active · Drag to orbit · Click for burst'
              : isHe
              ? 'לחץ על הצורה לשחרור ניצוצות · גרור לסיבוב'
              : 'Click mesh for spark burst · Drag to rotate'}
          </span>
        </div>
      )}

      {!webglUnavailable && (
        <StudioControls
          lang={lang}
          theme={theme}
          wireframe={wireframe}
          autoRotate={autoRotate}
          controlsOpen={controlsOpen}
          onSelectTheme={setTheme}
          onToggleWireframe={toggleWireframe}
          onToggleAutoRotate={toggleAutoRotate}
          onToggleControlsOpen={toggleControlsOpen}
        />
      )}
    </div>
  );
};
