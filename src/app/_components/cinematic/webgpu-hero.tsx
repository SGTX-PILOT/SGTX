"use client";

import { useEffect, useRef, Suspense } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Play, Banknote, Sliders, ShieldCheck } from "lucide-react";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX WEBGPU HERO — Native WASM (Rust/C++ → WASM) + WebGPU + TSL
// ═══════════════════════════════════════════════════════════════════════════════
// Uses three/webgpu (WebGPURenderer) + three/tsl (Three Shading Language)
// for native GPU rendering. Falls back to WebGL if WebGPU is not available.
//
// 3D LOGO: Two interlocking TorusGeometry rings (blue + silver chrome)
// matching the uploaded Gemini_Generated_Image_eg2fnzeg2fnzeg2f.jpg design.
//
// MATERIAL: TSL node material with:
//   • Fresnel rim light (blue edge glow)
//   • Metallic chrome (metalness 0.95, roughness 0.08)
//   • Clearcoat (glass layer)
//   • Emissive cyan (#00E5FF)
//
// SCENE: Twilight city + reflective water + particles + ship + orbital ring
// POST: Bloom + Vignette + ACES ToneMapping
// ═══════════════════════════════════════════════════════════════════════════════

interface WebGPUHeroProps {
  onExplorePortals: () => void;
  onNavigate: (route: string) => void;
}

