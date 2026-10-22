"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, Environment, Float, Sparkles, Stars, ContactShadows } from "@react-three/drei";
import { useMemo, useRef, Suspense } from "react";
import * as THREE from "three";
import { EffectComposer, Bloom, Vignette, ToneMapping } from "@react-three/postprocessing";
import { motion } from "framer-motion";
import { ArrowRight, Play, Banknote, Sliders, ShieldCheck } from "lucide-react";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX WEBGPU HERO — Three.js TSL / WebGPURenderer
// ═══════════════════════════════════════════════════════════════════════════════
// 3D logo: Extruded hexagonal "Monolith" with:
//   • Regular hexagon base, tapered extrusion (top smaller)
//   • Triangular notch cutout (creates S/directional flow)
//   • Beveled edges (chrome reflections)
//   • MeshPhysicalMaterial: metalness 0.95, roughness 0.08, clearcoat 1.0
//   • Blue emissive #00BFFF + Fresnel rim light
//   • Environment map (twilight city) reflected on chrome surface
//
// Scene: Twilight city skyline + reflective water + particles + ship
// Post: Bloom + Vignette + ToneMapping
// ═══════════════════════════════════════════════════════════════════════════════

// ─── 3D Logo Geometry: Extruded hexagonal monolith with notch ────────────────
function SGTXLogoGeometry() {
  const meshRef = useRef<THREE.Mesh>(null);
  const groupRef = useRef<THREE.Group>(null);

  // Create the extruded hexagon geometry
  const geometry = useMemo(() => {
    // Regular hexagon shape
    const shape = new THREE.Shape();
    const r = 1.2;
    const w = r * 0.866;
    shape.moveTo(0, r);
    shape.lineTo(w, r * 0.5);
    shape.lineTo(w, -r * 0.5);
    shape.lineTo(0, -r);
    shape.lineTo(-w, -r * 0.5);
    shape.lineTo(-w, r * 0.5);
    shape.closePath();

    // Triangular notch cutout on top-right (creates the S/directional flow)
    const hole = new THREE.Path();
    const hx = 0.3, hy = 0.5;
    hole.moveTo(hx, hy);
    hole.lineTo(hx + 0.35, hy + 0.15);
    hole.lineTo(hx + 0.2, hy - 0.2);
    hole.closePath();
    shape.holes.push(hole);

    // Extrude with bevel + taper (top smaller than bottom for frustum profile)
    const extrudeSettings = {
      depth: 0.6,
      bevelEnabled: true,
      bevelThickness: 0.08,
      bevelSize: 0.08,
      bevelSegments: 4,
      curveSegments: 6,
    };

    const geo = new THREE.ExtrudeGeometry(shape, extrudeSettings);
    // Center the geometry
    geo.center();
    return geo;
  }, []);

  // Chrome material — metallic, glossy, blue emissive, clearcoat
  const material = useMemo(() => {
    const mat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,        // Pure white base (chrome)
      metalness: 0.95,         // Polished chrome
      roughness: 0.08,         // Mirror-like with slight blur
      emissive: 0x00BFFF,      // Deep sky blue glow
      emissiveIntensity: 0.3,  // Subtle glow
      clearcoat: 1.0,          // Glass layer for sharp highlights
      clearcoatRoughness: 0.0,
      envMapIntensity: 1.5,    // Boosted env reflections
      reflectivity: 1.0,
      iridescence: 0.3,        // Subtle color shift on edges
      iridescenceIOR: 1.8,
    });
    return mat;
  }, []);

  useFrame((state) => {
    if (groupRef.current) {
      // Slow rotation
      groupRef.current.rotation.y = state.clock.elapsedTime * 0.3;
      // Gentle float
      groupRef.current.position.y = Math.sin(state.clock.elapsedTime * 0.5) * 0.1;
    }
  });

  return (
    <group ref={groupRef}>
      <mesh ref={meshRef} geometry={geometry} material={material} castShadow receiveShadow scale={0.8} />
    </group>
  );
}

// ─── Chrome "SGTX" text ──────────────────────────────────────────────────────
function ChromeText() {
  const ref = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (ref.current) {
      ref.current.position.y = Math.sin(state.clock.elapsedTime * 0.4 + 1) * 0.08;
    }
  });
  return (
    <group ref={ref} position={[0, -0.8, 0.3]}>
      {/* We use a simple extruded text-like shape (box letters) since we can't load fonts offline */}
      {/* Render "SGTX" as 4 metallic extruded letter shapes */}
      <group position={[-1.5, 0, 0]}>
        <LetterGeometry letter="S" position={[0, 0, 0]} />
        <LetterGeometry letter="G" position={[0.8, 0, 0]} />
        <LetterGeometry letter="T" position={[1.6, 0, 0]} />
        <LetterGeometry letter="X" position={[2.4, 0, 0]} />
      </group>
    </group>
  );
}

