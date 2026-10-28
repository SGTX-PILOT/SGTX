// SGTX Brain OS — Core Types
// The intelligence operating system that orchestrates the entire SGTX platform.
// Every feature, add-on, and compliance module is controlled by the Brain.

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
    timestamp: string;
    tenantGtid?: string;
  };
}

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
  jsonSchema?: any;
  fallbackToWeb?: boolean;
  temperature?: number;
  responseFormat?: string;
  structured?: boolean;
}

export interface InferenceResult {
  content: string;
  provider: string;
  model: string;
  latencyMs: number;
  costUsd: number;
  fallbackUsed: boolean;
  correlationId?: string;
  structured?: any;
  authority?: any;
  tokensIn?: number;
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
  metadata?: any;
}

export interface ModelVersion {
  id: string;
  modelName: string;
  version: string;
  stage: "candidate" | "shadow" | "canary" | "production" | "deprecated";
  status?: string;
  accuracy: number;
  sampleSize: number;
  validatedAt?: string;
  deployedAt?: string | null;
  validationStatus?: string;
  performanceMetrics?: any;
}

export interface KnowledgeEntry {
  id: string;
  domain: string;
  pattern: string;
  confidence: number;
  source: string;
  sampleSize: number;
  createdAt: string;
  metadata?: any;
}

// Adapter interface for model inference (used by validation-gate.ts + federated.ts)
export interface ModelAdapter {
  id: string;
  infer(input: InferenceRequest): Promise<InferenceResult>;
}

// Brain event type alias (used by brain-os index.ts)
export type BrainEventType = string;

// ── Additional type exports for codebase compatibility ──────────────────────

// Constitutional gate types (used by constitutional-gate.ts)
export interface ConstitutionalDecision {
  verdict: "ALLOW" | "CONDITIONAL" | "DENY";
  conditions: ConstitutionalCondition[];
  reason: string;
}

export interface ConstitutionalCondition {
  condition_id: string;
  label: string;
  status: "met" | "unmet" | "waived";
}

// BrainEvent augmentation (causationId used by orchestrator.ts)
// Re-declare BrainEvent to include causationId
export interface BrainEvent<T = any> {
  type: string;
  source: string;
  correlationId?: string;
  causationId?: string;
  timestamp: string;
  tenantGtid?: string;
  data: T;
}
