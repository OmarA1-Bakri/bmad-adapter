/**
 * BMAD v6 TypeScript Interfaces
 * Extracted from: /home/omar/bmad_mad_claude_code_plugin/bmad_repo_docs.md
 * Extended for Plugin Sugar Integration
 *
 * NAMING CONVENTIONS:
 * - YAML interfaces: Use snake_case to match YAML schema exactly
 * - Runtime interfaces: Use camelCase (TypeScript convention)
 * - Types/Enums: Use PascalCase
 * - Constants: Use SCREAMING_SNAKE_CASE
 */

import path from 'path';

/**
 * Continue with original content below
 */

// ============================================================================
// 1. AGENT YAML INTERFACES
// ============================================================================

/**
 * Complete Agent YAML structure
 */
export interface AgentYAML {
  agent: Agent;
}

/**
 * Agent root object
 */
export interface Agent {
  metadata: AgentMetadata;
  persona: AgentPersona;
  critical_actions?: readonly string[];
  prompts?: readonly AgentPrompt[];
  menu?: readonly MenuItem[];
}

/**
 * Agent metadata - identifies and describes the agent
 */
export interface AgentMetadata {
  /** Unique identifier pattern: bmad/{module}/agents/{filename}.md */
  id: string;

  /** Display name (e.g., "Sarah", "John", "Helper") */
  name: string;

  /** Professional title (e.g., "Product Manager") */
  title: string;

  /** Single emoji (e.g., 🤖, 📋, 🎯) */
  icon: string;

  /** Module name for module agents (e.g., "bmm", "bmb", "cis") */
  module: string;

  /**
   * Agent type determining behavior and context access
   * @default "simple" if not specified
   */
  type?: "simple" | "expert" | "module";
}

/**
 * Agent personality and communication profile
 */
export interface AgentPersona {
  /** Primary function/expertise (1-2 lines) */
  role: string;

  /** Background and strengths (3-5 lines) */
  identity: string;

  /** How agent interacts (3-5 lines) */
  communication_style: string;

  /** Core beliefs and methodology (array of 3-5 principles) */
  principles: readonly string[];
}

/**
 * Prompt definition for inline actions
 */
export interface AgentPrompt {
  /** Unique identifier */
  id: string;

  /** Prompt content (can be multiline) */
  content: string;
}

// ============================================================================
// MENU ITEMS - DISCRIMINATED UNION (CRITICAL FIX #2)
// ============================================================================

/**
 * Base properties shared by all menu items
 */
interface BaseMenuItem {
  /** Command name (kebab-case, no asterisk) */
  trigger: string;

  /** Description of what the command does */
  description: string;

  /** Supporting data file (optional) */
  data?: string;
}

/**
 * Menu item that triggers a workflow
 */
export interface WorkflowMenuItem extends BaseMenuItem {
  kind: 'workflow';
  workflow: string;
}

/**
 * Menu item that executes a task
 */
export interface ExecMenuItem extends BaseMenuItem {
  kind: 'exec';
  exec: string;
}

/**
 * Menu item that runs an inline action
 */
export interface ActionMenuItem extends BaseMenuItem {
  kind: 'action';
  action: string;
}

/**
 * Menu item that validates a workflow
 * @property validateWorkflow - ID of workflow to validate
 * @property workflow - Optional path to workflow YAML (for metadata)
 */
export interface ValidateWorkflowMenuItem extends BaseMenuItem {
  kind: 'validate-workflow';
  validateWorkflow: string;
  workflow?: string;
}

/**
 * Menu item - discriminated union ensuring exactly one handler
 */
export type MenuItem =
  | WorkflowMenuItem
  | ExecMenuItem
  | ActionMenuItem
  | ValidateWorkflowMenuItem;

// ============================================================================
// 2. WORKFLOW YAML INTERFACES
// ============================================================================

/**
 * Complete Workflow YAML structure
 */