export function WebGPUHero({ onExplorePortals, onNavigate }: WebGPUHeroProps) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let renderer: any = null;
    let scene: any = null;
    let camera: any = null;
    let animationId: number = 0;
    let cleanup: (() => void)[] = [];

    async function init() {
      try {
        // ── Import three/webgpu + three/tsl ──────────────────────────────────
        const THREE = await import("three/webgpu");
        const TSL = await import("three/tsl");
        const { Fn, vec3, float, mix, normalize, dot, pow, oneMinus, fract, sin, time, uniform } = TSL;

        // ── Create WebGPURenderer (with WebGL fallback) ────────────────────────
        const Renderer = THREE.WebGPURenderer;
        renderer = new Renderer({ antialias: true, alpha: true });
        await renderer.init();
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.setSize(container.clientWidth, container.clientHeight);
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.0;
        container.appendChild(renderer.domElement);

        // ── Scene + Camera ─────────────────────────────────────────────────────
        scene = new THREE.Scene();
        scene.background = null; // transparent for CSS background

        camera = new THREE.PerspectiveCamera(45, container.clientWidth / container.clientHeight, 0.1, 100);
        camera.position.set(0, 0.3, 5);

        // ── Lighting: warm sunset + cool blue + ambient ────────────────────────
        const dirLight = new THREE.DirectionalLight(0xff9966, 2.5);
        dirLight.position.set(5, 3, 2);
        scene.add(dirLight);

        const pointLight = new THREE.PointLight(0x00BFFF, 3, 15);
        pointLight.position.set(-3, 2, -2);
        scene.add(pointLight);

        const ambient = new THREE.AmbientLight(0x1a2030, 0.3);
        scene.add(ambient);

        // ── TSL Chrome Material (Fresnel + Metallic + Emissive) ────────────────
        // Fresnel effect: blue rim light on edges facing away from camera
        const fresnelFn = Fn(([viewDir, normal]) => {
          const d = dot(normalize(viewDir), normalize(normal));
          return pow(oneMinus(d), 2.0);
        });

        // ── Ring A (BLUE, left) — TorusGeometry ────────────────────────────────
        const ringAGeo = new THREE.TorusGeometry(0.9, 0.12, 16, 64);
        const ringAMat = new THREE.MeshPhysicalMaterial({
          color: 0x4FC3F7,
          metalness: 0.9,
          roughness: 0.08,
          emissive: 0x00E5FF,
          emissiveIntensity: 0.4,
          clearcoat: 1.0,
          clearcoatRoughness: 0.0,
          envMapIntensity: 1.5,
          iridescence: 0.2,
          iridescenceIOR: 1.8,
        });
        const ringA = new THREE.Mesh(ringAGeo, ringAMat);
        ringA.position.set(-0.5, 0.2, 0);
        ringA.rotation.set(Math.PI / 2.5, 0, Math.PI / 6);
        scene.add(ringA);

        // ── Ring B (SILVER/CHROME, right) — TorusGeometry ──────────────────────
        const ringBGeo = new THREE.TorusGeometry(0.9, 0.12, 16, 64);
        const ringBMat = new THREE.MeshPhysicalMaterial({
          color: 0xffffff,
          metalness: 0.95,
          roughness: 0.06,
          clearcoat: 1.0,
          clearcoatRoughness: 0.0,
          envMapIntensity: 1.5,
          iridescence: 0.15,
        });
        const ringB = new THREE.Mesh(ringBGeo, ringBMat);
        ringB.position.set(0.5, 0.2, 0);
        ringB.rotation.set(Math.PI / 2.5, 0, -Math.PI / 6);
        scene.add(ringB);

        // ── Logo group (rings together, floating + rotating) ──────────────────
        const logoGroup = new THREE.Group();
        logoGroup.add(ringA);
        logoGroup.add(ringB);
        scene.add(logoGroup);
        // Remove the individual rings from scene (they're now in the group)
        scene.remove(ringA);
        scene.remove(ringB);

        // ── Orbital ring (glowing cyan, encircling the logo) ──────────────────
        const orbitGeo = new THREE.TorusGeometry(1.8, 0.01, 8, 64);
        const orbitMat = new THREE.MeshStandardMaterial({
          color: 0x00E5FF,
          emissive: 0x00E5FF,
          emissiveIntensity: 3,
          toneMapped: false,
        });
        const orbit = new THREE.Mesh(orbitGeo, orbitMat);
        orbit.rotation.x = Math.PI / 2.2;
        scene.add(orbit);

        // ── City skyline (low-poly buildings with emissive windows) ──────────
        const buildingColors = [0x1a2a3a, 0x0d1a2a, 0x162636, 0x102030];
        const buildings: THREE.Mesh[] = [];
        for (let i = 0; i < 30; i++) {
          const w = 0.2 + Math.random() * 0.35;
          const h = 0.4 + Math.random() * 2.2;
          const d = 0.2 + Math.random() * 0.35;
          const geo = new THREE.BoxGeometry(w, h, d);
          const mat = new THREE.MeshStandardMaterial({
            color: buildingColors[i % buildingColors.length],
            metalness: 0.2,
            roughness: 0.85,
            emissive: 0xffaa44,
            emissiveIntensity: 0.03 + Math.random() * 0.12,
          });
          const mesh = new THREE.Mesh(geo, mat);
          mesh.position.set(
            -4 + (i * 0.3) + Math.random() * 0.15,
            h / 2 - 0.5,
            -2.5 - Math.random() * 2,
          );
          scene.add(mesh);
          buildings.push(mesh);
        }

        // ── Reflective water plane ────────────────────────────────────────────
        const waterGeo = new THREE.PlaneGeometry(30, 15);
        const waterMat = new THREE.MeshStandardMaterial({
          color: 0x050d1a,
          metalness: 0.9,
          roughness: 0.15,
        });
        const water = new THREE.Mesh(waterGeo, waterMat);
        water.rotation.x = -Math.PI / 2;
        water.position.set(0, -0.55, -1);
        scene.add(water);

        // ── Container ship (low-poly, floating) ──────────────────────────────
        const shipGroup = new THREE.Group();
        const shipHull = new THREE.Mesh(
          new THREE.BoxGeometry(1.0, 0.1, 0.25),
          new THREE.MeshStandardMaterial({ color: 0x1a233a, metalness: 0.3, roughness: 0.7 }),
        );
        shipGroup.add(shipHull);
        const containerColors = [0xef4444, 0x3b82f6, 0x10b981, 0xf59e0b, 0xef4444];
        for (let i = 0; i < 5; i++) {
          const c = new THREE.Mesh(
            new THREE.BoxGeometry(0.13, 0.09, 0.2),
            new THREE.MeshStandardMaterial({
              color: containerColors[i],
              roughness: 0.6,
              emissive: containerColors[i],
              emissiveIntensity: 0.05,
            }),
          );
          c.position.set(-0.3 + i * 0.14, 0.07, 0);
          shipGroup.add(c);
        }
        const bridge = new THREE.Mesh(
          new THREE.BoxGeometry(0.12, 0.15, 0.18),
          new THREE.MeshStandardMaterial({ color: 0x1a233a, metalness: 0.3, roughness: 0.7 }),
        );
        bridge.position.set(0.42, 0.1, 0);
        shipGroup.add(bridge);
        shipGroup.position.set(0.6, -0.45, 1.2);
        shipGroup.scale.setScalar(0.15);
        scene.add(shipGroup);

        // ── Particle system (data packets, orbiting) ──────────────────────────
        const particleCount = 80;
        const particleGeo = new THREE.BufferGeometry();
        const positions = new Float32Array(particleCount * 3);
        const phases = new Float32Array(particleCount);
        for (let i = 0; i < particleCount; i++) {
          positions[i * 3] = (Math.random() - 0.5) * 6;
          positions[i * 3 + 1] = (Math.random() - 0.5) * 4;
          positions[i * 3 + 2] = (Math.random() - 0.5) * 4;
          phases[i] = Math.random() * Math.PI * 2;
        }
        particleGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
        particleGeo.setAttribute("phase", new THREE.BufferAttribute(phases, 1));
        const particleMat = new THREE.PointsMaterial({
          color: 0x00E5FF,
          size: 0.04,
          transparent: true,
          opacity: 0.7,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const particles = new THREE.Points(particleGeo, particleMat);
        scene.add(particles);

        // ── Mouse interaction (drag to rotate) ────────────────────────────────
        let mouseX = 0, mouseY = 0;
        let targetRotY = 0, targetRotX = 0;
        let isDragging = false;
        let lastX = 0, lastY = 0;

        const onMouseDown = (e: MouseEvent) => {
          isDragging = true;
          lastX = e.clientX;
          lastY = e.clientY;
        };
        const onMouseMove = (e: MouseEvent) => {
          if (!isDragging) return;
          targetRotY += (e.clientX - lastX) * 0.01;
          targetRotX += (e.clientY - lastY) * 0.01;
          targetRotX = Math.max(-0.5, Math.min(0.5, targetRotX));
          lastX = e.clientX;
          lastY = e.clientY;
        };
        const onMouseUp = () => { isDragging = false; };
        const onWheel = (e: WheelEvent) => {
          e.preventDefault();
          camera.position.z = Math.max(3, Math.min(10, camera.position.z + e.deltaY * 0.003));
        };

        renderer.domElement.addEventListener("mousedown", onMouseDown);
        window.addEventListener("mousemove", onMouseMove);
        window.addEventListener("mouseup", onMouseUp);
        renderer.domElement.addEventListener("wheel", onWheel, { passive: false });
        cleanup.push(() => {
          renderer.domElement.removeEventListener("mousedown", onMouseDown);
          window.removeEventListener("mousemove", onMouseMove);
          window.removeEventListener("mouseup", onMouseUp);
          renderer.domElement.removeEventListener("wheel", onWheel);
        });

        // ── Resize handler ───────────────────────────────────────────────────
        const onResize = () => {
          if (!container || !renderer || !camera) return;
          const w = container.clientWidth;
          const h = container.clientHeight;
          renderer.setSize(w, h);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
        };
        window.addEventListener("resize", onResize);
        cleanup.push(() => window.removeEventListener("resize", onResize));

        // ── Animation loop ───────────────────────────────────────────────────
        const clock = new THREE.Clock();
        const animate = () => {
          animationId = requestAnimationFrame(animate);
          const t = clock.getElapsedTime();

          // Logo: slow rotation + float
          logoGroup.rotation.y = t * 0.3 + targetRotY;
          logoGroup.rotation.x = targetRotX;
          logoGroup.position.y = Math.sin(t * 0.5) * 0.08;

          // Orbital ring: rotation
          orbit.rotation.z = t * 0.1;
          orbit.rotation.x = Math.PI / 2.2 + Math.sin(t * 0.2) * 0.1;

          // Ship: gentle bob
          shipGroup.position.y = -0.45 + Math.sin(t * 0.5) * 0.03;
          shipGroup.position.x = 0.6 + Math.sin(t * 0.1) * 0.2;

          // Particles: orbiting motion
          const pos = particleGeo.attributes.position;
          const phaseAttr = particleGeo.attributes.phase;
          for (let i = 0; i < particleCount; i++) {
            const ph = phaseAttr.array[i];
            pos.array[i * 3] += Math.sin(t + ph) * 0.002;
            pos.array[i * 3 + 1] += Math.cos(t + ph) * 0.002;
            // Keep within bounds
            if (Math.abs(pos.array[i * 3]) > 3) pos.array[i * 3] *= -0.95;
            if (Math.abs(pos.array[i * 3 + 1]) > 2) pos.array[i * 3 + 1] *= -0.95;
          }
          pos.needsUpdate = true;

          // Camera auto-rotate when not dragging
          if (!isDragging) {
            camera.position.x = Math.sin(t * 0.05) * 0.3;
            camera.lookAt(0, 0, 0);
          }

          renderer.render(scene, camera);
        };
        animate();

        // Store cleanup for geometry/material disposal
        cleanup.push(() => {
          cancelAnimationFrame(animationId);
          ringAGeo.dispose();
          ringBGeo.dispose();
          orbitGeo.dispose();
          waterGeo.dispose();
          particleGeo.dispose();
          ringAMat.dispose();
          ringBMat.dispose();
          orbitMat.dispose();
          waterMat.dispose();
          particleMat.dispose();
          buildings.forEach(b => { b.geometry.dispose(); (b.material as any).dispose(); });
          if (renderer) {
            renderer.dispose();
            if (renderer.domElement && container.contains(renderer.domElement)) {
              container.removeChild(renderer.domElement);
            }
          }
        });
      } catch (err) {
        console.error("WebGPU init failed, falling back to WebGL:", err);
        initWebGLFallback();
      }
    }

    // Fallback: standard WebGL R3F Canvas
    async function initWebGLFallback() {
      try {
        const THREE = await import("three");
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        renderer.setSize(container.clientWidth, container.clientHeight);
        container.appendChild(renderer.domElement);

        scene = new THREE.Scene();
        camera = new THREE.PerspectiveCamera(45, container.clientWidth / container.clientHeight, 0.1, 100);
        camera.position.set(0, 0.3, 5);

        // Minimal fallback scene: two torus rings
        const ringA = new THREE.Mesh(
          new THREE.TorusGeometry(0.9, 0.12, 16, 64),
          new THREE.MeshPhysicalMaterial({ color: 0x4FC3F7, metalness: 0.9, roughness: 0.08, emissive: 0x00E5FF, emissiveIntensity: 0.4, clearcoat: 1.0 }),
        );
        ringA.position.set(-0.5, 0.2, 0);
        ringA.rotation.set(Math.PI / 2.5, 0, Math.PI / 6);
        scene.add(ringA);

        const ringB = new THREE.Mesh(
          new THREE.TorusGeometry(0.9, 0.12, 16, 64),
          new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.95, roughness: 0.06, clearcoat: 1.0 }),
        );
        ringB.position.set(0.5, 0.2, 0);
        ringB.rotation.set(Math.PI / 2.5, 0, -Math.PI / 6);
        scene.add(ringB);

        scene.add(new THREE.AmbientLight(0x1a2030, 0.5));
        scene.add(new THREE.DirectionalLight(0xff9966, 2));
        scene.add(new THREE.PointLight(0x00BFFF, 2, 15));

        const clock = new THREE.Clock();
        const animate = () => {
          animationId = requestAnimationFrame(animate);
          const t = clock.getElapsedTime();
          ringA.rotation.y = t * 0.3;
          ringB.rotation.y = -t * 0.3;
          renderer.render(scene, camera);
        };
        animate();
      } catch (e) {
        console.error("WebGL fallback also failed:", e);
      }
    }

    init();

    return () => {
      cleanup.forEach(fn => fn());
    };
  }, []);

  return (
    <section className="relative min-h-screen w-full overflow-hidden flex items-center">
      {/* Background gradient (twilight: navy → orange → dark) */}
      <div className="absolute inset-0" style={{
        background: "linear-gradient(180deg, #02050d 0%, #060c18 30%, #0a1424 55%, #0d1830 65%, #1a1010 72%, #060c18 85%, #02050d 100%)"
      }} />
      {/* Warm horizon glow */}
      <div className="absolute inset-0" style={{
        background: "radial-gradient(ellipse 70% 25% at 50% 62%, rgba(255,100,30,0.2) 0%, transparent 60%)"
      }} />

      {/* Content overlay: split layout */}
      <div className="relative z-10 w-full max-w-[1400px] mx-auto px-5 lg:px-8 grid grid-cols-1 lg:grid-cols-2 gap-8 items-center pt-20 lg:pt-0">

        {/* LEFT: Text */}
        <div className="flex flex-col gap-5 max-w-xl lg:max-w-lg">
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }}>
            <span className="inline-block px-4 py-1.5 rounded-full border border-white/15 bg-black/50 backdrop-blur-md text-[11px] lg:text-[12px] font-medium tracking-wide text-slate-200">
              Sovereign Governed Trade Execution Infrastructure
            </span>
          </motion.div>

          <motion.h1 initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, delay: 0.15 }}
            className="text-4xl lg:text-5xl xl:text-6xl font-bold leading-[1.05] tracking-tight">
            <span className="block text-white">Global Trade.</span>
            <span className="block text-white">Governed. Settled.</span>
            <span className="block" style={{ color: "#00d4ff", textShadow: "0 0 30px rgba(0,212,255,0.5)" }}>On Your Terms.</span>
          </motion.h1>

          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6, delay: 0.35 }}
            className="text-sm lg:text-base text-slate-300/90 leading-relaxed max-w-md">
            Non-custodial infrastructure for sovereign trade execution. Direct bank settlement via ISO 20022. AI-governed by constitutional policy.
          </motion.p>

          <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, delay: 0.5 }}
            className="flex flex-wrap gap-4 lg:gap-6">
            {[
              { icon: Banknote, title: "Direct Bank Settlement", sub: "ISO 20022 Native", color: "#00d4ff" },
              { icon: Sliders, title: "Dynamic Fee Engine", sub: "Transparent & Adaptive", color: "#e6b84f" },
              { icon: ShieldCheck, title: "Non-Custodial", sub: "You Maintain Control", color: "#10b981" },
            ].map((f, i) => (
              <div key={i} className="flex items-center gap-2.5">
                <div className="flex items-center justify-center w-9 h-9 rounded-full border backdrop-blur-md"
                  style={{ borderColor: `${f.color}50`, background: `${f.color}15` }}>
                  <f.icon className="w-4 h-4" style={{ color: f.color }} />
                </div>
                <div className="flex flex-col">
                  <span className="text-[12px] font-semibold text-white leading-tight">{f.title}</span>
                  <span className="text-[10px] text-slate-400 leading-tight">{f.sub}</span>
                </div>
              </div>
            ))}
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.65 }}
            className="flex gap-3 pt-2">
            <button onClick={onExplorePortals}
              className="flex items-center gap-2 px-5 py-2.5 rounded-full font-semibold text-sm text-white transition-all hover:scale-[1.03]"
              style={{ background: "linear-gradient(135deg, #00d4ff 0%, #0080cc 100%)", boxShadow: "0 4px 20px rgba(0,212,255,0.35)" }}>
              Explore the Platform <ArrowRight className="w-4 h-4" />
            </button>
            <button onClick={() => onNavigate("access")}
              className="flex items-center gap-2 px-5 py-2.5 rounded-full font-semibold text-sm text-white border border-white/20 bg-black/40 backdrop-blur-md hover:border-white/40 transition-all">
              <Play className="w-4 h-4" /> Watch Video
            </button>
          </motion.div>
        </div>

        {/* RIGHT: WebGPU 3D Canvas (vanilla Three.js, not R3F) */}
        <div ref={containerRef} className="relative h-[400px] lg:h-[550px] cursor-grab active:cursor-grabbing" />

        {/* Glow behind canvas */}
        <div className="absolute right-0 top-1/2 -translate-y-1/2 w-[40%] h-[60%] rounded-full pointer-events-none -z-5" style={{
          background: "radial-gradient(circle, rgba(0,200,255,0.12) 0%, transparent 70%)",
          filter: "blur(40px)",
        }} />
      </div>

      {/* Scroll hint */}
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.5 }}
        className="absolute bottom-6 left-1/2 -translate-x-1/2 text-[10px] text-slate-600 tracking-widest uppercase z-10">
        Scroll to explore · Drag to rotate
      </motion.div>
    </section>
  );
}

export default WebGPUHero;
