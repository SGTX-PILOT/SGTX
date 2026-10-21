"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";

// ═══════════════════════════════════════════════════════════════════════════════
// SGTX ANIMATED HERO PRESENTATION
// ═══════════════════════════════════════════════════════════════════════════════
// Converts the uploaded HTML animation into a React component.
// 20 slides auto-advancing with:
//   • Animated grid background (drift animation)
//   • Staggered fade-in per slide element (using --d CSS variable)
//   • Progress bar at the bottom
//   • Caption text overlay
//   • Controls: prev / pause-play / next + navigation dots
//   • Keyboard navigation (← → Space)
//   • Optional narration (Web Speech API)
//
// Color palette (from the uploaded HTML):
//   --bg:   #050d1a (deep navy)
//   --bg2:  #0a1f33 (navy)
//   --ink:  #e8f1f8 (light text)
//   --mut:  #8fa8bd (muted text)
//   --teal: #1fc9b0 (teal accent)
//   --gold: #e6b84f (gold accent)
//   --red:  #ff6b6b (red accent)
//   --line: #1b3a55 (border)
//
// The presentation is rendered in a 16:9 stage with container queries (cqw/cqh)
// for responsive sizing — every font size + padding is relative to the stage
// dimensions, so it scales perfectly on any screen.
// ═══════════════════════════════════════════════════════════════════════════════

interface Slide {
  t: number; // duration in seconds
  c: string; // caption text
  h: React.ReactNode; // slide content
}

// ─── Slide content (20 slides from the uploaded HTML) ───────────────────────

const Chip = ({ children, d }: { children: React.ReactNode; d: number }) => (
  <span className="sgtx-chip sgtx-a" style={{ ["--d" as any]: d }}>
    {children}
  </span>
);

const ChipRow = ({ items, start = 0.4, gap = 0.5 }: { items: string[]; start?: number; gap?: number }) => (
  <div className="sgtx-row">
    {items.map((n, i) => (
      <Chip key={i} d={start + i * gap}>
        {n}
      </Chip>
    ))}
  </div>
);

const Card = ({ children, d, bad = false }: { children: React.ReactNode; d: number; bad?: boolean }) => (
  <div className={`sgtx-card sgtx-a ${bad ? "sgtx-bad" : ""}`} style={{ ["--d" as any]: d }}>
    {children}
  </div>
);

const Node = ({ children, d, sg = false }: { children: React.ReactNode; d: number; sg?: boolean }) => (
  <span className={`sgtx-node sgtx-a ${sg ? "sgtx-sg" : ""}`} style={{ ["--d" as any]: d }}>
    {children}
  </span>
);