export interface WorkflowYAML {
  name: string;
  description: string;
  installed_path: string;
  /**
   * Template configuration
   * - string: Path to custom template file
   * - true: Use default template
   * - false: No template (action workflow)
   */
  template: string | boolean;
  instructions: string;
  validation?: string;
  config_source: string;
  output_folder: string;
  user_name: string;
  communication_language: string;
  date: string;
  default_output_file: string;
  standalone: boolean;
  input_file_patterns?: InputFilePatterns;
  web_bundle?: WebBundleConfig;
  /**
   * Workflow phases (for multi-phase workflows)
   */
  phases?: Array<{
    name: string;
    steps?: Array<{
      id: string;
      agent?: string;
      prompt?: string;
    }>;
  }>;
  /**
   * Workflow metadata (tags, tracks, duration, etc.)
   */
  metadata?: {
    tracks?: string[];
    estimatedDuration?: string;
    [key: string]: unknown;
  };
}

/**
 * Document pattern for file discovery
 */
export interface DocumentPattern {
  /**
   * Glob pattern for whole document
   * @example "docs/spec.md"
   */
  whole?: string;

  /**
   * Glob pattern for sharded documents
   * @example "docs/spec-*.md"
   */
  sharded?: string;

  /**
   * Pattern for shard index file
   * @example "docs/spec-index.yaml"
   */
  sharded_index?: string;

  /**
   * Pattern for single shard
   * @example "docs/spec-{n}.md"
   */
  sharded_single?: string;
}

/**
 * File pattern configuration for document discovery
 */
export type InputFilePatterns = Record<string, DocumentPattern>;

/**
 * Web bundle configuration for deployment
 */
export interface WebBundleConfig {
  name: string;
  description: string;
  author: string;
  instructions: string;
  validation?: string;
  template?: string | boolean;
  data_file?: string;
  web_bundle_files: readonly string[];
  existing_workflows?: Record<string, string>;
}

// ============================================================================
// 3. CUSTOMIZATION LAYER INTERFACES
// ============================================================================

/**
 * Customization file structure
 */
export interface CustomizeYAML {
  agent?: {
    metadata?: {
      name?: string;
    };
  };
  persona?: AgentPersona;
  critical_actions?: readonly string[];
  memories?: readonly string[];
  menu?: readonly MenuItem[];
  prompts?: readonly AgentPrompt[];
}

/**
 * Result of merging base agent and customization
 */
export interface MergedAgent extends Agent {
  metadata: AgentMetadata & {
    customized: boolean;
    customizePath?: string;
  };
}

// ============================================================================
// 4. PLUGIN SUGAR INTEGRATION INTERFACES (CRITICAL FIX #1)
// ============================================================================

/**
 * Track types - single source of truth
 */
export const TRACKS = ['quick-flow', 'method', 'enterprise'] as const;
export type Track = typeof TRACKS[number];

/**
 * Workflow phase types - single source of truth
 */
export const PHASES = ['analysis', 'planning', 'solutioning', 'implementation'] as const;
export type Phase = typeof PHASES[number];

/**
 * Manifest file structure
 */
export interface Manifest {
  modules: readonly string[];
  project_name: string;
  user_name: string;
  communication_language?: string;
  /** Extension point for additional manifest fields */
  extensions?: Record<string, unknown>;
}

/**
 * Repository context for track selection
 */
export interface RepoContext {
  projectRoot: string;
  gitCommit?: string;
  modifiedFiles?: readonly string[];
  gitDiffLines?: number;
  languages: readonly string[];
  frameworks: readonly string[];
  fileCount: number;
  /**
   * Whether this project handles critical systems (financial, healthcare, infrastructure)
   * Affects track selection - mission-critical projects default to 'enterprise' track
   * @default false - Inferred from compliance array or can be set explicitly
   */
  missionCritical?: boolean;
  compliance?: readonly string[];
  /**
   * Project description (for keyword extraction)
   */
  description?: string;
}

/**
 * Track selection result
 */
export interface TrackSelection {
  id: Track;
  rationale: string;
  recommendedWorkflows: readonly string[];
  agents: readonly string[];
  skipWorkflows?: readonly string[];
}

/**
 * Project metadata
 */
export interface ProjectMeta {
  name: string;
  goal: string;
  track: Track;
}

