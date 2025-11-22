/**
 * BMAD Adapter - Public API
 *
 * Main entry point for BMAD integration with Plugin Sugar.
 * Provides type-safe access to BMAD agents, workflows, and execution.
 *
 * @module @bmad/adapter
 *
 * @example
 * ```typescript
 * import { BMADAdapter, AgentRegistry, ManifestLoader } from '@bmad/adapter';
 *
 * // Initialize adapter
 * const adapter = new BMADAdapter({ rootPath: '/path/to/bmad' });
 * await adapter.initialize();
 *
 * // Select track
 * const track = await adapter.selectTrack({
 *   repoContext: { hasTests: true, hasCI: true },
 *   estimatedLOC: 150,
 * });
 *
 * // Get agent registry
 * const registry = adapter.getRegistry();
 * const agent = await registry.registerAgent('bmm', 'pm');
 * ```
 */

// Main adapter
export { BMADAdapter } from './adapter.js';
export type {
  BMADAdapterOptions,
  TrackCriteria,
  WorkflowExecutionOptions,
} from './adapter.js';

// Agent registry
export { AgentRegistry } from './agent-registry.js';
export type { AgentRegistryOptions, AgentLookupResult } from './agent-registry.js';

// Manifest loader
export { ManifestLoader } from './manifest-loader.js';
export type { ManifestLoaderOptions, ManifestLoadResult } from './manifest-loader.js';

// Core types
export type {
  // YAML structures
  AgentYAML,
  WorkflowYAML,
  CustomizeYAML,
  Agent,
  AgentDef,
  AgentMetadata,
  AgentPersona,
  AgentPrompt,
  MenuItem,
  WorkflowMenuItem,
  ExecMenuItem,
  ActionMenuItem,
  ValidateWorkflowMenuItem,

  // Execution
  Track,
  Phase,
  ExecutionContext,
  ExecutionPlan,
  ExecutionResult,
  TrackSelection,
  WorkflowDef,
  WorkflowStep,
  StepStatus,
  ExecutionStatus,
  Artifact,
  ArtifactType,
  LogEntry,

  // Repository context
  RepoContext,
  ProjectMeta,
  CurrentStory,
  TechDecision,
  TechSpec,
  NFRState,
  PerformanceRequirements,
  SecurityRequirements,
  ScalabilityRequirements,
  WorkflowState,

  // Validation
  ValidationResult,
  ValidationError,
  ValidationWarning,
} from './types.js';

// Error classes
export {
  BMADError,
  ParseError,
  SchemaError,
  FileNotFoundError,
  NotImplementedError,
  MissingDependencyError,
  InvalidSchemaError,
  WorkflowExecutionError,
  AgentNotFoundError,
} from './types.js';

// Constants
export { TRACKS, PHASES } from './types.js';

// Type guards
export {
  isAgentYAML,
  isWorkflowYAML,
  isCustomizeYAML,
  isValidTrack,
  isValidPhase,
  isWorkflowMenuItem,
  isExecMenuItem,
  isActionMenuItem,
  isValidateWorkflowMenuItem,
} from './types.js';

// YAML parsing helpers
export { parseMenuItem } from './types.js';

// Path helpers
export { getAgentPath, getAgentSourcePath, getCustomizePath, getWorkflowPath } from './types.js';

// Validation patterns
export { VALIDATION_PATTERNS } from './types.js';