const SLIDES: Slide[] = [
  {
    t: 9,
    c: "Global trade runs on trust, paperwork, and institutions that rarely speak the same language.",
    h: (
      <>
        <h1 className="sgtx-h1 sgtx-a">SGTX</h1>
        <div className="sgtx-sub sgtx-a" style={{ ["--d" as any]: 0.5 }}>
          Sovereign Governed Trade Execution
        </div>
        <div className="sgtx-sub sgtx-a sgtx-gold" style={{ ["--d" as any]: 1.2 }}>
          Non-Custodial · Non-Marketplace · Governor-Governed
        </div>
      </>
    ),
  },
  {
    t: 13,
    c: "Today, trades stall on six recurring problems. SGTX is built to solve each one.",
    h: (
      <>
        <h2 className="sgtx-h2 sgtx-a">
          Problems <span className="sgtx-teal">SGTX</span> solves
        </h2>
        <div className="sgtx-grid" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
          <Card d={0.6} bad><b>Signed but unfundable</b>Contracts locked before anyone checks financing.<span className="sgtx-fix">→ Financing pre-clearance (CFR)</span></Card>
          <Card d={1.6} bad><b>Fragmented records</b>Documents, payments and shipments live in separate systems.<span className="sgtx-fix">→ One USTN per trade</span></Card>
          <Card d={2.6} bad><b>Ungated actions</b>Irreversible steps happen without checks or proof.<span className="sgtx-fix">→ Governor + immutable audit chain</span></Card>
          <Card d={3.6} bad><b>Custody risk</b>Platforms that hold your money become a point of failure.<span className="sgtx-fix">→ Non-custodial by structure</span></Card>
          <Card d={4.6} bad><b>Conflicting jurisdictions</b>Buyer, seller, carrier and bank rules disagree.<span className="sgtx-fix">→ Strictest rule always applies</span></Card>
          <Card d={5.6} bad><b>Black-box AI</b>Automation nobody can explain or stop.<span className="sgtx-fix">→ AI may block, never force</span></Card>
        </div>
      </>
    ),
  },
  {
    t: 10,
    c: "SGTX is a non-custodial, AI-governed trade execution infrastructure. It does not replace banks, customs, or carriers. It orchestrates them.",
    h: (
      <>
        <h2 className="sgtx-h2 sgtx-a">What SGTX is</h2>
        <div className="sgtx-row">
          <Node d={0.4}>Banks</Node>
          <Node d={0.7}>Customs</Node>
          <Node d={1}>Carriers</Node>
          <Node d={1.3}>Insurers</Node>
          <Node d={1.6}>Financiers</Node>
        </div>
        <div className="sgtx-line sgtx-a" style={{ ["--d" as any]: 2, margin: "3cqh 0", width: "2cqw", height: "7cqh" }} />
        <Node d={2.4} sg><span style={{ fontSize: "2.6cqw" }}>SGTX — orchestration & constitutional enforcement</span></Node>
        <div className="sgtx-sub sgtx-a" style={{ ["--d" as any]: 3.2 }}>
          Never holds funds · never matches counterparties · never takes title to goods
        </div>
      </>
    ),
  },
  {
    t: 12,
    c: "Every organization gets a GTID, a cryptographically verifiable Global Trade Identity — the permanent identifier for all its actions, documents, and relationships.",
    h: (
      <>
        <h2 className="sgtx-h2 sgtx-a"><span className="sgtx-teal">GTID</span> — Global Trade Identity</h2>
        <div className="sgtx-gtid sgtx-mono sgtx-a" style={{ ["--d" as any]: 0.6 }}>
          <span className="sgtx-seg">SGTX<span className="sgtx-lab">Platform</span></span>-<span className="sgtx-seg">EG<span className="sgtx-lab">Country</span></span>-<span className="sgtx-seg">TRD<span className="sgtx-lab">Entity type</span></span>-<span className="sgtx-seg">002139<span className="sgtx-lab">Sequence</span></span>-<span className="sgtx-seg">••<span className="sgtx-lab">Checksum</span></span>
        </div>
        <div className="sgtx-row sgtx-big sgtx-a" style={{ ["--d" as any]: 2 }}>
          {["Traders","Logistics","Laboratories","Inspectors","Customs brokers","Financiers","Government"].map((n, i) => (
            <Chip key={i} d={0.4 + i * 0.9}>{n}</Chip>
          ))}
        </div>
        <div className="sgtx-sub sgtx-a" style={{ ["--d" as any]: 3.2 }}>
          Self-sovereign: tenants control their own data · Zero-cost onboarding with KYB/KYC checks
        </div>
      </>
    ),
  },
  {
    t: 10,
    c: "Every trade gets one canonical identity, the USTN, binding every contract, document, payment, and shipment event into a single traceable record.",
    h: (
      <>
        <h2 className="sgtx-h2 sgtx-a"><span className="sgtx-gold">USTN</span> — one trade, one identity</h2>
        <Node d={0.5} sg><span className="sgtx-mono" style={{ fontSize: "3cqw" }}>USTN generated at the authoritative lock</span></Node>
        <div className="sgtx-row sgtx-a" style={{ ["--d" as any]: 1.4, marginTop: "3cqh" }}>
          {["Contract","Documents","Payments","Shipments","Milestones","Evidence"].map((n, i) => (
            <Chip key={i} d={1.4 + i * 0.5}>{n}</Chip>
          ))}
        </div>
        <div className="sgtx-sub sgtx-a" style={{ ["--d" as any]: 2.6 }}>
          Earned closure: a USTN closes only when all seven closure conditions are true.<br />Evidence is sealed at closure — it can be extended, never modified.
        </div>
      </>
    ),
  },
  {
    t: 12,
    c: "Twelve portals give every role its own workspace, all on the same governed execution graph.",
    h: (
      <>
        <h2 className="sgtx-h2 sgtx-a">Twelve <span className="sgtx-teal">portals</span>, one platform</h2>
        <div className="sgtx-grid" style={{ gridTemplateColumns: "repeat(4, 1fr)" }}>
          {["Buyer (Trader)","Seller (Trader)","Logistics (LSP)","Shipping Line","Laboratory","QC Inspection","Customs Broker","Bank Financier","Private Financier","Government","Admin / Governance","Partner API"].map((n, i) => (
            <Card key={i} d={0.3 + i * 0.45}><b>{i + 1}</b>{n}</Card>
          ))}
        </div>
      </>
    ),
  },
  {
    t: 15,
    c: "The workflow, part one. The buyer builds a structured request, optional financing is pre-cleared, and the seller answers with a quote, packing plan, and logistics.",
    h: (
      <>
        <h2 className="sgtx-h2 sgtx-a"><span className="sgtx-teal">Workflow</span> · Request to quote</h2>
        <ChipRow items={["1 · Buyer request","2 · Regulatory checks (RIA)","3 · Transport mode, then containers","4 · Incoterm + settlement","5 · Readiness check","6 · Financing pre-clearance (optional)","7 · Seller quote","8 · Packing plan + logistics"]} start={0.4} gap={0.9} />
        <div className="sgtx-sub sgtx-a" style={{ ["--d" as any]: 8 }}>
          Known counterparty only · buyer and seller declare financing needs separately
        </div>
      </>
    ),
  },
  {
    t: 15,
    c: "Part two. Both sides negotiate versioned terms, confirm, sign, and meet the fee conditions. Only then does the lock happen and the USTN is generated.",
    h: (
      <>
        <h2 className="sgtx-h2 sgtx-a"><span className="sgtx-teal">Workflow</span> · Negotiation to lock</h2>
        <ChipRow items={["9 · Negotiate: accept, counter, partial","10 · Mutual confirmation","11 · Contract + addenda","12 · Consistency validation","13 · Fee conditions met","14 · Qualified signatures","15 · LOCK","16 · USTN generated","17 · Formal financing, if used"]} start={0.4} gap={0.8} />
        <div className="sgtx-sub sgtx-a" style={{ ["--d" as any]: 8 }}>
          The USTN exists only at the authoritative lock point
        </div>
      </>
    ),
  },
  {
    t: 16,
    c: "Part three, physical execution. Release, loading, inspection, port, customs, sea, and delivery, each milestone confirmed and logged against the USTN.",
    h: (
      <>
        <h2 className="sgtx-h2 sgtx-a"><span className="sgtx-teal">Workflow</span> · Physical execution</h2>
        <ChipRow items={["18 · Booking confirmed","19 · Container release","20 · Loading by barcode scan","21 · QC: pass / conditional / fail","22 · Port gate in","23 · Customs clearance","24 · Vessel + cold-chain tracking","25 · Arrival","26 · Delivery confirmed"]} start={0.4} gap={0.9} />
        <div className="sgtx-sub sgtx-a" style={{ ["--d" as any]: 9 }}>
          Stuck trade? 12h reminder · 24h alert to all parties · 48h human mediator
        </div>
      </>
    ),
  },
  {
    t: 16,
    c: "Part four, the clean path with no claims. Settlement is instructed, the bank confirms it, everything reconciles, and the USTN earns closure.",
    h: (
      <>
        <h2 className="sgtx-h2 sgtx-a"><span className="sgtx-teal">Workflow</span> · Settlement, no claims</h2>
        <ChipRow items={["27 · Settlement instruction","28 · Buyer's bank executes","29 · Bank confirmation","SETTLED","RECONCILED","FINAL","30 · Seven closure conditions true","CLOSED · evidence sealed"]} start={0.4} gap={0.9} />
        <div className="sgtx-sub sgtx-a" style={{ ["--d" as any]: 8 }}>
          Partial milestone payments possible (e.g. 30% · 40% · 30%) · an instruction is never treated as a settled payment
        </div>
      </>
    ),
  },
  {
    t: 11,
    c: "But if something goes wrong, SGTX has two governed branches: distressed cargo, and disputes.",
    h: (
      <>
        <h2 className="sgtx-h2 sgtx-a">If something <span className="sgtx-red">goes wrong</span></h2>
        <div className="sgtx-grid" style={{ gridTemplateColumns: "1fr 1fr" }}>
          <Card d={0.6} bad><b>Phase 7 · Distressed cargo</b>Damaged, abandoned, delayed beyond shelf life, or running up demurrage.</Card>
          <Card d={1.8} bad><b>Phase 8 · Dispute</b>Quality, delay, non-payment, document fraud, cold-chain failure, or service failure.</Card>
        </div>
        <div className="sgtx-sub sgtx-a" style={{ ["--d" as any]: 3 }}>
          Neither branch is a marketplace: no counterparties are ever suggested
        </div>
      </>
    ),
  },
  {
    t: 15,
    c: "Distressed cargo. An early demurrage alert, a one-click declaration, AI condition and price assessment, and a MicroUSTN for only the affected pallets.",
    h: (
      <>
        <h2 className="sgtx-h2 sgtx-a"><span className="sgtx-red">Distressed cargo</span> · Detection</h2>
        <ChipRow items={["Demurrage alert (48h before)","Declare distressed · 1 click","AI photo condition score","AI price estimate","MicroUSTN for affected pallets"]} start={0.4} gap={1.1} />
        <div className="sgtx-sub sgtx-a" style={{ ["--d" as any]: 6 }}>
          Healthy pallets continue on the original USTN
        </div>
      </>
    ),
  },
  {
    t: 15,
    c: "Then the owner chooses one of three paths: sell quickly, comply with local law, or file an insurance claim.",
    h: (
      <>
        <h2 className="sgtx-h2 sgtx-a"><span className="sgtx-red">Distressed cargo</span> · Three paths</h2>
        <div className="sgtx-grid" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
          <Card d={0.6}><b>Sell quickly</b>Outreach to the seller's own saved contacts only → offer → microcontract with separate fee</Card>
          <Card d={2}><b>Comply with local law</b>Jurisdiction compliance assistant guides compliant disposal</Card>
          <Card d={3.4}><b>File insurance claim</b>Evidence package compiled automatically from the USTN record</Card>
        </div>
        <div className="sgtx-sub sgtx-a" style={{ ["--d" as any]: 5 }}>
          Accelerated outreach requires an explicit privacy opt-in
        </div>
      </>
    ),
  },
  {
    t: 17,
    c: "Disputes. Filing freezes payments, evidence compiles automatically, and the parties move through root-cause analysis, mediation, and if needed arbitration, ending in a settlement payment and closure.",
    h: (
      <>
        <h2 className="sgtx-h2 sgtx-a"><span className="sgtx-red">Dispute</span> · Resolution path</h2>
        <ChipRow items={["Raise dispute · 1 click or voice","Evidence auto-compiled","USTN = DISPUTED · payments frozen","Root-cause analysis","Mediation · up to 5 rounds","AI settlement proposal","Arbitration: ICC · DIFC-LCIA · CRCICA","Settlement payment leg","Reconcile → closure"]} start={0.4} gap={0.9} />
        <div className="sgtx-sub sgtx-a" style={{ ["--d" as any]: 9 }}>
          Undisputed portion can be partially released · AI proposes, humans decide
        </div>
      </>
    ),
  },
  {
    t: 11,
    c: "Every irreversible action passes through the Governor, checked against a written constitution and recorded in an immutable audit chain anyone authorized can verify.",
    h: (
      <>
        <h2 className="sgtx-h2 sgtx-a">The <span className="sgtx-gold">Governor</span> gates every step</h2>
        <div className="sgtx-row">
          {["Intent","Feasibility","Financing","Quote","Negotiation","Contract","Lock","USTN","Execution","Settlement","Reconciliation","Closure"].map((n, i) => (
            <Chip key={i} d={0.5 + i * 0.5}>{n}</Chip>
          ))}
        </div>
        <div className="sgtx-hash sgtx-mono sgtx-a" style={{ ["--d" as any]: 2.5 }}>
          OPA policy ✓ · WasmEdge constitution ✓ · Loom hash-chain (SHA-256) ✓
        </div>
        <div className="sgtx-sub sgtx-a" style={{ ["--d" as any]: 3.5 }}>
          Strictest jurisdiction wins · Multisig for irreversible actions
        </div>
      </>
    ),
  },
  {
    t: 9,
    c: "AI can advise, flag, and escalate, but it can never act on its own. Humans decide.",
    h: (
      <>
        <h2 className="sgtx-h2 sgtx-a">AI may <span className="sgtx-gold">block</span>, never <span className="sgtx-red">force</span></h2>
        <div className="sgtx-row">
          <Card d={0.5}><b>A1 Advisory</b>Explain · suggest</Card>
          <Card d={1.2}><b>A2 Constraining</b>Detect · flag risk</Card>
          <Card d={1.9}><b>A3 Escalation</b>Send to human review</Card>
          <Card d={2.6}><b>A4 Governance</b>Deterministic policy rules</Card>
          <Card d={3.3} bad><b>A5 Forbidden</b>Autonomous AI execution</Card>
        </div>
      </>
    ),
  },
  {
    t: 9,
    c: "SGTX never holds funds. Banks settle. SGTX orchestrates, and banks confirm.",
    h: (
      <>
        <h2 className="sgtx-h2 sgtx-a">Non-custodial <span className="sgtx-teal">settlement</span></h2>
        <div className="sgtx-row">
          <Node d={0.4}>Buyer's bank</Node>
          <div className="sgtx-line sgtx-a" style={{ ["--d" as any]: 0.9 }} />
          <Node d={1.2}>Seller's bank</Node>
        </div>
        <Node d={2} sg><span style={{ marginTop: "3cqh" }}>SGTX · instructions only · funds held: 0</span></Node>
        <div className="sgtx-big sgtx-teal sgtx-a" style={{ ["--d" as any]: 3 }}>✔ Bank confirmation → state advances</div>
      </>
    ),
  },
  {
    t: 9,
    c: "And it is not a marketplace. SGTX never recommends or introduces counterparties. Sovereign. Governed. Executed.",
    h: (
      <>
        <div className="sgtx-row">
          <Node d={0.3}>You</Node>
          <div className="sgtx-line sgtx-a" style={{ ["--d" as any]: 0.6 }} />
          <Node d={0.9}>Known partner</Node>
        </div>
        <div className="sgtx-sub sgtx-a" style={{ ["--d" as any]: 1.5 }}>
          No search · no ranking · no recommendations — only relationships you already have.
        </div>
        <h1 className="sgtx-h1 sgtx-a" style={{ ["--d" as any]: 2.4, marginTop: "3cqh", fontSize: "5cqw" }}>
          <span className="sgtx-teal">Sovereign.</span> <span className="sgtx-gold">Governed.</span> Executed.
        </h1>
        <div className="sgtx-sub sgtx-mono sgtx-a" style={{ ["--d" as any]: 3.4 }}>SGTX</div>
      </>
    ),
  },
];