/**
 * Current story information
 */
export interface CurrentStory {
  id: string;
  title: string;
  context_xml?: string;
}

/**
 * Technical decision record
 */
export interface TechDecision {
  id: string;
  category: 'architecture' | 'framework' | 'library' | 'pattern' | 'tool';
  decision: string;
  rationale: string;
  alternatives?: readonly string[];
  consequences?: readonly string[];
  /**
   * ISO 8601 timestamp
   * @example "2025-11-10T12:00:00.000Z"
   */
  timestamp: string;
}

/**
 * Technical specification
 */
export interface TechSpec {
  path: string;
  decisions: readonly TechDecision[];
}

/**
 * Resource limits for performance requirements
 */
export interface ResourceLimits {
  cpu?: string;
  memory?: string;
  storage?: string;
}

/**
 * Performance requirements
 */
export interface PerformanceRequirements {
  /** Maximum acceptable response time in milliseconds */
  responseTime?: number;
  /** Requests per second */
  throughput?: number;
  /** Resource constraints */
  resourceLimits?: ResourceLimits;
}

/**
 * Security requirements
 */
export interface SecurityRequirements {
  /** Required authentication methods */
  authentication?: readonly string[];
  /** Required authorization model */
  authorization?: string;
  /** Encryption requirements */
  encryption?: {
    atRest: boolean;
    inTransit: boolean;
  };
  /** Compliance standards */
  compliance?: readonly string[];
}

/**
 * Scalability requirements
 */
export interface ScalabilityRequirements {
  /** Expected concurrent users */
  concurrentUsers?: number;
  /** Horizontal scaling enabled */
  horizontalScaling?: boolean;
  /** Load balancing required */
  loadBalancing?: boolean;
  /** Caching strategy */
  caching?: string;
}

/**
 * Non-functional requirements state
 */
export interface NFRState {
  performance?: PerformanceRequirements;
  security?: SecurityRequirements;
  scalability?: ScalabilityRequirements;
}

/**
 * Workflow execution state
 */
export interface WorkflowState {
  current_phase: Phase;
  track: Track;
  completed_workflows: readonly string[];
}

/**
 * Execution context passed through workflow steps
 * All fields are explicitly typed - no unknown types
 */
export interface ExecutionContext {
  project_meta: ProjectMeta;
  repo_scan: RepoContext;
  current_story?: CurrentStory;
  tech_spec?: TechSpec;
  nfr_state?: NFRState;
  workflow_state: WorkflowState;
  /** Extension point for plugin-specific context */
  extensions?: Record<string, unknown>;
}

/**
 * Workflow step definition
 */
export interface WorkflowStep {
  id: string;
  description: string;
  requiredRole: string;
  action: string;
  inputs: readonly string[];
  outputs: readonly string[];
  optional?: boolean;
}

/**
 * Execution plan for a workflow
 */
export interface ExecutionPlan {
  workflow: WorkflowDef;
  track: Track;
  phase: Phase;
  steps: readonly WorkflowStep[];
  agentTeam: readonly AgentDef[];
  context: ExecutionContext;
}

/**
 * Artifact type
 */
export type ArtifactType =
  | 'markdown'
  | 'yaml'
  | 'json'
  | 'xml'
  | 'diagram'
  | 'code'
  | 'specification';

/**
 * Artifact produced by workflow execution
 */
export interface Artifact {
  name: string;
  path: string;
  type: ArtifactType;
  mimeType?: string;
  hash?: string;
  size?: number;
}

/**
 * Step status
 */
export type StepStatus = 'completed' | 'failed' | 'in_progress';

/**
 * Execution status
 */
export type ExecutionStatus = 'completed' | 'failed' | 'blocked';

/**
 * Log entry for execution tracking
 */
export interface LogEntry {
  step: string;
  agent?: string;
  status: StepStatus;
  error?: string;
  duration?: number;
  /**
   * Unix timestamp in milliseconds
   * @example Date.now()
   */
  timestamp: number;
}

/**
 * Result of workflow execution
 */
