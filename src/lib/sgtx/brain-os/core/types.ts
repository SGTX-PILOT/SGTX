// SGTX Brain OS — Core Types
// The intelligence operating system that orchestrates the entire SGTX platform.
// Every feature, add-on, and compliance module is controlled by the Brain.

/** AI Authority Ladder. A5 (autonomous execution) is constitutionally forbidden. */
export type AuthorityLevel = "A0" | "A1" | "A2" | "A3" | "A4" | "A5";
export type ConstitutionalVerdict = "ALLOW" | "CONDITIONAL" | "DENY";

export interface BrainEvent<T = any> {
  id: string;
  type: string;
  aggregateId: string;
  payload: T;
  metadata: {
    source: string;
    correlationId?: string;
    /** Id of the event that caused this one — preserves the causal chain across modules. */
    causationId?: string;
    timestamp: string;
    tenantGtid?: string;
  };
}

/** Event type name carried on a BrainEvent. */
export type BrainEventType = BrainEvent["type"];

export type EventHandler<T = any> = (event: BrainEvent<T>) => Promise<void> | void;

export interface BrainModule {
  id: string;
  name: string;
  version: string;
  type: "capability" | "learning" | "infrastructure";
  authority: AuthorityLevel;
  description: string;
  capabilities: string[];
  subscriptions?: string[];
  initialize?(): Promise<void>;
  shutdown?(): Promise<void>;
  healthCheck?(): Promise<{ healthy: boolean; latencyMs: number }>;
  invoke?(capability: string, input: any): Promise<any>;
}

export interface InferenceRequest {
  systemPrompt: string;
  userPrompt: string;
  authority: AuthorityLevel;
  maxTokens?: number;
  correlationId?: string;
  /** Sampling temperature; the adapter applies its own default when omitted. */
  temperature?: number;
  /** Requested response shape — "json" asks the adapter for JSON-only output. */
  responseFormat?: "text" | "json";
  /** JSON Schema describing the expected response (used with responseFormat "json"). */
  jsonSchema?: Record<string, unknown>;
  /** Router-level opt-out of the web search + read fallback (enabled unless explicitly false). */
  fallbackToWeb?: boolean;
}

export interface InferenceResult {
  content: string;
  provider: string;
  model: string;
  latencyMs: number;
  costUsd: number;
  fallbackUsed: boolean;
  correlationId?: string;
  /** Structured payload when the adapter produced one (e.g. a parsed JSON response). */
  structured?: unknown;
  /** Authority level the responding adapter served the request at. */
  authority?: AuthorityLevel;
  tokensIn?: number;
  tokensOut?: number;
}

/**
 * Uniform contract every model adapter implements (the single, canonical
 * definition — adapters/model-adapters.ts re-exports it). Cloud adapters are
 * owned by the ProviderRouter; learning-layer adapters (federated global model,
 * RL policy) register against this contract in the module registry.
 */
export interface ModelAdapter {
  /** Stable adapter identifier (e.g. "gemini", "openai", "groq", "static"). */
  readonly id: string;
  /** Human-readable adapter name. */
  readonly name: string;
  /** Underlying provider family. */
  readonly provider: string;
  /** Default model identifier this adapter targets. */
  readonly model: string;
  /** Authority level this adapter may serve. */
  readonly authority: AuthorityLevel;
  /** True once initialize() has succeeded and healthCheck() last passed. */
  available: boolean;
  /** Perform any expensive setup (SDK bootstrap, connection probe). */
  initialize(): Promise<void>;
  /** Run an inference request. Throws on failure. */
  infer(input: InferenceRequest): Promise<InferenceResult>;
  /** Lightweight liveness probe. */
  healthCheck(): Promise<{ healthy: boolean; latencyMs: number }>;
}

export interface LearningFeedback {
  id: string;
  decisionId: string;
  actualOutcome: "success" | "failure" | "partial";
  outcomeDetails: string;
  expectedOutcome: string;
  deviationScore: number;
  feedbackSource: "system" | "human" | "outcome-monitor";
  createdAt: string;
  /** Free-form context (source event, trade lane, decision scope …). Values are untrusted — narrow before use. */
  metadata?: Record<string, unknown>;
}

/** Deployment lifecycle: candidate → shadow → canary → production (→ deprecated). */
export type ModelDeploymentStage = "candidate" | "shadow" | "canary" | "production" | "deprecated";

/** Validation-gate outcome recorded for a model version. */
export type ModelValidationStatus = "pending" | "validated" | "rejected";

/** Live performance tracking for a model version. Always initialised by ModelRegistry.registerCandidate(). */
export interface ModelPerformanceMetrics {
  /** Fraction of evaluated cases answered correctly, in [0, 1]. */
  accuracy: number;
  /** Mean inference latency in milliseconds (0 = not yet measured). */
  latencyMs: number;
  /** Estimated USD cost of one inference (0 = not yet measured). */
  costPerInference: number;
  /** Number of observations these metrics are computed over. */
  sampleSize: number;
}

export interface ModelVersion {
  id: string;
  modelName: string;
  version: string;
  stage: ModelDeploymentStage;
  accuracy: number;
  sampleSize: number;
  validatedAt?: string;
  /** Current deployment status — updated by ModelRegistry.promote() / demote(). */
  status?: ModelDeploymentStage;
  /** ISO timestamp of the latest promotion to production; cleared on demotion. */
  deployedAt?: string;
  validationStatus?: ModelValidationStatus;
  /** Live metrics — required because consumers read it unguarded (the registry always initialises it). */
  performanceMetrics: ModelPerformanceMetrics;
}

export interface KnowledgeEntry {
  id: string;
  domain: string;
  pattern: string;
  confidence: number;
  source: string;
  sampleSize: number;
  createdAt: string;
}

// ── Constitutional gate (core/constitutional-gate.ts) ────────────────────────

export interface ConstitutionalCondition {
  condition_id: string;
  label: string;
  status: "met" | "unmet" | "waived";
}

export interface ConstitutionalDecision {
  decisionId: string;
  verdict: ConstitutionalVerdict;
  conditions: ConstitutionalCondition[];
  rationale: string;
  loomHash: string;
  signature: string;
  /** Versions of the rule modules whose checks produced this decision (hash-bound for audit). */
  moduleVersions: Record<string, string>;
  /** Confidence (0–1) of the AI advisory decision that fed the gate, when one was supplied. */
  aiConfidence?: number;
  createdAt: string;
}