// ─── Component ───────────────────────────────────────────────────────────────

export function AnimatedHeroPresentation({ className = "" }: { className?: string }) {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const startTimeRef = useRef<number>(0);
  const rafRef = useRef<number>(0);

  const go = useCallback((n: number) => {
    const total = SLIDES.length;
    const next = ((n % total) + total) % total;
    setCurrentSlide(next);
    setProgress(0);
    startTimeRef.current = performance.now();
  }, []);

  // Auto-advance
  useEffect(() => {
    startTimeRef.current = performance.now();
    const tick = (now: number) => {
      if (!paused && currentSlide >= 0) {
        const elapsed = now - startTimeRef.current;
        const duration = SLIDES[currentSlide].t * 1000;
        const p = elapsed / duration;
        setProgress(Math.min(p * 100, 100));
        if (p >= 1) {
          go(currentSlide + 1);
        }
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, [currentSlide, paused, go]);

  // Keyboard navigation
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(currentSlide + 1);
      if (e.key === "ArrowLeft") go(currentSlide - 1);
      if (e.key === " ") {
        e.preventDefault();
        setPaused(p => !p);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [currentSlide, go]);

  return (
    <div className={`w-full ${className}`}>
      {/* ── STAGE (16:9 aspect ratio) ──────────────────────────────────────── */}
      <div
        className="sgtx-stage relative w-full aspect-video rounded-2xl overflow-hidden border border-[#1b3a55]"
        style={{
          background: "radial-gradient(ellipse at 30% 20%, #0f3a4d 0%, #0a1f33 40%, #050d1a 100%)",
        }}
      >
        {/* Animated grid background */}
        <div className="sgtx-grid-bg" />

        {/* Slides */}
        {SLIDES.map((slide, idx) => (
          <div
            key={idx}
            className={`sgtx-slide ${idx === currentSlide ? "sgtx-on" : ""}`}
          >
            {slide.h}
          </div>
        ))}

        {/* Caption */}
        <div className="sgtx-cap">{SLIDES[currentSlide].c}</div>

        {/* Progress bar */}
        <div
          className="absolute left-0 bottom-0 h-[3px] bg-[#1fc9b0] z-[4] transition-[width] duration-100"
          style={{ width: `${progress}%` }}
        />
      </div>

      {/* ── CONTROLS ────────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-center gap-2 mt-4 flex-wrap">
        <button
          onClick={() => go(currentSlide - 1)}
          className="px-3 py-1.5 rounded-lg border border-[#1b3a55] bg-[#0d2740] text-[#e8f1f8] text-sm hover:border-[#1fc9b0] transition-colors"
          aria-label="Previous"
        >
          ⏮
        </button>
        <button
          onClick={() => setPaused(p => !p)}
          className="px-3 py-1.5 rounded-lg border border-[#1b3a55] bg-[#0d2740] text-[#e8f1f8] text-sm hover:border-[#1fc9b0] transition-colors"
        >
          {paused ? "▶ Play" : "⏸ Pause"}
        </button>
        <button
          onClick={() => go(currentSlide + 1)}
          className="px-3 py-1.5 rounded-lg border border-[#1b3a55] bg-[#0d2740] text-[#e8f1f8] text-sm hover:border-[#1fc9b0] transition-colors"
          aria-label="Next"
        >
          ⏭
        </button>
        {/* Dots */}
        <div className="flex gap-1 ml-2">
          {SLIDES.map((_, i) => (
            <button
              key={i}
              onClick={() => go(i)}
              className={`h-[5px] rounded-full transition-all ${
                i <= currentSlide ? "bg-[#1fc9b0] w-[22px]" : "bg-[#1b3a55] w-[22px]"
              }`}
              aria-label={`Go to slide ${i + 1}`}
            />
          ))}
        </div>
      </div>

      {/* ── CSS for the stage (container queries + animations) ──────────────── */}
      <style jsx>{`
        .sgtx-stage {
          container-type: size;
        }
        .sgtx-grid-bg {
          position: absolute;
          inset: 0;
          background-image: linear-gradient(#1b3a55 1px, transparent 1px), linear-gradient(90deg, #1b3a55 1px, transparent 1px);
          background-size: 5cqw 5cqw;
          opacity: 0.25;
          animation: sgtx-drift 14s linear infinite;
          pointer-events: none;
        }
        @keyframes sgtx-drift {
          to { background-position: 5cqw 5cqw; }
        }
        .sgtx-slide {
          position: absolute;
          inset: 0;
          padding: 5cqw 6cqw 13cqh;
          display: flex;
          flex-direction: column;
          justify-content: center;
          align-items: center;
          text-align: center;
          opacity: 0;
          pointer-events: none;
          transition: opacity 0.5s;
        }
        .sgtx-slide.sgtx-on {
          opacity: 1;
          pointer-events: auto;
        }
        .sgtx-a {
          opacity: 0;
          transform: translateY(2cqh);
        }
        .sgtx-on .sgtx-a {
          animation: sgtx-in 0.7s ease forwards;
          animation-delay: calc(var(--d, 0) * 1s);
        }
        @keyframes sgtx-in {
          to { opacity: 1; transform: none; }
        }
        .sgtx-h1 {
          font-size: 7cqw;
          letter-spacing: 0.04em;
          line-height: 1.05;
          color: #e8f1f8;
          font-weight: 800;
        }
        .sgtx-h2 {
          font-size: 3.6cqw;
          margin-bottom: 2.2cqh;
          line-height: 1.15;
          color: #e8f1f8;
          font-weight: 700;
        }
        .sgtx-teal { color: #1fc9b0; }
        .sgtx-gold { color: #e6b84f; }
        .sgtx-red { color: #ff6b6b; }
        .sgtx-sub {
          font-size: 2cqw;
          color: #8fa8bd;
          margin-top: 1.6cqh;
          max-width: 80cqw;
          line-height: 1.35;
        }
        .sgtx-grid {
          display: grid;
          gap: 1.4cqw;
          width: 100%;
        }
        .sgtx-card {
          background: rgba(31, 201, 176, 0.08);
          border: 1px solid rgba(31, 201, 176, 0.35);
          border-radius: 1cqw;
          padding: 1.3cqw 1.2cqw;
          font-size: 1.65cqw;
          line-height: 1.25;
          color: #e8f1f8;
          text-align: left;
        }
        .sgtx-card b {
          display: block;
          font-size: 1.9cqw;
          margin-bottom: 0.4cqh;
          color: #e6b84f;
        }
        .sgtx-card.sgtx-bad {
          background: rgba(255, 107, 107, 0.08);
          border-color: rgba(255, 107, 107, 0.4);
        }
        .sgtx-card.sgtx-bad b {
          color: #ff6b6b;
        }
        .sgtx-fix {
          display: block;
          margin-top: 0.8cqh;
          color: #1fc9b0;
          font-size: 1.45cqw;
        }
        .sgtx-mono {
          font-family: ui-monospace, Menlo, Consolas, monospace;
        }
        .sgtx-gtid {
          font-size: 4cqw;
          letter-spacing: 0.03em;
          display: flex;
          gap: 0.5cqw;
          flex-wrap: wrap;
          justify-content: center;
        }
        .sgtx-seg {
          padding: 0.6cqw 1.1cqw;
          border-radius: 0.8cqw;
          border: 1px solid #1fc9b0;
          background: rgba(31, 201, 176, 0.1);
        }
        .sgtx-lab {
          display: block;
          font-size: 1.3cqw;
          color: #8fa8bd;
          font-family: system-ui, sans-serif;
          letter-spacing: 0;
          margin-top: 0.5cqh;
        }
        .sgtx-row {
          display: flex;
          flex-wrap: wrap;
          gap: 0.8cqw;
          justify-content: center;
          align-items: center;
        }
        .sgtx-chip {
          padding: 0.7cqw 1.2cqw;
          border: 1px solid #1b3a55;
          border-radius: 5cqw;
          font-size: 1.6cqw;
          background: rgba(10, 31, 51, 0.8);
          color: #e8f1f8;
        }
        .sgtx-on .sgtx-chip.sgtx-a {
          animation: sgtx-in 0.5s ease forwards, sgtx-lit 0.6s ease forwards;
          animation-delay: calc(var(--d) * 1s), calc(var(--d) * 1s + 0.3s);
        }
        @keyframes sgtx-lit {
          to {
            border-color: #1fc9b0;
            color: #1fc9b0;
            box-shadow: 0 0 1.5cqw rgba(31, 201, 176, 0.5);
          }
        }
        .sgtx-node {
          padding: 1.4cqw 2cqw;
          border-radius: 1cqw;
          border: 1px solid #e6b84f;
          background: rgba(230, 184, 79, 0.08);
          font-size: 2cqw;
          color: #e8f1f8;
          display: inline-block;
        }
        .sgtx-node.sgtx-sg {
          border-color: #1fc9b0;
          background: rgba(31, 201, 176, 0.1);
        }
        .sgtx-line {
          height: 0.4cqw;
          width: 9cqw;
          background: repeating-linear-gradient(90deg, #1fc9b0 0 1cqw, transparent 1cqw 1.8cqw);
          animation: sgtx-flow 1s linear infinite;
        }
        @keyframes sgtx-flow {
          to { background-position: 1.8cqw 0; }
        }
        .sgtx-hash {
          font-size: 1.3cqw;
          color: #8fa8bd;
          margin-top: 2cqh;
        }
        .sgtx-big {
          font-size: 2.4cqw;
          margin-top: 2cqh;
        }
        .sgtx-cap {
          position: absolute;
          left: 4cqw;
          right: 4cqw;
          bottom: 3.5cqh;
          text-align: center;
          font-size: 1.9cqw;
          line-height: 1.35;
          padding: 1.1cqh 2cqw;
          border-radius: 1cqw;
          background: rgba(2, 7, 15, 0.72);
          border: 1px solid #1b3a55;
          z-index: 3;
          color: #e8f1f8;
        }
        @media (prefers-reduced-motion: reduce) {
          .sgtx-grid-bg, .sgtx-line {
            animation: none;
          }
        }
      `}</style>
    </div>
  );
}

export default AnimatedHeroPresentation;