export interface ExecutionResult {
  status: ExecutionStatus;
  artifacts: readonly Artifact[];
  logs: readonly LogEntry[];
  error?: WorkflowExecutionError | SchemaError | ParseError;
}

/**
 * Command definition from agent menus
 */
export interface CommandDef {
  trigger: string;
  namespace: string;
  kind: MenuItem['kind'];
  target: string;
  description: string;
  agentId: string;
  module: string;
}

/**
 * Agent definition after loading
 */
export interface AgentDef extends Agent {
  /** Source file path */
  sourcePath: string;
  /** Compiled agent path */
  compiledPath?: string;
  /** Whether customization was applied */
  customized: boolean;
  /** Customization file path if customized */
  customizePath?: string;
  /** Load timestamp */
  loadedAt: Date;
}

/**
 * Workflow definition after loading
 */
export interface WorkflowDef extends WorkflowYAML {
  /** Workflow unique ID */
  id: string;
  /** Module this workflow belongs to */
  module: string;
  /** Phase (derived from path or metadata) */
  phase: Phase;
  /** Source file path */
  sourcePath: string;
}

// ============================================================================
// 5. VALIDATION INTERFACES
// ============================================================================

/**
 * Validation result
 */
export interface ValidationResult {
  valid: boolean;
  errors: readonly ValidationError[];
  warnings: readonly ValidationWarning[];
  metadata?: {
    checkedAt: string;
    schemaVersion: string;
  };
}

export interface ValidationError {
  field: string;
  message: string;
  value?: unknown;
  rule?: string;
}

export interface ValidationWarning {
  field: string;
  message: string;
  suggestion?: string;
}

// ============================================================================
// 6. ERROR CLASSES (CRITICAL FIX #3)
// ============================================================================

export class BMADError extends Error {
  constructor(message: string, public readonly code: string) {
    super(message);
    this.name = 'BMADError';

    // Maintains proper stack trace for where error was thrown (V8 only)
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    }