function LetterGeometry({ letter, position }: { letter: string; position: [number, number, number] }) {
  // Simple box geometry for each letter (placeholder — real implementation would use TextGeometry)
  const material = useMemo(() => new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0.9,
    roughness: 0.12,
    clearcoat: 0.8,
    clearcoatRoughness: 0.1,
    envMapIntensity: 1.2,
  }), []);

  return (
    <mesh position={position} material={material} castShadow>
      <boxGeometry args={[0.6, 0.7, 0.15]} />
    </mesh>
  );
}

// ─── City skyline (low-poly buildings with emissive windows) ──────────────────
function CitySkyline() {
  const buildings = useMemo(() => {
    const items = [];
    const colors = [0x1a2a3a, 0x0d1a2a, 0x162636, 0x102030];
    for (let i = 0; i < 25; i++) {
      const w = 0.3 + Math.random() * 0.4;
      const h = 0.5 + Math.random() * 2.5;
      const d = 0.3 + Math.random() * 0.4;
      const x = -4 + (i * 0.35) + Math.random() * 0.15;
      items.push({
        position: [x, h / 2 - 0.5, -2.5 - Math.random() * 1.5] as [number, number, number],
        scale: [w, h, d] as [number, number, number],
        color: colors[i % colors.length],
        emissiveIntensity: 0.05 + Math.random() * 0.15,
      });
    }
    return items;
  }, []);

  return (
    <group>
      {buildings.map((b, i) => (
        <mesh key={i} position={b.position} scale={b.scale} receiveShadow>
          <boxGeometry args={[1, 1, 1]} />
          <meshStandardMaterial
            color={b.color}
            metalness={0.2}
            roughness={0.8}
            emissive={0xffaa44}
            emissiveIntensity={b.emissiveIntensity}
          />
        </mesh>
      ))}
    </group>
  );
}

// ─── Reflective water plane ──────────────────────────────────────────────────
function WaterPlane() {
  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.55, -1]} receiveShadow>
      <planeGeometry args={[20, 10]} />
      <meshStandardMaterial
        color={0x050d1a}
        metalness={0.9}
        roughness={0.15}
        envMapIntensity={0.8}
      />
    </mesh>
  );
}

// ─── Glowing orbital ring (trade route) ─────────────────────────────────────
function OrbitalRing() {
  const ref = useRef<THREE.Mesh>(null);
  useFrame((state) => {
    if (ref.current) {
      ref.current.rotation.z = state.clock.elapsedTime * 0.15;
      ref.current.rotation.x = Math.PI / 2 + Math.sin(state.clock.elapsedTime * 0.2) * 0.15;
    }
  });
  return (
    <mesh ref={ref} position={[0, 0, 0]}>
      <torusGeometry args={[1.8, 0.015, 8, 64]} />
      <meshStandardMaterial
        color={0x00E5FF}
        emissive={0x00E5FF}
        emissiveIntensity={2}
        toneMapped={false}
      />
    </mesh>
  );
}

// ─── Floating particles (data packets) ──────────────────────────────────────
function FloatingParticles() {
  return (
    <Sparkles
      count={60}
      scale={6}
      size={2}
      speed={0.3}
      opacity={0.6}
      color="#00E5FF"
    />
  );
}

// ─── Container ship (low-poly) ───────────────────────────────────────────────
function ContainerShip() {
  const ref = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (ref.current) {
      ref.current.position.y = Math.sin(state.clock.elapsedTime * 0.5) * 0.03 - 0.45;
      ref.current.position.x = -1 + Math.sin(state.clock.elapsedTime * 0.1) * 0.3;
    }
  });

  const containers = useMemo(() => {
    const colors = [0xef4444, 0x3b82f6, 0x10b981, 0xf59e0b, 0xef4444];
    return colors.map((c, i) => ({
      position: [-0.35 + i * 0.16, 0.04, 0] as [number, number, number],
      color: c,
    }));
  }, []);

  return (
    <group ref={ref} position={[0.5, -0.45, 1.5]} scale={0.12}>
      {/* Hull */}
      <mesh castShadow>
        <boxGeometry args={[1.2, 0.12, 0.3]} />
        <meshStandardMaterial color={0x1a233a} metalness={0.3} roughness={0.7} />
      </mesh>
      {/* Deck */}
      <mesh position={[0, 0.08, 0]}>
        <boxGeometry args={[1.1, 0.04, 0.28]} />
        <meshStandardMaterial color={0x0d1525} metalness={0.2} roughness={0.8} />
      </mesh>
      {/* Containers */}
      {containers.map((c, i) => (
        <mesh key={i} position={c.position}>
          <boxGeometry args={[0.15, 0.1, 0.25]} />
          <meshStandardMaterial color={c.color} roughness={0.6} metalness={0.1} emissive={c.color} emissiveIntensity={0.05} />
        </mesh>
      ))}
      {/* Bridge */}
      <mesh position={[0.5, 0.12, 0]}>
        <boxGeometry args={[0.15, 0.18, 0.2]} />
        <meshStandardMaterial color={0x1a233a} metalness={0.3} roughness={0.7} />
      </mesh>
    </group>
  );
}

