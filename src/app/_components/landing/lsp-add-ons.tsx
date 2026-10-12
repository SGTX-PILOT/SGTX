"use client";

import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Truck, MapPin, Navigation, Clock, Package, Thermometer, Gauge,
  Wifi, Activity, Brain, Zap, Warehouse, ArrowRight, Check, AlertCircle,
} from "lucide-react";
import {
  VRP_ROUTE_MAP, FLEET_STATUS, WAREHOUSE_DOCKS,
} from "@/lib/sgtx/landing/portal-lsp-data";

// ═══════════════════════════════════════════════════════════════════════════════
// LSP PORTAL — 3 STATE-OF-THE-ART ADD-ONS
// ═══════════════════════════════════════════════════════════════════════════════

// ─── ADD-ON 1: LIVE VRP ROUTE MAP ──────────────────────────────────────────
export function VRPRouteMap() {
  const data = VRP_ROUTE_MAP;
  const mapW = 300, mapH = 140;

  return (
    <div className="rounded-2xl border border-cyan-500/15 bg-gradient-to-br from-cyan-950/15 to-transparent overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between bg-cyan-950/10">
        <h3 className="text-[13px] font-bold text-white flex items-center gap-2">
          <Navigation className="w-4 h-4 text-cyan-400" /> Live VRP Route Map
        </h3>
        <span className="text-[8px] font-mono text-slate-500">§16.8.6.3 · OR-Tools VRP</span>
      </div>

      <div className="p-4">
        {/* SVG Route Map */}
        <div className="relative rounded-xl border border-white/[0.06] bg-gradient-to-br from-slate-950/50 to-blue-950/20 overflow-hidden mb-3" style={{ height: mapH }}>
          <svg width="100%" height={mapH} viewBox={`0 0 ${mapW} ${mapH}`} preserveAspectRatio="xMidYMid meet">
            {/* Grid lines */}
            {[...Array(6)].map((_, i) => (
              <line key={`h${i}`} x1="0" y1={i * mapH/5} x2={mapW} y2={i * mapH/5} stroke="rgba(56,189,248,0.04)" strokeWidth="0.5" />
            ))}
            {[...Array(8)].map((_, i) => (
              <line key={`v${i}`} x1={i * mapW/7} y1="0" x2={i * mapW/7} y2={mapH} stroke="rgba(56,189,248,0.04)" strokeWidth="0.5" />
            ))}

            {/* Route paths */}
            {data.routes.map((r, ri) => {
              const routeStops = r.stops.map(sid => data.stops.find(s => s.id === sid)!);
              const allPoints = [data.origin, ...routeStops, data.destination];
              const path = allPoints.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x * mapW / 100} ${p.y * mapH / 100}`).join(" ");
              return (
                <g key={ri}>
                  {/* Route glow */}
                  <path d={path} fill="none" stroke={r.color} strokeWidth="3" opacity="0.15" strokeLinecap="round" strokeLinejoin="round" />
                  {/* Route line (animated draw) */}
                  <motion.path d={path} fill="none" stroke={r.color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"
                    initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.5, delay: ri * 0.3, ease: [0.16, 1, 0.3, 1] }} />
                </g>
              );
            })}

            {/* Origin marker */}
            <g>
              <circle cx={data.origin.x * mapW / 100} cy={data.origin.y * mapH / 100} r="5" fill="#34d399" />
              <circle cx={data.origin.x * mapW / 100} cy={data.origin.y * mapH / 100} r="8" fill="none" stroke="#34d399" strokeWidth="1">
                <animate attributeName="r" values="5;10;5" dur="2s" repeatCount="indefinite" />
                <animate attributeName="opacity" values="1;0.3;1" dur="2s" repeatCount="indefinite" />
              </circle>
              <text x={data.origin.x * mapW / 100 + 8} y={data.origin.y * mapH / 100 + 3} fontSize="6" fill="#34d399">DEPOT</text>
            </g>

            {/* Stop markers */}
            {data.stops.map((s, i) => (
              <g key={s.id}>
                <circle cx={s.x * mapW / 100} cy={s.y * mapH / 100} r="4" fill={s.status === "picked-up" ? "#34d399" : s.status === "in-transit" ? "#22d3ee" : "#fbbf24"} />
                <text x={s.x * mapW / 100 + 6} y={s.y * mapH / 100 - 4} fontSize="5" fill="white" fontWeight="bold">{s.id}</text>
              </g>
            ))}

            {/* Destination marker */}
            <g>
              <rect x={data.destination.x * mapW / 100 - 5} y={data.destination.y * mapH / 100 - 5} width="10" height="10" fill="none" stroke="#a78bfa" strokeWidth="1.5" />
              <text x={data.destination.x * mapW / 100 + 8} y={data.destination.y * mapH / 100 + 3} fontSize="6" fill="#a78bfa">PORT</text>
            </g>

            {/* Moving truck icon (simulated GPS) */}
            <motion.g
              initial={{ offsetDistance: "0%" }}
              animate={{ offsetDistance: "100%" }}
              transition={{ duration: 10, repeat: Infinity, ease: "linear" }}
            >
              <circle cx={data.stops[0].x * mapW / 100 + 20} cy={data.stops[0].y * mapH / 100 - 10} r="3" fill="#22d3ee">
                <animate attributeName="opacity" values="1;0.5;1" dur="1s" repeatCount="indefinite" />
              </circle>
            </motion.g>
          </svg>

          {/* Map labels overlay */}
          <div className="absolute top-1 left-2 text-[7px] font-mono text-slate-600">VRP OPTIMIZED · 2 VEHICLES · 4 STOPS</div>
          <div className="absolute bottom-1 right-2 text-[7px] font-mono text-slate-600">{data.totalDistance} · {data.totalTime}</div>
        </div>

        {/* Route details */}
        <div className="grid grid-cols-2 gap-2 mb-2">
          {data.routes.map((r, i) => (
            <div key={i} className="p-2 rounded-lg border border-white/[0.05] bg-white/[0.02]">
              <div className="flex items-center gap-1.5 mb-1">
                <div className="w-5 h-5 rounded flex items-center justify-center" style={{ background: `${r.color}20`, border: `1px solid ${r.color}40` }}>
                  <Truck className="w-3 h-3" style={{ color: r.color }} />
                </div>
                <div className="text-[10px] font-semibold text-white">{r.driver}</div>
              </div>
              <div className="text-[8px] font-mono text-slate-500 mb-0.5">{r.vehicle}</div>
              <div className="flex items-center gap-2 text-[8px] text-slate-400">
                <span>{r.stops.join("→")}</span>
                <span className="text-slate-600">·</span>
                <span>{r.totalDistance}</span>
                <span className="text-slate-600">·</span>
                <span>{r.totalTime}</span>
              </div>
              <div className="text-[8px] text-slate-500 mt-0.5">{r.load}</div>
            </div>
          ))}
        </div>

        {/* AI optimization note */}
        <div className="p-2 rounded-lg border border-cyan-500/15 bg-cyan-950/10">
          <div className="flex items-start gap-1.5">
            <Brain className="w-3 h-3 text-cyan-400 flex-shrink-0 mt-0.5" />
            <p className="text-[9px] text-cyan-200/90 leading-snug">{data.aiOptimization}</p>
          </div>
          <div className="text-[7px] font-mono text-cyan-500/60 mt-0.5">A2 Constraining · OR-Tools VRP solver · 3 geofence alerts active</div>
        </div>
      </div>
    </div>
  );
}

// ─── ADD-ON 2: FLEET STATUS BOARD ──────────────────────────────────────────
const STATUS_META: Record<string, { label: string; color: string; icon: any }> = {
  driving: { label: "Driving", color: "#22d3ee", icon: Truck },
  available: { label: "Available", color: "#34d399", icon: Check },
  "on-break": { label: "On Break", color: "#fbbf24", icon: Clock },
  offline: { label: "Offline", color: "#94a3b8", icon: Activity },
};

export function FleetStatusBoard() {
  const data = FLEET_STATUS;
  const columns = ["driving", "available", "on-break", "offline"];

  return (
    <div className="rounded-2xl border border-emerald-500/15 bg-gradient-to-br from-emerald-950/15 to-transparent overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between bg-emerald-950/10">
        <h3 className="text-[13px] font-bold text-white flex items-center gap-2">
          <Truck className="w-4 h-4 text-emerald-400" /> Fleet Status Board
        </h3>
        <div className="flex items-center gap-2">
          <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-pulse" />
          <span className="text-[8px] font-mono text-slate-500">{data.summary.total} drivers · live</span>
        </div>
      </div>

      <div className="p-3">
        {/* Kanban columns */}
        <div className="grid grid-cols-4 gap-2 mb-3">
          {columns.map(col => {
            const meta = STATUS_META[col];
            const Icon = meta.icon;
            const drivers = data.drivers.filter(d => d.status === col);
            return (
              <div key={col} className="rounded-lg border border-white/[0.05] bg-white/[0.01] p-1.5">
                <div className="flex items-center gap-1 mb-1.5 pb-1 border-b border-white/[0.04]">
                  <Icon className="w-2.5 h-2.5" style={{ color: meta.color }} />
                  <span className="text-[8px] font-semibold" style={{ color: meta.color }}>{meta.label}</span>
                  <span className="text-[8px] font-mono text-slate-600 ml-auto">{drivers.length}</span>
                </div>
                <div className="space-y-1">
                  {drivers.map(d => (
                    <motion.div key={d.id}
                      initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}
                      transition={{ duration: 0.3 }}
                      className="p-1.5 rounded border border-white/[0.04] bg-white/[0.02]"
                    >
                      <div className="flex items-center gap-1 mb-0.5">
                        <div className="w-5 h-5 rounded-full flex items-center justify-center text-[7px] font-bold" style={{ background: `${meta.color}15`, color: meta.color, border: `1px solid ${meta.color}30` }}>
                          {d.avatar}
                        </div>
                        <span className="text-[8px] font-medium text-white truncate">{d.name}</span>
                      </div>
                      <div className="text-[7px] font-mono text-slate-500 truncate">{d.vehicle}</div>
                      {d.status === "driving" && (
                        <>
                          <div className="mt-1">
                            <div className="h-0.5 rounded-full bg-white/5 overflow-hidden">
                              <motion.div className="h-full rounded-full" style={{ background: meta.color }}
                                animate={{ width: `${d.progress}%` }} transition={{ duration: 1 }} />
                            </div>
                          </div>
                          <div className="flex items-center justify-between text-[7px] mt-0.5">
                            <span className="text-slate-500">{d.speed} km/h</span>
                            <span className="text-slate-500">ETA {d.eta}</span>
                          </div>
                          {d.tempC !== null && (
                            <div className="flex items-center gap-0.5 text-[7px]" style={{ color: d.tempC > 3 || d.tempC < 1 ? "#f87171" : "#22d3ee" }}>
                              <Thermometer className="w-2 h-2" /> {d.tempC}°C
                            </div>
                          )}
                        </>
                      )}
                    </motion.div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* AI alert */}
        <div className="p-2 rounded-lg border border-amber-500/15 bg-amber-950/10">
          <div className="flex items-start gap-1.5">
            <Zap className="w-3 h-3 text-amber-400 flex-shrink-0 mt-0.5" />
            <p className="text-[9px] text-amber-200/90 leading-snug">{data.aiAlert}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── ADD-ON 3: WAREHOUSE DOCK VISUALIZER ────────────────────────────────────
const DOCK_STATUS_META: Record<string, { color: string; label: string }> = {
  occupied: { color: "#f87171", label: "Occupied" },
  scheduled: { color: "#fbbf24", label: "Scheduled" },
  available: { color: "#34d399", label: "Available" },
  maintenance: { color: "#94a3b8", label: "Maintenance" },
};

export function WarehouseDockVisualizer() {
  const data = WAREHOUSE_DOCKS;

  return (
    <div className="rounded-2xl border border-violet-500/15 bg-gradient-to-br from-violet-950/15 to-transparent overflow-hidden">
      <div className="px-4 py-2.5 border-b border-white/[0.06] flex items-center justify-between bg-violet-950/10">
        <h3 className="text-[13px] font-bold text-white flex items-center gap-2">
          <Warehouse className="w-4 h-4 text-violet-400" /> Warehouse Dock Visualizer
        </h3>
        <span className="text-[8px] font-mono text-slate-500">{data.totalDocks} docks</span>
      </div>

      <div className="p-4">
        {/* Top-down SVG dock layout */}
        <div className="relative rounded-xl border border-white/[0.06] bg-gradient-to-b from-slate-950/50 to-violet-950/10 overflow-hidden mb-3 p-3" style={{ height: 120 }}>
          <svg width="100%" height="100%" viewBox="0 0 280 100" preserveAspectRatio="xMidYMid meet">
            {/* Warehouse building outline */}
            <rect x="20" y="10" width="240" height="80" fill="none" stroke="rgba(167,139,250,0.15)" strokeWidth="1" rx="2" />
            {/* Building label */}
            <text x="140" y="8" textAnchor="middle" fontSize="6" fill="rgba(167,139,250,0.4)">DELTA LOGISTICS HUB — ALEXANDRIA</text>

            {/* Dock doors */}
            {data.docks.map((d, i) => {
              const meta = DOCK_STATUS_META[d.status];
              const x = 30 + i * 30;
              return (
                <g key={d.id}>
                  {/* Dock door */}
                  <motion.rect
                    x={x} y={20} width={22} height={35} rx="1"
                    fill={`${meta.color}20`} stroke={meta.color} strokeWidth="1"
                    initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: i * 0.06 }}
                  />
                  {/* Status indicator light */}
                  <motion.circle cx={x + 11} cy={25} r="2" fill={meta.color}
                    animate={d.status === "occupied" ? { opacity: [1, 0.4, 1] } : { opacity: 1 }}
                    transition={d.status === "occupied" ? { duration: 1.5, repeat: Infinity } : {}}
                  />
                  {/* Dock ID */}
                  <text x={x + 11} y={42} textAnchor="middle" fontSize="5" fill="white" fontWeight="bold">{d.id}</text>
                  {/* Type */}
                  <text x={x + 11} y={50} textAnchor="middle" fontSize="3.5" fill="rgba(167,139,250,0.5)">{d.type}</text>
                  {/* Temp for reefer */}
                  {d.tempC !== null && (
                    <text x={x + 11} y={56} textAnchor="middle" fontSize="3.5" fill="#22d3ee">{d.tempC}°C</text>
                  )}
                </g>
              );
            })}

            {/* Yard area */}
            <rect x="20" y="65" width="240" height="20" fill="rgba(255,255,255,0.02)" stroke="rgba(167,139,250,0.08)" strokeWidth="0.5" rx="1" />
            <text x="140" y="78" textAnchor="middle" fontSize="5" fill="rgba(167,139,250,0.3)">YARD — STAGING AREA</text>

            {/* Capacity gauge */}
            <text x="10" y="95" fontSize="5" fill="#a78bfa">Capacity: {data.capacity.volumeUtilization}% · {data.capacity.palletPositions.used}/{data.capacity.palletPositions.total} positions</text>
          </svg>
        </div>

        {/* Quick metrics */}
        <div className="grid grid-cols-4 gap-1.5 mb-2">
          <MetricBox label="Utilization" value={`${data.capacity.volumeUtilization}%`} color="#a78bfa" />
          <MetricBox label="Inbound" value={String(data.capacity.inboundToday)} color="#34d399" />
          <MetricBox label="Outbound" value={String(data.capacity.outboundToday)} color="#22d3ee" />
          <MetricBox label="Dwell" value={data.capacity.avgDwellTime} color="#fbbf24" />
        </div>

        {/* AI suggestion */}
        <div className="p-2 rounded-lg border border-violet-500/15 bg-violet-950/10">
          <div className="flex items-start gap-1.5">
            <Brain className="w-3 h-3 text-violet-400 flex-shrink-0 mt-0.5" />
            <p className="text-[9px] text-violet-200/90 leading-snug">{data.aiSuggestion}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

function MetricBox({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="p-1.5 rounded-lg border border-white/[0.05] bg-white/[0.02] text-center">
      <div className="text-[12px] font-bold" style={{ color }}>{value}</div>
      <div className="text-[7px] text-slate-500 mt-0.5">{label}</div>
    </div>
  );
}
