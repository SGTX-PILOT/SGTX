"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { Environment, Float, Sparkles, Stars, ContactShadows, MeshReflectorMaterial, OrbitControls } from "@react-three/drei";
import { EffectComposer, Bloom, Vignette, ToneMapping, BrightnessContrast } from "@react-three/postprocessing";
import { useMemo, useRef, Suspense } from "react";
import * as THREE from "three";
import { motion } from "framer-motion";
import { ArrowRight, Play, Banknote, Sliders, ShieldCheck } from "lucide-react";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX HERO — Highest-tech realistic 3D graphics (PBR + Environment + Bloom)
// ═══════════════════════════════════════════════════════════════════════════════

// ─── Two interlocking chrome rings (the SGTX logo mark) ─────────────────────
function InterlockingRings() {
  const groupRef = useRef<THREE.Group>(null);

  useFrame((state) => {
    if (groupRef.current) {
      groupRef.current.rotation.y = state.clock.elapsedTime * 0.25;
      groupRef.current.position.y = Math.sin(state.clock.elapsedTime * 0.4) * 0.08;
    }
  });

  // Blue ring material (left)
  const blueMat = useMemo(() => new THREE.MeshPhysicalMaterial({
    color: 0x4FC3F7,
    metalness: 0.95,
    roughness: 0.06,
    emissive: 0x00E5FF,
    emissiveIntensity: 0.35,
    clearcoat: 1.0,
    clearcoatRoughness: 0.0,
    envMapIntensity: 1.8,
    iridescence: 0.25,
    iridescenceIOR: 1.8,
  }), []);

  // Silver/chrome ring material (right)
  const silverMat = useMemo(() => new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0.98,
    roughness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.0,
    envMapIntensity: 1.8,
    iridescence: 0.15,
  }), []);

  return (
    <group ref={groupRef}>
      {/* Blue ring (left, rotated) */}
      <mesh material={blueMat} position={[-0.45, 0, 0]} rotation={[Math.PI / 2.3, 0, Math.PI / 5.5]} castShadow>
        <torusGeometry args={[0.85, 0.1, 24, 80]} />
      </mesh>
      {/* Silver ring (right, rotated opposite — interlocks with blue) */}
      <mesh material={silverMat} position={[0.45, 0, 0]} rotation={[Math.PI / 2.3, 0, -Math.PI / 5.5]} castShadow>
        <torusGeometry args={[0.85, 0.1, 24, 80]} />
      </mesh>
    </group>
  );
}

// ─── Glowing orbital ring ───────────────────────────────────────────────────
function OrbitalRing() {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (ref.current) {
      ref.current.rotation.z = state.clock.elapsedTime * 0.08;
      ref.current.rotation.x = Math.PI / 2.2 + Math.sin(state.clock.elapsedTime * 0.15) * 0.08;
    }
  });
  return (
    <mesh ref={ref} position={[0, -0.1, 0]}>
      <torusGeometry args={[1.7, 0.008, 8, 100]} />
      <meshStandardMaterial color="#00E5FF" emissive="#00E5FF" emissiveIntensity={4} toneMapped={false} />
    </mesh>
  );
}

// ─── City skyline (low-poly with emissive windows) ──────────────────────────
function CitySkyline() {
  const buildings = useMemo(() => {
    const items: { pos: [number, number, number]; scale: [number, number, number]; color: number; emissive: number }[] = [];
    const colors = [0x1a2a3a, 0x0d1a2a, 0x162636, 0x102030, 0x0a1828];
    for (let i = 0; i < 35; i++) {
      const w = 0.15 + Math.random() * 0.3;
      const h = 0.4 + Math.random() * 2.8;
      const d = 0.15 + Math.random() * 0.3;
      const x = -4.5 + (i * 0.28) + Math.random() * 0.1;
      items.push({
        pos: [x, h / 2 - 0.5, -2.8 - Math.random() * 2],
        scale: [w, h, d],
        color: colors[i % colors.length],
        emissive: 0.04 + Math.random() * 0.16,
      });
    }
    return items;
  }, []);

  return (
    <group>
      {buildings.map((b, i) => (
        <mesh key={i} position={b.pos} scale={b.scale} receiveShadow castShadow>
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial
            color={b.color}
            metalness={0.3}
            roughness={0.75}
            emissive={0xffaa44}
            emissiveIntensity={b.emissive}
            envMapIntensity={0.6}
          />
        </mesh>
      ))}
      {/* One supertall tower (center-right) */}
      <mesh position={[1.5, 1.5, -3.5]} castShadow>
        <boxGeometry args={[0.3, 4, 0.3]} />
        <meshStandardMaterial color={0x0d1a2a} metalness={0.4} roughness={0.6} emissive={0xff9944} emissiveIntensity={0.12} />
      </mesh>
    </group>
  );
}

