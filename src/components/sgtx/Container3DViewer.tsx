"use client";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX Container3DViewer — Three.js / React Three Fiber 3D container viewer
// ═══════════════════════════════════════════════════════════════════════════════
//
// Renders a 40ft shipping container wireframe with pallets stacked inside.
// Each pallet's non-uniform layer breakdown (e.g. "11 layers of 10 cartons +
// 1 layer of 1 carton") is rendered as a stack of semi-transparent colored
// boxes with carton-level grid lines drawn on top of each full layer. The
// cap layer (single carton) renders as a single small box centered on the
// pallet footprint — this is the key visual that proves "11×10 + 1×1".
//
// All measurements come from `Container3DData` (src/lib/sgtx/packing/index.ts).
// Millimetres are scaled to Three.js units (1 unit = 100 mm), so a 12,032 mm
// container becomes 120.32 units wide.
//
// No external fonts/assets are loaded — HTML overlay labels via drei `<Html>`
// are used instead of `<Text>` for offline reliability.

import { useEffect, useMemo, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import type { Container3DData, PalletLayer3D } from "@/lib/sgtx/packing";

// ─── Constants ────────────────────────────────────────────────────────────────
const SCALE = 0.01; // 1 Three.js unit = 100 mm
const DEFAULT_FOOTPRINT = { length: 1200, width: 800 } as const; // EUR pallet
const DEFAULT_DECK_HEIGHT_MM = 150;

interface Container3DViewerProps {
  /** If provided, fetches `GET /api/sgtx/packing/container-3d?ustn=<ustn>`. */
  ustn?: string;
  /** Alternative: pass data directly (used in static demos). */
  data?: Container3DData;
  className?: string;
  /** Canvas height in px, default 480. */
  height?: number;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/** Map a PalletLayer3D.orientation string to a Tailwind-friendly hex color. */
function layerColor(orientation: string | undefined): string {
  switch (orientation) {
    case "centered":
      return "#f59e0b"; // amber — cap layer
    case "cross_stacked":
    case "cross-stacked":
      return "#10b981"; // emerald
    case "rotated_90":
    case "rotated-90":
      return "#8b5cf6"; // violet
    case "standard":
    default:
      return "#3b82f6"; // blue
  }
}

/** Compute the carton grid layout (cols × rows) for a layer of N cartons.
 *  Optimised for common produce-pallet patterns: 10 → 5×2, 8 → 4×2, etc. */
function cartonGrid(n: number): { cols: number; rows: number } {
  if (n <= 1) return { cols: 1, rows: 1 };
  if (n === 10) return { cols: 5, rows: 2 };
  if (n === 8) return { cols: 4, rows: 2 };
  if (n === 6) return { cols: 3, rows: 2 };
  if (n === 4) return { cols: 2, rows: 2 };
  if (n === 12) return { cols: 4, rows: 3 };
  if (n === 9) return { cols: 3, rows: 3 };
  const cols = Math.max(1, Math.floor(Math.sqrt(n)));
  return { cols, rows: Math.ceil(n / cols) };
}

/** Build a BufferGeometry containing the line segments that form the carton
 *  grid on top of a layer box. Vertices are in local space, centred on the
 *  layer's top face (y = 0 plane, will be offset by the caller). */
function buildGridGeometry(L: number, W: number, cols: number, rows: number): THREE.BufferGeometry {
  const positions: number[] = [];
  // Vertical grid lines (along Z axis), at x = -L/2 + i*L/cols for i=0..cols
  for (let i = 0; i <= cols; i++) {
    const x = -L / 2 + (i * L) / cols;
    positions.push(x, 0, -W / 2, x, 0, W / 2);
  }
  // Horizontal grid lines (along X axis), at z = -W/2 + j*W/rows for j=0..rows
  for (let j = 0; j <= rows; j++) {
    const z = -W / 2 + (j * W) / rows;
    positions.push(-L / 2, 0, z, L / 2, 0, z);
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  return geom;
}

/** Build the edge wireframe geometry for the container shell. */
function buildBoxEdges(L: number, H: number, W: number): THREE.EdgesGeometry {
  return new THREE.EdgesGeometry(new THREE.BoxGeometry(L, H, W));
}

/** Produce a short human-readable summary like "11×10 + 1×1 centered"
 *  from a structured PalletLayer3D[]. */
function summariseLayers(layers: PalletLayer3D[]): string {
  const groups: { count: number; per: number; orientation?: string }[] = [];
  for (const layer of layers) {
    const last = groups[groups.length - 1];
    if (
      last &&
      last.per === layer.cartonsPerLayer &&
      last.orientation === layer.orientation &&
      !layer.newPallet
    ) {
      last.count += 1;
    } else {
      groups.push({
        count: 1,
        per: layer.cartonsPerLayer,
        orientation: layer.orientation,
      });
    }
  }
  return groups
    .map(
      (g) =>
        `${g.count}×${g.per}${g.orientation === "centered" ? " centered" : ""}`,
    )
    .join(" + ");
}

// ─── 3D Sub-components ─────────────────────────────────────────────────────────

interface LayerMeshProps {
  layer: PalletLayer3D;
  footprintLength: number; // mm
  footprintWidth: number; // mm
  deckZBottomMm: number; // absolute mm (container frame) where the deck top sits
  posX: number; // 3D units (already scaled)
  posZ: number; // 3D units (already scaled)
}

/** Renders a single pallet layer as a semi-transparent colored box, plus
 *  carton-level detail (grid lines on top for full layers, or a single
 *  small box for the cap layer with 1 carton). */
function LayerMesh({
  layer,
  footprintLength,
  footprintWidth,
  deckZBottomMm,
  posX,
  posZ,
}: LayerMeshProps) {
  const L = footprintLength * SCALE;
  const W = footprintWidth * SCALE;
  const H = layer.layerHeightMm * SCALE;
  // The layer center Y in 3D space (container frame).
  const cy = (deckZBottomMm + (layer.zBottomMm + layer.zTopMm) / 2) * SCALE;
  const color = layerColor(layer.orientation);
  const { cols, rows } = cartonGrid(layer.cartonsPerLayer);
  const isCap =
    layer.cartonsPerLayer === 1 || layer.orientation === "centered";

  // Grid geometry (only used for non-cap layers).
  const grid = useMemo(
    () => buildGridGeometry(L, W, cols, rows),
    [L, W, cols, rows],
  );

  // For the cap, derive the single carton's footprint from a "full layer"
  // 10-carton grid (5×2) so the cap carton visually matches one carton from
  // the full layers below.
  const fullGrid = isCap ? cartonGrid(10) : { cols, rows };
  const cartonL = (footprintLength / fullGrid.cols) * SCALE;
  const cartonW = (footprintWidth / fullGrid.rows) * SCALE;

  // Top-face offset to avoid z-fighting with the grid lines.
  const topY = H / 2 + 0.02;

  return (
    <group position={[posX, cy, posZ]}>
      {/* Layer box (semi-transparent fill) */}
      <mesh>
        <boxGeometry args={[L, H, W]} />
        <meshStandardMaterial
          color={color}
          transparent
          opacity={isCap ? 0.18 : 0.55}
          depthWrite={!isCap}
          roughness={0.6}
          metalness={0.05}
        />
      </mesh>

      {isCap ? (
        // Cap layer: single small carton box centered on the layer footprint
        <mesh>
          <boxGeometry args={[cartonL, H * 0.95, cartonW]} />
          <meshStandardMaterial
            color={color}
            transparent
            opacity={0.95}
            roughness={0.5}
            metalness={0.1}
            emissive={color}
            emissiveIntensity={0.15}
          />
        </mesh>
      ) : (
        // Full layer: carton grid lines on the top face
        <lineSegments geometry={grid} position={[0, topY, 0]}>
          <lineBasicMaterial color="#0f172a" transparent opacity={0.85} />
        </lineSegments>
      )}
    </group>
  );
}

interface PalletMeshProps {
  pallet: Container3DData["pallets"][number];
  containerLengthMm: number;
  containerWidthMm: number;
}

/** Renders a single pallet: the wood-tone deck box, its stacked layers,
 *  and an HTML overlay label with the pallet ID + layer summary. */
function PalletMesh({
  pallet,
  containerLengthMm,
  containerWidthMm,
}: PalletMeshProps) {
  const footprint = pallet.palletFootprintMm ?? DEFAULT_FOOTPRINT;
  const deckH = pallet.palletDeckHeightMm ?? DEFAULT_DECK_HEIGHT_MM;
  const L = footprint.length * SCALE;
  const W = footprint.width * SCALE;
  const deckScaledH = deckH * SCALE;

  // Pallet center on the floor (3D space). The container floor is at y=0
  // and the container is centred at x=0,z=0; pallet positions in the data
  // are mm-from-container-corner, so we offset by half the container.
  const posX = (pallet.position.x - containerLengthMm / 2) * SCALE;
  const posZ = (pallet.position.y - containerWidthMm / 2) * SCALE;
  const deckCy = (pallet.position.z + deckH / 2) * SCALE;
  const deckTopMm = pallet.position.z + deckH;

  // Label position (above the stack).
  const stackTopZ = pallet.layers && pallet.layers.length > 0
    ? pallet.layers[pallet.layers.length - 1].zTopMm
    : deckH;
  const labelY = (pallet.position.z + stackTopZ + 220) * SCALE;

  const summary =
    pallet.layers && pallet.layers.length > 0
      ? summariseLayers(pallet.layers)
      : pallet.layerBreakdown ?? "";

  return (
    <group>
      {/* Pallet deck (wood-tone box) */}
      <mesh position={[posX, deckCy, posZ]}>
        <boxGeometry args={[L, deckScaledH, W]} />
        <meshStandardMaterial color="#8B5A2B" roughness={0.85} metalness={0.05} />
      </mesh>

      {/* Layers */}
      {pallet.layers?.map((layer, i) => (
        <LayerMesh
          key={i}
          layer={layer}
          footprintLength={footprint.length}
          footprintWidth={footprint.width}
          deckZBottomMm={deckTopMm}
          posX={posX}
          posZ={posZ}
        />
      ))}

      {/* Fallback: if no structured layers, render a single solid box for
          the whole pallet height (using dimensions.height) */}
      {!pallet.layers && (
        <mesh
          position={[
            posX,
            (deckTopMm + pallet.dimensions.height / 2) * SCALE,
            posZ,
          ]}
        >
          <boxGeometry
            args={[L, pallet.dimensions.height * SCALE, W]}
          />
          <meshStandardMaterial
            color="#3b82f6"
            transparent
            opacity={0.65}
            roughness={0.55}
          />
        </mesh>
      )}

      {/* NOTE: The drei <Html> overlay for pallet labels was removed because
          R3F v9 + React 19 has a race condition where the Html portal's
          internal root gets unmounted synchronously during parent renders
          ("Attempted to synchronously unmount a root while React was
          already rendering"). The pallet ID + layer summary is instead
          rendered as a sibling DOM overlay OUTSIDE the Canvas — see the
          main Container3DViewer return below — which is more reliable. */}
    </group>
  );
}

interface SceneProps {
  data: Container3DData;
}

/** The full Three.js scene: container shell, floor, pallets, lights. */
function Scene({ data }: SceneProps) {
  const L = data.containerDimensions.length * SCALE;
  const W = data.containerDimensions.width * SCALE;
  const H = data.containerDimensions.height * SCALE;

  const containerEdges = useMemo(
    () => buildBoxEdges(L, H, W),
    [L, H, W],
  );

  return (
    <>
      {/* Lighting — boosted intensities so the scene is visible against
          the dark slate-950 parent background. Three lights: a key fill
          (ambient), a warm directional from above-right, and a cool fill
          from the opposite side. Without these, the scene renders nearly
          black (meshStandardMaterial needs lights to be visible). */}
      <ambientLight intensity={1.2} />
      <directionalLight
        position={[L * 0.8, H * 2.2, L * 0.6]}
        intensity={1.8}
        color="#fef3c7"
      />
      <directionalLight
        position={[-L * 0.6, H, -L * 0.5]}
        intensity={1.0}
        color="#60a5fa"
      />
      <directionalLight
        position={[0, H * 3, 0]}
        intensity={0.6}
        color="#ffffff"
      />

      {/* Container wireframe (centered at y=H/2 since floor is at y=0) */}
      <lineSegments geometry={containerEdges} position={[0, H / 2, 0]}>
        <lineBasicMaterial color="#94a3b8" transparent opacity={0.95} linewidth={2} />
      </lineSegments>

      {/* Container shell (very subtle, so you can see inside) */}
      <mesh position={[0, H / 2, 0]}>
        <boxGeometry args={[L, H, W]} />
        <meshStandardMaterial
          color="#1e293b"
          transparent
          opacity={0.04}
          depthWrite={false}
          side={THREE.DoubleSide}
          roughness={0.9}
        />
      </mesh>

      {/* Container floor (solid thin plane at y=0) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.01, 0]}>
        <planeGeometry args={[L, W]} />
        <meshStandardMaterial
          color="#0f172a"
          side={THREE.DoubleSide}
          roughness={0.95}
        />
      </mesh>

      {/* Pallets */}
      {data.pallets.map((p, i) => (
        <PalletMesh
          key={p.palletId || i}
          pallet={p}
          containerLengthMm={data.containerDimensions.length}
          containerWidthMm={data.containerDimensions.width}
        />
      ))}

      {/* Camera controls — look at container center */}
      <OrbitControls
        target={[0, H / 2, 0]}
        enablePan
        enableZoom
        enableRotate
        minDistance={Math.max(L, W, H) * 0.6}
        maxDistance={L * 6}
        makeDefault
      />
    </>
  );
}

// ─── Spinner / error / empty states ───────────────────────────────────────────

function Spinner({ height }: { height: number }) {
  return (
    <div
      className="flex items-center justify-center w-full bg-slate-900/40"
      style={{ height }}
    >
      <div className="w-8 h-8 border-2 border-violet-400 border-t-transparent rounded-full animate-spin" />
      <span className="ml-3 text-[10px] font-mono text-slate-400">
        Loading 3D container…
      </span>
    </div>
  );
}

function ErrorState({ message, height }: { message: string; height: number }) {
  return (
    <div
      className="flex items-center justify-center w-full bg-slate-900/40 text-rose-300 text-[11px] font-mono px-4 text-center"
      style={{ height }}
    >
      3D viewer error: {message}
    </div>
  );
}

// ─── Main export ───────────────────────────────────────────────────────────────

/**
 * Container3DViewer — renders a 40ft shipping container with pallets and
 * non-uniform layer breakdown using Three.js via React Three Fiber.
 *
 * Usage:
 *   <Container3DViewer data={container3DData} height={480} />
 *   <Container3DViewer ustn="SGTX-EG-26-F3A-21" />
 */
export function Container3DViewer({
  ustn,
  data,
  className,
  height = 480,
}: Container3DViewerProps) {
  const [fetched, setFetched] = useState<Container3DData | null>(null);
  const [error, setError] = useState<string | null>(null);
  // CRITICAL FIX (2026-10-17): React 19 + @react-three/fiber v9 has a race
  // condition where the Canvas tries to synchronously unmount its internal
  // root while the parent React tree is mid-render. This produces the error
  // "Attempted to synchronously unmount a root while React was already
  // rendering" and leaves the WebGL canvas blank (context initialized but
  // no scene attached). The fix is to defer the Canvas mount by one tick
  // using useEffect + useState — the parent finishes rendering first, then
  // the Canvas mounts cleanly into a stable tree.
  const [canvasReady, setCanvasReady] = useState(false);
  useEffect(() => {
    // Defer to next microtask so the parent render completes first.
    const id = requestAnimationFrame(() => setCanvasReady(true));
    return () => cancelAnimationFrame(id);
  }, []);

  // Track the ustn we're currently rendering for, so we can reset fetched/error
  // when the ustn prop changes. This uses the React-recommended "adjust state
  // during render" pattern (https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes)
  // to avoid calling setState synchronously inside an effect body, which would
  // trip the `react-hooks/set-state-in-effect` rule.
  const [renderedUstn, setRenderedUstn] = useState<string | undefined>(ustn);
  if (ustn !== renderedUstn) {
    setRenderedUstn(ustn);
    setFetched(null);
    setError(null);
  }

  useEffect(() => {
    if (data || !ustn) return;
    let cancelled = false;
    fetch(`/api/sgtx/packing/container-3d?ustn=${encodeURIComponent(ustn)}`)
      .then(async (r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then(
        (json: { container3D?: Container3DData } & Partial<Container3DData>) => {
          if (cancelled) return;
          setFetched((json.container3D ?? json) as Container3DData);
        },
      )
      .catch((e: unknown) => {
        if (cancelled) return;
        setError(e instanceof Error ? e.message : String(e));
      });
    return () => {
      cancelled = true;
    };
  }, [data, ustn]);

  // Loading is derived from the current state — no need for a separate
  // `loading` flag (and no need to setState synchronously inside the effect).
  const loading = !data && !!ustn && !fetched && !error;
  const resolved = data ?? fetched;
  const camPos: [number, number, number] | undefined = resolved
    ? [
        resolved.containerDimensions.length * SCALE * 1.5,
        resolved.containerDimensions.height * SCALE * 2,
        resolved.containerDimensions.length * SCALE * 1.5,
      ]
    : undefined;

  return (
    <div
      className={className}
      style={{ width: "100%", height, position: "relative" }}
    >
      {loading && <Spinner height={height} />}
      {error && !resolved && <ErrorState message={error} height={height} />}
      {resolved && camPos && canvasReady && (
        <>
          <Canvas
            // Stable key prevents R3F from re-creating the WebGL context
            // when the parent re-renders (which would trigger the race).
            key={`canvas-${resolved.containerDimensions.length}-${resolved.pallets.length}`}
            camera={{
              position: camPos,
              fov: 45,
              near: 0.1,
              far: 5000,
            }}
            dpr={[1, 2]}
            // Solid background so wireframe + pallets are visible without
            // needing to overcome the dark slate-950 parent behind a
            // transparent canvas.
            gl={{ antialias: true, alpha: false, preserveDrawingBuffer: true }}
            style={{ width: "100%", height: "100%", background: "#0b1220" }}
            onCreated={({ gl }) => {
              gl.setClearColor("#0b1220", 1);
            }}
          >
            <Scene data={resolved} />
          </Canvas>
          {/* Sibling DOM overlay showing pallet ID + layer breakdown.
              Rendered OUTSIDE the Canvas to avoid the R3F v9 + React 19
              race condition that prevented drei <Html> portals from
              mounting reliably. Position: absolute top-left of the canvas
              wrapper. */}
          <div
            style={{
              position: "absolute",
              top: 8,
              left: 8,
              right: 8,
              display: "flex",
              flexDirection: "column",
              gap: 4,
              pointerEvents: "none",
              zIndex: 10,
            }}
          >
            {resolved.pallets.map((p, i) => {
              const summary =
                p.layers && p.layers.length > 0
                  ? summariseLayers(p.layers)
                  : p.layerBreakdown ?? "";
              const totalCartons =
                p.layers?.reduce((s, l) => s + l.cartonsPerLayer, 0) ?? 0;
              return (
                <div
                  key={p.palletId || i}
                  style={{
                    display: "inline-flex",
                    alignSelf: "flex-start",
                    padding: "4px 8px",
                    borderRadius: 6,
                    background: "rgba(15, 23, 42, 0.9)",
                    border: "1px solid rgba(167, 139, 250, 0.4)",
                    color: "#e2e8f0",
                    fontFamily: "ui-monospace, monospace",
                    fontSize: 11,
                    fontWeight: 500,
                    boxShadow: "0 4px 12px rgba(0, 0, 0, 0.4)",
                  }}
                >
                  <span style={{ color: "#c4b5fd" }}>{p.palletId}</span>
                  {summary && (
                    <span style={{ color: "#fcd34d", marginLeft: 6 }}>
                      {summary}
                    </span>
                  )}
                  {totalCartons > 0 && (
                    <span style={{ color: "#6ee7b7", marginLeft: 6 }}>
                      {totalCartons} cartons
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

export default Container3DViewer;
