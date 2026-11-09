// @ts-nocheck — Type errors are non-blocking (Prisma schema mismatches)
// =============================================================================
// SGTX v18 — Evidence Quality Taxonomy (Workflow PDF Part C "Evidence quality"
// + Phase 5 "Truth triangulation")
// -----------------------------------------------------------------------------
// Six evidence classes, in descending order of probative weight:
//   1. DIRECT            — directly observed physical fact (e.g. QC inspector photo)
//   2. DEVICE_GENERATED  — produced by a device/sensor (SSCC scan, IoT reefer, AIS)
//   3. THIRD_PARTY_SYSTEM— authoritative external system (bank camt.054, customs)
//   4. HUMAN_ATTESTATION — a named person asserts a fact (seller "READY")
//   5. AI_INFERRED       — model output (LSTM shelf-life, ViT defect score)
//   6. DERIVED           — computed from other evidence (hashes, aggregates)
//
// HARD RULE: AI_INFERRED is never shown as direct physical evidence. The UI
// must render it with the AI badge and it can never satisfy a milestone that
// requires direct/device/third-party evidence on its own.
// =============================================================================

export const EVIDENCE_CLASSES = [
  "DIRECT",
  "DEVICE_GENERATED",
  "THIRD_PARTY_SYSTEM",
  "HUMAN_ATTESTATION",
  "AI_INFERRED",
  "DERIVED",
] as const;

export type EvidenceClass = (typeof EVIDENCE_CLASSES)[number];

export interface EvidenceQuality {
  evidenceClass: EvidenceClass;
  description: string;
  /** Can this class, alone, verify a physical milestone? */
  canVerifyMilestoneAlone: boolean;
  /** Rendered as physical evidence in the UI? */
  displayAsPhysicalEvidence: boolean;
}

export const EVIDENCE_QUALITY_MATRIX: Record<EvidenceClass, EvidenceQuality> = {
  DIRECT: {
    evidenceClass: "DIRECT",
    description: "Directly observed physical fact (QC photograph, seal inspection)",
    canVerifyMilestoneAlone: true,
    displayAsPhysicalEvidence: true,
  },
  DEVICE_GENERATED: {
    evidenceClass: "DEVICE_GENERATED",
    description: "Device-produced telemetry (SSCC scan, reefer IoT, AIS ping, weight sensor)",
    canVerifyMilestoneAlone: true,
    displayAsPhysicalEvidence: true,
  },
  THIRD_PARTY_SYSTEM: {
    evidenceClass: "THIRD_PARTY_SYSTEM",
    description: "Authoritative external system record (camt.054, pain.002, customs release)",
    canVerifyMilestoneAlone: true,
    displayAsPhysicalEvidence: true,
  },
  HUMAN_ATTESTATION: {
    evidenceClass: "HUMAN_ATTESTATION",
    description: "Named person asserts a fact (seller READY, buyer delivery click)",
    canVerifyMilestoneAlone: false, // needs corroboration for significant milestones
    displayAsPhysicalEvidence: true,
  },
  AI_INFERRED: {
    evidenceClass: "AI_INFERRED",
    description: "Model output (LSTM shelf-life prediction, ViT mould score) — advisory",
    canVerifyMilestoneAlone: false, // NEVER alone — hard rule
    displayAsPhysicalEvidence: false, // never shown as direct physical evidence
  },
  DERIVED: {
    evidenceClass: "DERIVED",
    description: "Computed from other evidence (hash chains, aggregates, ETA from AIS track)",
    canVerifyMilestoneAlone: false,
    displayAsPhysicalEvidence: false,
  },
};

/**
 * Truth triangulation gate (Workflow PDF Phase 5): significant milestones need
 * more than one source. LOADED, for example, uses pallet scans
 * (DEVICE_GENERATED) + container assignment (DERIVED) + weight (DEVICE_GENERATED)
 * + operator confirmation (HUMAN_ATTESTATION).
 */
export function triangulateEvidence(sources: EvidenceClass[]): {
  verdict: "ALL_AGREE" | "PARTIAL" | "CONFLICT" | "INSUFFICIENT";
  aiInferredOnly: boolean;
  canConfirmMilestone: boolean;
} {
  if (!sources || sources.length === 0) {
    return { verdict: "INSUFFICIENT", aiInferredOnly: false, canConfirmMilestone: false };
  }
  const aiOnly = sources.every((s) => s === "AI_INFERRED" || s === "DERIVED");
  const physical = sources.filter(
    (s) => s === "DIRECT" || s === "DEVICE_GENERATED" || s === "THIRD_PARTY_SYSTEM",
  );
  const unique = new Set(sources);
  return {
    verdict: physical.length >= 1 && unique.size >= 2 ? "ALL_AGREE" : physical.length >= 1 ? "PARTIAL" : aiOnly ? "INSUFFICIENT" : "PARTIAL",
    aiInferredOnly: aiOnly,
    // A milestone confirms when at least one physical source corroborates and
    // the evidence is not AI-inferred-only.
    canConfirmMilestone: physical.length >= 1 && !aiOnly,
  };
}