    // Fix prototype chain for instanceof checks
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class ParseError extends BMADError {
  constructor(message: string, public readonly filePath: string) {
    super(message, 'PARSE_ERROR');
    this.name = 'ParseError';

    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    }
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class SchemaError extends BMADError {
  constructor(message: string, public readonly field: string) {
    super(message, 'SCHEMA_ERROR');
    this.name = 'SchemaError';

    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    }
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class MissingDependencyError extends BMADError {
  constructor(message: string, public readonly dependency: string) {
    super(message, 'MISSING_DEPENDENCY');
    this.name = 'MissingDependencyError';

    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    }
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class InvalidSchemaError extends BMADError {
  constructor(message: string, public readonly validationErrors: readonly ValidationError[]) {
    super(message, 'INVALID_SCHEMA');
    this.name = 'InvalidSchemaError';

    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    }
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class WorkflowExecutionError extends BMADError {
  constructor(
    message: string,
    public readonly workflowId: string,
    public readonly step?: string
  ) {
    super(message, 'WORKFLOW_EXECUTION_ERROR');
    this.name = 'WorkflowExecutionError';

    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    }
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class AgentNotFoundError extends BMADError {
  constructor(public readonly role: string) {
    super(`Agent with role '${role}' not found in registry`, 'AGENT_NOT_FOUND');
    this.name = 'AgentNotFoundError';

    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    }
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export class FileNotFoundError extends BMADError {
  constructor(public readonly filePath: string) {
    super(`File not found: ${filePath}`, 'FILE_NOT_FOUND');
    this.name = 'FileNotFoundError';

    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    }
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/**
 * Error thrown when a method is not yet implemented
 *
 * Used for stub methods that need implementation.
 * Error message includes method name, reason, and optional reference to implementation plan.
 *
 * @example
 * ```typescript
 * throw new NotImplementedError(
 *   'initialize',
 *   'Requires agent discovery, workflow indexing, command registry',
 *   'PHASE_1_COMPLETION_PLAN.md Week 2 Days 1-3'
 * );
 * ```
 */
export class NotImplementedError extends BMADError {
  constructor(
    public readonly method: string,
    public readonly reason?: string,
    public readonly reference?: string
  ) {
    const msg = `Method '${method}' not implemented${reason ? ': ' + reason : ''}`;
    const fullMsg = reference ? `${msg}\nSee: ${reference}` : msg;
    super(fullMsg, 'NOT_IMPLEMENTED');
    this.name = 'NotImplementedError';

    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    }
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/**
 * Error thrown when a security violation is detected
 *
 * Used for path traversal attacks, invalid input, and other security concerns.
 * Helps prevent directory traversal vulnerabilities and other security issues.
 *
 * @example
 * ```typescript
 * if (module.includes('..')) {
 *   throw new SecurityError('Path traversal detected in module name', 'module');
 * }
 * ```
 */
export class SecurityError extends BMADError {
  constructor(message: string, public readonly field: string) {
    super(message, 'SECURITY_ERROR');
    this.name = 'SecurityError';

    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    }
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

// ============================================================================
// 7. TYPE GUARDS AND HELPERS (CRITICAL FIX #4)
// ============================================================================

/**
 * Type guard for AgentYAML - validates structure with nested field checking
 */
export function isAgentYAML(obj: unknown): obj is AgentYAML {
  if (typeof obj !== 'object' || obj === null) return false;

  const candidate = obj as Record<string, unknown>;

  if (!('agent' in candidate)) return false;
  if (typeof candidate.agent !== 'object' || candidate.agent === null) return false;

  const agent = candidate.agent as Record<string, unknown>;

  // Validate metadata exists and has required fields
  if (!('metadata' in agent) || typeof agent.metadata !== 'object' || agent.metadata === null) {
    return false;
  }
  const metadata = agent.metadata as Record<string, unknown>;
  const hasMetadataFields =
    'id' in metadata &&
    typeof metadata.id === 'string' &&
    'name' in metadata &&
    typeof metadata.name === 'string' &&
    'title' in metadata &&
    typeof metadata.title === 'string' &&
    'icon' in metadata &&
    typeof metadata.icon === 'string' &&
    'module' in metadata &&
    typeof metadata.module === 'string';

  // Validate persona exists and has required fields
  if (!('persona' in agent) || typeof agent.persona !== 'object' || agent.persona === null) {
    return false;
  }
  const persona = agent.persona as Record<string, unknown>;
  const hasPersonaFields =
    'role' in persona &&
    typeof persona.role === 'string' &&
    'identity' in persona &&
    typeof persona.identity === 'string' &&
    'communication_style' in persona &&
    typeof persona.communication_style === 'string' &&
    'principles' in persona &&
    Array.isArray(persona.principles);

  return hasMetadataFields && hasPersonaFields;
}

/**
 * Type guard for WorkflowYAML - validates structure
 */
export function isWorkflowYAML(obj: unknown): obj is WorkflowYAML {
  if (typeof obj !== 'object' || obj === null) return false;

  const candidate = obj as Record<string, unknown>;

  return (
    'name' in candidate &&
    typeof candidate.name === 'string' &&
    'description' in candidate &&
    typeof candidate.description === 'string' &&
    'installed_path' in candidate &&
    typeof candidate.installed_path === 'string' &&
    'config_source' in candidate &&
    typeof candidate.config_source === 'string'
  );
}

/**
 * Type guard for CustomizeYAML - validates structure with type checking
 */
export function isCustomizeYAML(obj: unknown): obj is CustomizeYAML {
  if (typeof obj !== 'object' || obj === null) return false;

  const candidate = obj as Record<string, unknown>;

  // Must have at least one customization field with correct type
  const hasAgent =
    'agent' in candidate && (typeof candidate.agent === 'object' || candidate.agent === null);
  const hasPersona =
    'persona' in candidate && (typeof candidate.persona === 'object' || candidate.persona === null);
  const hasMenu = 'menu' in candidate && Array.isArray(candidate.menu);
  const hasPrompts = 'prompts' in candidate && Array.isArray(candidate.prompts);
  const hasMemories = 'memories' in candidate && Array.isArray(candidate.memories);
  const hasCriticalActions = 'critical_actions' in candidate && Array.isArray(candidate.critical_actions);

  return hasAgent || hasPersona || hasMenu || hasPrompts || hasMemories || hasCriticalActions;
}

/**
 * Type guard for Track
 */
export function isValidTrack(track: unknown): track is Track {
  return TRACKS.includes(track as Track);
}

/**
 * Type guard for Phase
 */
export function isValidPhase(phase: unknown): phase is Phase {
  return PHASES.includes(phase as Phase);
}

/**
 * Type guard for MenuItem kind
 */
export function isWorkflowMenuItem(item: MenuItem): item is WorkflowMenuItem {
  return item.kind === 'workflow';
}

export function isExecMenuItem(item: MenuItem): item is ExecMenuItem {
  return item.kind === 'exec';
}

export function isActionMenuItem(item: MenuItem): item is ActionMenuItem {
  return item.kind === 'action';
}

export function isValidateWorkflowMenuItem(item: MenuItem): item is ValidateWorkflowMenuItem {
  return item.kind === 'validate-workflow';
}

// ============================================================================
// 8. VALIDATION CONSTANTS
// ============================================================================

/**
 * Validation patterns
 */
export const VALIDATION_PATTERNS = {
  KEBAB_CASE: /^[a-z]+(-[a-z]+)*$/,
  MODULE_ID: /^[a-z]{2,5}$/, // e.g., "bmm", "cis", "bmgd"
  EMOJI: /^[\p{Emoji}\p{Emoji_Component}]+$/u,
  AGENT_ID: /^bmad\/[a-z-]+\/agents\/[a-z-]+\.md$/,
} as const;

/**
 * Required fields for validation
 */
export const REQUIRED_FIELDS = {
  AGENT_METADATA: ["id", "name", "title", "icon", "module"] as const,
  AGENT_PERSONA: ["role", "identity", "communication_style", "principles"] as const,
  WORKFLOW: ["name", "description", "installed_path", "config_source"] as const,
} as const;

/**
 * Valid command types
 */
export const COMMAND_TYPES = ["workflow", "exec", "action", "validate-workflow"] as const;

/**
 * Valid agent types
 */
export const AGENT_TYPES = ["simple", "expert", "module"] as const;

// ============================================================================
// 8. YAML PARSING HELPERS
// ============================================================================

/**
 * Helper to check if value is a record object
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Parse raw YAML menu item and infer its kind based on handler presence
 *
 * BMAD YAML doesn't include a 'kind' discriminator - we infer it from
 * which handler field exists (workflow, exec, action, validate-workflow).
 *
 * @param raw - Raw menu item object from YAML
 * @returns Typed MenuItem with inferred kind
 * @throws {SchemaError} If item structure is invalid or has multiple/no handlers
 *
 * @example
 * ```typescript
 * // BMAD YAML format (no 'kind' field)
 * const yaml = { trigger: 'create-prd', label: 'Create PRD', workflow: 'prd/create.yaml' };
 *
 * // Parse and infer kind
 * const item = parseMenuItem(yaml);
 * // item = { kind: 'workflow', trigger: 'create-prd', label: 'Create PRD', workflow: 'prd/create.yaml' }
 * ```
 */
export function parseMenuItem(raw: unknown): MenuItem {
  if (!isRecord(raw)) {
    throw new SchemaError('MenuItem must be object', 'menu');
  }

  // Extract and validate base fields
  // BMAD YAML uses 'label' (display name) not 'description'
  const { trigger, label, description, data } = raw;
  if (!trigger || typeof trigger !== 'string' || trigger.trim() === '') {
    throw new SchemaError('MenuItem requires non-empty string trigger', 'menu.trigger');
  }

  // Use description if present, otherwise use label, otherwise use trigger
  const desc = (description && typeof description === 'string')
    ? description
    : (label && typeof label === 'string')
      ? label
      : trigger;

  const base: { trigger: string; description: string; data?: string } = {
    trigger: String(trigger),
    description: String(desc)
  };

  if (data && typeof data === 'string') {
    base.data = String(data);
  }

  // Detect which handlers are present
  // Note: validate-workflow can optionally have workflow field, so we need special handling
  const hasValidateWorkflow = !!raw['validate-workflow'];
  const handlers = [
    !hasValidateWorkflow && raw.workflow && 'workflow',  // Only count workflow if not validate-workflow
    raw.exec && 'exec',
    raw.action && 'action',
    hasValidateWorkflow && 'validate-workflow'
  ].filter(Boolean) as string[];

  // Validate exactly one handler
  if (handlers.length === 0) {
    throw new SchemaError(
      'MenuItem needs exactly one handler: workflow, exec, action, or validate-workflow',
      'menu'
    );
  }
  if (handlers.length > 1) {
    throw new SchemaError(
      `MenuItem has multiple handlers: ${handlers.join(', ')}. Only one allowed.`,
      'menu'
    );
  }

  // Build typed MenuItem based on inferred kind
  const handler = handlers[0];
  switch (handler) {
    case 'workflow':
      return {
        kind: 'workflow',
        ...base,
        workflow: String(raw.workflow)
      };

    case 'exec':
      return {
        kind: 'exec',
        ...base,
        exec: String(raw.exec)
      };

    case 'action':
      return {
        kind: 'action',
        ...base,
        action: String(raw.action)
      };

    case 'validate-workflow':
      return {
        kind: 'validate-workflow',
        ...base,
        validateWorkflow: String(raw['validate-workflow']),
        workflow: raw.workflow ? String(raw.workflow) : undefined
      };

    default:
      throw new SchemaError(`Unknown menu item handler: ${handler}`, 'menu');
  }
}

// ============================================================================
// 9. PATH RESOLUTION HELPERS
// ============================================================================

/**
 * Validate that a path component doesn't contain path traversal attempts
 * @param component - The path component to validate (module name, agent name, etc.)
 * @param fieldName - Name of the field for error messages
 * @throws {SecurityError} If path traversal is detected
 */
function validatePathComponent(component: string, fieldName: string): void {
  // Check for path traversal sequences
  if (component.includes('..')) {
    throw new SecurityError(`Path traversal detected in ${fieldName}: contains '..'`, fieldName);
  }

  // Check for absolute path attempts (Unix and Windows)
  if (component.startsWith('/') || component.startsWith('\\') || /^[a-zA-Z]:/.test(component)) {
    throw new SecurityError(`Absolute path detected in ${fieldName}: must be relative`, fieldName);
  }

  // Check for directory separators (component should be a single name)
  if (component.includes('/') || component.includes('\\')) {
    throw new SecurityError(`Invalid ${fieldName}: contains path separators`, fieldName);
  }
}

/**
 * Validate that a resolved path is within the allowed root directory
 * @param resolvedPath - The fully resolved path to validate
 * @param rootPath - The root directory that paths must be within
 * @param fieldName - Name of the field for error messages
 * @throws {SecurityError} If the resolved path escapes the root directory
 */
function validatePathWithinRoot(resolvedPath: string, rootPath: string, fieldName: string): void {
  const normalizedResolved = path.resolve(resolvedPath);
  const normalizedRoot = path.resolve(rootPath);

  if (!normalizedResolved.startsWith(normalizedRoot)) {
    throw new SecurityError(
      `Path traversal detected: ${fieldName} resolves outside root directory`,
      fieldName
    );
  }
}

/**
 * Get agent compiled path with validation
 * @throws {SchemaError} If module, agentName, or root are invalid
 * @throws {SecurityError} If path traversal is detected
 */
export function getAgentPath(module: string, agentName: string, root: string): string {
  if (!root || typeof root !== 'string' || root.trim() === '') {
    throw new SchemaError('Invalid root path: must be non-empty string', 'root');
  }

  // Security: Validate no path traversal FIRST (before format validation)
  // This ensures security errors are caught with SecurityError, not SchemaError
  validatePathComponent(module, 'module');
  validatePathComponent(agentName, 'agentName');

  // Format validation (after security checks)
  if (!VALIDATION_PATTERNS.MODULE_ID.test(module)) {
    throw new SchemaError(`Invalid module name: ${module}`, 'module');
  }
  if (!VALIDATION_PATTERNS.KEBAB_CASE.test(agentName)) {
    throw new SchemaError(`Invalid agent name: ${agentName}`, 'agentName');
  }

  const fullPath = path.join(root, 'bmad', module, 'agents', `${agentName}.md`);

  // Security: Ensure resolved path is within root
  validatePathWithinRoot(fullPath, root, 'agentPath');

  return fullPath;
}

/**
 * Get agent source YAML path
 * @throws {SchemaError} If module, agentName, or root are invalid
 * @throws {SecurityError} If path traversal is detected
 */
export function getAgentSourcePath(module: string, agentName: string, root: string): string {
  if (!root || typeof root !== 'string' || root.trim() === '') {
    throw new SchemaError('Invalid root path: must be non-empty string', 'root');
  }

  // Security: Validate no path traversal FIRST (before format validation)
  validatePathComponent(module, 'module');
  validatePathComponent(agentName, 'agentName');

  // Format validation (after security checks)
  if (!VALIDATION_PATTERNS.MODULE_ID.test(module)) {
    throw new SchemaError(`Invalid module name: ${module}`, 'module');
  }
  if (!VALIDATION_PATTERNS.KEBAB_CASE.test(agentName)) {
    throw new SchemaError(`Invalid agent name: ${agentName}`, 'agentName');
  }

  const fullPath = path.join(root, 'src', 'modules', module, 'agents', `${agentName}.agent.yaml`);

  // Security: Ensure resolved path is within root
  validatePathWithinRoot(fullPath, root, 'agentSourcePath');

  return fullPath;
}

/**
 * Get customization file path
 * @throws {SchemaError} If module, agentName, or root are invalid
 * @throws {SecurityError} If path traversal is detected
 */
export function getCustomizePath(module: string, agentName: string, root: string): string {
  if (!root || typeof root !== 'string' || root.trim() === '') {
    throw new SchemaError('Invalid root path: must be non-empty string', 'root');
  }

  // Security: Validate no path traversal FIRST (before format validation)
  validatePathComponent(module, 'module');
  validatePathComponent(agentName, 'agentName');

  // Format validation (after security checks)
  if (!VALIDATION_PATTERNS.MODULE_ID.test(module)) {
    throw new SchemaError(`Invalid module name: ${module}`, 'module');
  }
  if (!VALIDATION_PATTERNS.KEBAB_CASE.test(agentName)) {
    throw new SchemaError(`Invalid agent name: ${agentName}`, 'agentName');
  }

  const fullPath = path.join(root, 'bmad', '_cfg', 'agents', `${module}-${agentName}.customize.yaml`);

  // Security: Ensure resolved path is within root
  validatePathWithinRoot(fullPath, root, 'customizePath');

  return fullPath;
}

/**
 * Get workflow YAML path
 * @throws {SchemaError} If module, workflowPath, or root are invalid
 * @throws {SecurityError} If path traversal is detected
 */
export function getWorkflowPath(module: string, workflowPath: string, root: string): string {
  if (!root || typeof root !== 'string' || root.trim() === '') {
    throw new SchemaError('Invalid root path: must be non-empty string', 'root');
  }
  if (!workflowPath || typeof workflowPath !== 'string' || workflowPath.trim() === '') {
    throw new SchemaError('Invalid workflow path: must be non-empty string', 'workflowPath');
  }

  // Security: Validate no path traversal FIRST (before format validation)
  validatePathComponent(module, 'module');
  validatePathComponent(workflowPath, 'workflowPath');

  // Format validation (after security checks)
  if (!VALIDATION_PATTERNS.MODULE_ID.test(module)) {
    throw new SchemaError(`Invalid module name: ${module}`, 'module');
  }

  const fullPath = path.join(root, 'bmad', module, 'workflows', workflowPath, 'workflow.yaml');

  // Security: Ensure resolved path is within root
  validatePathWithinRoot(fullPath, root, 'workflowPath');

  return fullPath;
}