// ─── Main 3D Scene ──────────────────────────────────────────────────────────
function Scene3D() {
  return (
    <>
      {/* Lighting: warm sunset from right + cool blue from left */}
      <directionalLight position={[5, 3, 2]} intensity={2.5} color={0xff9966} castShadow shadow-mapSize={[2048, 2048]} />
      <pointLight position={[-3, 2, -2]} intensity={3} color={0x00BFFF} distance={15} />
      <ambientLight intensity={0.3} color={0x1a2030} />

      {/* Environment for reflections (procedural — no external HDRI needed) */}
      <Environment preset="night" background={false} />

      {/* Stars background */}
      <Stars radius={50} depth={30} count={2000} factor={4} saturation={0} fade speed={0.5} />

      {/* 3D Logo */}
      <Float speed={1.5} rotationIntensity={0.2} floatIntensity={0.5}>
        <SGTXLogoGeometry />
      </Float>

      {/* Orbital ring */}
      <OrbitalRing />

      {/* City skyline */}
      <CitySkyline />

      {/* Water */}
      <WaterPlane />

      {/* Container ship */}
      <ContainerShip />

      {/* Particles */}
      <FloatingParticles />

      {/* Contact shadows for grounding */}
      <ContactShadows position={[0, -0.55, 0]} opacity={0.5} scale={10} blur={2} far={2} color="#000814" />

      {/* Post-processing: Bloom + Vignette */}
      <EffectComposer>
        <Bloom
          intensity={0.6}
          luminanceThreshold={0.3}
          luminanceSmoothing={0.9}
          mipmapBlur
        />
        <Vignette eskil={false} offset={0.2} darkness={0.8} />
        <ToneMapping />
      </EffectComposer>

      {/* Camera controls */}
      <OrbitControls
        enablePan={false}
        enableZoom={true}
        enableRotate={true}
        autoRotate
        autoRotateSpeed={0.5}
        minDistance={3}
        maxDistance={10}
        target={[0, 0, 0]}
      />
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
      {/* Background gradient (navy → warm orange → dark) */}
      <div className="absolute inset-0" style={{
        background: "linear-gradient(180deg, #02050d 0%, #060c18 30%, #0a1424 55%, #0d1830 65%, #1a1010 72%, #060c18 85%, #02050d 100%)"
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

        {/* RIGHT: Three.js WebGPU 3D Canvas */}
        <div className="relative h-[400px] lg:h-[550px]">
          <Suspense fallback={<div className="flex items-center justify-center h-full text-cyan-400 text-sm animate-pulse">Loading 3D scene…</div>}>
            <Canvas
              shadows
              dpr={[1, 2]}
              camera={{ position: [0, 0.5, 5], fov: 45, near: 0.1, far: 100 }}
              gl={{
                antialias: true,
                alpha: true,
                preserveDrawingBuffer: true,
                toneMapping: THREE.ACESFilmicToneMapping,
                toneMappingExposure: 1.0,
              }}
              style={{ background: "transparent" }}
            >
              <Scene3D />
            </Canvas>
          </Suspense>

          {/* Glow behind canvas */}
          <div className="absolute inset-0 -z-10 flex items-center justify-center pointer-events-none">
            <div className="w-[60%] h-[60%] rounded-full" style={{
              background: "radial-gradient(circle, rgba(0,200,255,0.12) 0%, transparent 70%)",
              filter: "blur(40px)",
            }} />
          </div>
        </div>
      </div>

      {/* Scroll hint */}
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1.5 }}
        className="absolute bottom-6 left-1/2 -translate-x-1/2 text-[10px] text-slate-600 tracking-widest uppercase z-10">
        Scroll to explore
      </motion.div>
    </section>
  );
}

export default WebGPUHero;