// ─── Container ship ──────────────────────────────────────────────────────────
function ContainerShip() {
  const ref = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (ref.current) {
      ref.current.position.y = -0.42 + Math.sin(state.clock.elapsedTime * 0.4) * 0.025;
      ref.current.position.x = 0.8 + Math.sin(state.clock.elapsedTime * 0.08) * 0.15;
      ref.current.rotation.z = Math.sin(state.clock.elapsedTime * 0.3) * 0.01;
    }
  });

  const containerColors = [0xef4444, 0x3b82f6, 0x10b981, 0xf59e0b, 0xef4444];

  return (
    <group ref={ref} position={[0.8, -0.42, 1.2]} scale={0.12}>
      {/* Hull */}
      <mesh castShadow>
        <boxGeometry args={[1.1, 0.1, 0.25]} />
        <meshStandardMaterial color={0x1a233a} metalness={0.4} roughness={0.6} envMapIntensity={0.8} />
      </mesh>
      {/* Deck */}
      <mesh position={[0, 0.08, 0]}>
        <boxGeometry args={[1.0, 0.04, 0.22]} />
        <meshStandardMaterial color={0x0d1525} metalness={0.2} roughness={0.85} />
      </mesh>
      {/* Containers */}
      {containerColors.map((c, i) => (
        <mesh key={i} position={[-0.32 + i * 0.14, 0.07, 0]}>
          <boxGeometry args={[0.12, 0.09, 0.18]} />
          <meshStandardMaterial color={c} roughness={0.5} metalness={0.15} emissive={c} emissiveIntensity={0.06} envMapIntensity={0.5} />
        </mesh>
      ))}
      {/* Bridge */}
      <mesh position={[0.42, 0.12, 0]}>
        <boxGeometry args={[0.12, 0.16, 0.16]} />
        <meshStandardMaterial color={0x1a233a} metalness={0.4} roughness={0.6} />
      </mesh>
    </group>
  );
}

// ─── Scene ───────────────────────────────────────────────────────────────────
function Scene() {
  return (
    <>
      {/* Lighting: warm sunset + cool blue rim + ambient */}
      <directionalLight position={[6, 4, 3]} intensity={2.8} color={0xff9966} castShadow shadow-mapSize={[2048, 2048]} />
      <pointLight position={[-4, 3, -2]} intensity={4} color={0x00BFFF} distance={20} />
      <pointLight position={[0, -2, 2]} intensity={1.5} color={0x0088cc} distance={10} />
      <ambientLight intensity={0.25} color={0x1a2030} />

      {/* Environment map for realistic chrome reflections (preset="night" = city lights at night) */}
      <Environment preset="night" background={false} resolution={512} />

      {/* Stars background */}
      <Stars radius={80} depth={40} count={3000} factor={4} saturation={0} fade speed={0.3} />

      {/* 3D Logo — two interlocking chrome rings */}
      <Float speed={1.2} rotationIntensity={0.15} floatIntensity={0.4}>
        <InterlockingRings />
      </Float>

      {/* Orbital ring */}
      <OrbitalRing />

      {/* City skyline */}
      <CitySkyline />

      {/* Reflective water plane with MeshReflectorMaterial (realistic reflections) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.55, -1]}>
        <planeGeometry args={[30, 15]} />
        <MeshReflectorMaterial
          blur={[300, 100]}
          resolution={1024}
          mixBlur={1}
          mixStrength={40}
          roughness={0.8}
          depthScale={0.8}
          minDepthThreshold={0.4}
          maxDepthThreshold={1.2}
          color="#050d1a"
          metalness={0.9}
          mirror={0.5}
        />
      </mesh>

      {/* Container ship */}
      <ContainerShip />

      {/* Particles */}
      <Sparkles count={100} scale={8} size={3} speed={0.2} opacity={0.5} color="#00E5FF" />

      {/* Contact shadows */}
      <ContactShadows position={[0, -0.54, 0]} opacity={0.6} scale={12} blur={2.5} far={3} color="#000814" />

      {/* Fog for atmospheric depth */}
      <fog attach="fog" args={["#060c18", 4, 15]} />

      {/* Controls */}
      <OrbitControls
        enablePan={false}
        enableZoom={true}
        enableRotate={true}
        autoRotate
        autoRotateSpeed={0.3}
        minDistance={3}
        maxDistance={8}
        target={[0, 0.1, 0]}
        minPolarAngle={Math.PI / 3}
        maxPolarAngle={Math.PI / 2.1}
      />

      {/* Post-processing: Bloom + Vignette + ToneMapping + Brightness/Contrast */}
      <EffectComposer>
        <Bloom intensity={0.8} luminanceThreshold={0.25} luminanceSmoothing={0.9} mipmapBlur radius={0.7} />
        <BrightnessContrast brightness={0.02} contrast={0.08} />
        <Vignette eskil={false} offset={0.25} darkness={0.7} />
        <ToneMapping />
      </EffectComposer>
    </>
  );
}

// ─── Main Component ─────────────────────────────────────────────────────────
interface WebGPUHeroProps {
  onExplorePortals: () => void;
  onNavigate: (route: string) => void;
}

export function WebGPUHero({ onExplorePortals, onNavigate }: WebGPUHeroProps) {
  return (
    <section className="relative min-h-screen w-full overflow-hidden flex items-center">
      {/* Background gradient (twilight: deep navy → warm orange → dark) */}
      <div className="absolute inset-0" style={{
        background: "linear-gradient(180deg, #02050d 0%, #060c18 25%, #0a1424 50%, #0d1830 62%, #1a1210 68%, #2a1810 72%, #1a1008 78%, #060c18 88%, #02050d 100%)"
      }} />
      {/* Warm horizon glow */}
      <div className="absolute inset-0" style={{
        background: "radial-gradient(ellipse 65% 20% at 50% 65%, rgba(255,100,30,0.22) 0%, rgba(255,130,50,0.08) 30%, transparent 60%)"
      }} />
      {/* Cyan glow behind the 3D scene */}
      <div className="absolute inset-0" style={{
        background: "radial-gradient(ellipse 35% 40% at 65% 40%, rgba(0,200,255,0.08) 0%, transparent 60%)"
      }} />

      {/* Content: Split layout */}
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
              { icon: Sliders, title: "Dynamic Fee Engine", sub: "Transparent & Adaptive", color: "#4FC3E8" },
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

        {/* RIGHT: 3D Canvas with highest-tech PBR graphics */}
        <div className="relative h-[400px] lg:h-[560px]">
          <Suspense fallback={<div className="flex items-center justify-center h-full text-cyan-400 text-sm animate-pulse">Loading 3D…</div>}>
            <Canvas
              shadows
              dpr={[1, 2]}
              camera={{ position: [0, 0.4, 4.5], fov: 42, near: 0.1, far: 100 }}
              gl={{
                antialias: true,
                alpha: true,
                preserveDrawingBuffer: true,
                toneMapping: THREE.ACESFilmicToneMapping,
                toneMappingExposure: 0.9,
              }}
              style={{ background: "transparent" }}
            >
              <Scene />
            </Canvas>
          </Suspense>
        </div>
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
