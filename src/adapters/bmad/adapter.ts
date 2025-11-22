/**
 * BMAD Adapter
 *
 * Main coordinator for BMAD integration with Plugin Sugar.
 * Orchestrates track selection, workflow routing, and execution.
 *
 * @module BMADAdapter
 */

import { ManifestLoader } from './manifest-loader.js';
import { AgentRegistry } from './agent-registry.js';
import { WorkflowDiscovery } from './workflow-discovery.js';
import { WorkflowRegistry, WorkflowDef } from './workflow-registry.js';
import {
  AgentDef,
  Track,
  Phase,
  ExecutionContext,
  ExecutionPlan,
  ExecutionResult,
  WorkflowYAML,
  TrackSelection,
  RepoContext,
  BMADError,
  SchemaError,
  NotImplementedError,
  getWorkflowPath,
} from './types.js';
import { Logger, createLogger } from '../../utils/logger.js';
import { CircuitBreaker } from '../../utils/circuit-breaker.js';
import { retry, shouldRetryTransientErrors } from '../../utils/retry.js';

/**
 * Failure record for tracking partial failures
 */
export interface FailureRecord {
  type: 'agent' | 'workflow' | 'customization';
  identifier: string;
  error: Error;
  timestamp: number;
  retryCount?: number;
}

/**
 * BMAD Adapter options
 */
export interface BMADAdapterOptions {
  /** Root path for BMAD installation */
  rootPath: string;

  /** Enable debug logging (default: false) */
  debug?: boolean;

  /** Custom manifest loader */
  manifestLoader?: ManifestLoader;

  /** Custom agent registry */
  agentRegistry?: AgentRegistry;

  /** Logger instance (optional, will create if not provided) */
  logger?: Logger;

  /** Enable circuit breakers (default: true) */
  enableCircuitBreakers?: boolean;

  /** Enable retry logic (default: true) */
  enableRetry?: boolean;

  /** Maximum retries for transient failures (default: 3) */
  maxRetries?: number;
}

/**
 * Track selection criteria
 */
export interface TrackCriteria {
  /** Repository context (optional for enhanced analysis) */
  repoContext?: RepoContext;

  /** Estimated lines of change */
  estimatedLOC?: number;

  /** Requires compliance checks */
  requiresCompliance?: boolean;

  /** Has architecture changes */
  hasArchitectureChanges?: boolean;

  /** Complexity level (1-10) - manual override */
  complexity?: number;

  /** Git diff for automatic complexity analysis */
  gitDiff?: string;
}

/**
 * Workflow execution options
 */
export interface WorkflowExecutionOptions {
  /** Workflow to execute */
  workflow: WorkflowYAML;

  /** Execution context */
  context: ExecutionContext;

  /** Assigned agents */
  agents: AgentDef[];

  /** Current phase */
  phase: Phase;

  /** Enable party mode (multi-agent collaboration) */
  partyMode?: boolean;
}

/**
 * BMADAdapter - Main coordinator for BMAD integration
 *
 * Provides high-level API for:
 * - Track selection based on task characteristics
 * - Workflow discovery and routing
 * - Agent assignment and coordination
 * - Execution planning and monitoring
 *
 * @example
 * ```typescript
 * const adapter = new BMADAdapter({ rootPath: '/path/to/bmad' });
 * await adapter.initialize();
 *
 * // Select track
 * const track = await adapter.selectTrack({
 *   repoContext: { hasTests: true, hasCI: true },
 *   estimatedLOC: 150,
 *   complexity: 5
 * });
 *
 * // Create execution plan
 * const plan = await adapter.planExecution({
 *   track: track.id,
 *   phase: 'analysis',
 *   context: executionContext
 * });
 * ```
 */
export class BMADAdapter {
  private static readonly MAX_DIFF_SIZE_BYTES = 5_000_000; // 5MB
  private static readonly MAX_DIFF_LINES = 100_000;       // 100k lines

  private readonly rootPath: string;
  private readonly debug: boolean;
  private readonly loader: ManifestLoader;
  private readonly registry: AgentRegistry;
  private readonly workflowRegistry: WorkflowRegistry;
  private readonly logger: Logger;
  private readonly enableCircuitBreakers: boolean;
  private readonly enableRetry: boolean;
  private readonly maxRetries: number;

  // Circuit breakers for different operations
  private readonly _agentLoadBreaker?: CircuitBreaker;
  // private readonly _workflowLoadBreaker?: CircuitBreaker;
  // private readonly _customizationBreaker?: CircuitBreaker;

  // Partial failure tracking
  private readonly failures: FailureRecord[] = [];
  private readonly failedAgents: Set<string> = new Set();
  // private readonly failedWorkflows: Set<string> = new Set();
  private isDegraded: boolean = false;

  private initialized: boolean = false;
  private initializationPromise: Promise<void> | null = null;

  constructor(options: BMADAdapterOptions) {
    if (!options.rootPath || typeof options.rootPath !== 'string') {
      throw new SchemaError('rootPath must be a non-empty string', 'rootPath');
    }

    this.rootPath = options.rootPath;
    this.debug = options.debug || false;
    this.enableCircuitBreakers = options.enableCircuitBreakers !== undefined ? options.enableCircuitBreakers : true;
    this.enableRetry = options.enableRetry !== undefined ? options.enableRetry : true;
    this.maxRetries = options.maxRetries || 3;

    this.logger = options.logger || createLogger({
      name: 'BMADAdapter',
      enabled: options.debug
    });

    // Initialize circuit breakers if enabled
    if (this.enableCircuitBreakers) {
      (this as any)._agentLoadBreaker = new CircuitBreaker({
        name: 'AgentLoader',
        failureThreshold: 5,
        resetTimeout: 60000,
        logger: this.logger,
        onStateChange: (state) => {
          this.logger.warn('Agent loader circuit breaker state changed', { state });
        },
      });

      // (this as any)._workflowLoadBreaker = new CircuitBreaker({
      //   name: 'WorkflowLoader',
      //   failureThreshold: 5,
      //   resetTimeout: 60000,
      //   logger: this.logger,
      //   onStateChange: (state) => {
      //     this.logger.warn('Workflow loader circuit breaker state changed', { state });
      //   },
      // });

      // (this as any)._customizationBreaker = new CircuitBreaker({
      //   name: 'Customization',
      //   failureThreshold: 3,
      //   resetTimeout: 30000,
      //   logger: this.logger,
      // });
    }

    this.loader = options.manifestLoader || new ManifestLoader({ rootPath: options.rootPath });
    this.registry =
      options.agentRegistry || new AgentRegistry({ rootPath: options.rootPath });
    this.workflowRegistry = new WorkflowRegistry({
      loader: async (path: string) => {
        const result = await this.loader.loadWorkflow(path);
        return result.data;
      },
    });
  }

  /**
   * Initialize the adapter (load manifests, register agents)
   *
   * Performs the following tasks:
   * 1. Discovers all agents in the BMAD installation
   * 2. Registers discovered agents in the registry
   * 3. Discovers all workflows
   * 4. Builds workflow indexes for fast lookup
   *
   * This method is safe to call multiple times, including concurrently.
   * If initialization is already complete, returns immediately.
   * If initialization is in progress, waits for it to complete.
   *
   * @param timeoutMs - Maximum time to wait for initialization (default: 30000ms)
   * @throws {BMADError} If initialization fails or times out
   */
  async initialize(timeoutMs: number = 30000): Promise<void> {
    // Already initialized - return immediately
    if (this.initialized) {
      return;
    }

    // Initialization in progress - wait for it to complete
    if (this.initializationPromise) {
      return this.initializationPromise;
    }

    // Start new initialization with timeout protection
    this.initializationPromise = this.doInitialize();

    let timeoutHandle: NodeJS.Timeout | undefined;

    try {
      // Race between initialization and timeout
      await Promise.race([
        this.initializationPromise,
        new Promise<void>((_, reject) => {
          timeoutHandle = setTimeout(
            () =>
              reject(
                new BMADError(
                  `Initialization timed out after ${timeoutMs}ms`,
                  'INITIALIZATION_TIMEOUT'
                )
              ),
            timeoutMs
          );
        }),
      ]);
    } finally {
      // CRITICAL: Clear timeout to prevent memory leak
      if (timeoutHandle !== undefined) {
        clearTimeout(timeoutHandle);
      }
      // Clear the promise so future calls see initialized=true
      this.initializationPromise = null;
    }
  }

  /**
   * Internal initialization implementation
   * @private
   */
  private async doInitialize(): Promise<void> {
    this.log('Starting initialization...');

    try {
      // Discover and register all agents
      const agentPaths = await this.discoverAgents();
      this.log(`Discovered ${agentPaths.length} agents`);

      await this.batchRegisterAgents(agentPaths);
      this.log('All agents registered successfully');

      // Discover and register all workflows
      const workflowDiscovery = new WorkflowDiscovery({
        rootPath: this.rootPath,
        debug: this.debug,
      });
      const workflowPaths = await workflowDiscovery.discoverWorkflows();
      this.log(`Discovered ${workflowPaths.length} workflows`);

      await this.batchRegisterWorkflows(workflowPaths);
      this.log('All workflows registered successfully');

      // Mark as initialized
      this.initialized = true;
      this.log('Initialization complete');
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      const initError = new BMADError(
        `Initialization failed: ${msg}`,
        'INITIALIZATION_FAILED'
      );
      // Preserve original stack trace for debugging
      if (error instanceof Error && error.stack) {
        initError.stack = error.stack;
      }
      throw initError;
    }
  }

  /**
   * Discover all agent YAML files in the BMAD installation
   *
   * Scans the following directories:
   * - {rootPath}/src/modules/[module]/agents/[name].agent.yaml
   *
   * @returns Array of discovered agent metadata (module and agent name)
   * @private
   */
  private async discoverAgents(): Promise<Array<{ module: string; agentName: string }>> {
    const { promises: fs } = await import('fs');
    const path = await import('path');
    const discovered: Array<{ module: string; agentName: string }> = [];

    const modulesPath = path.join(this.rootPath, 'src', 'modules');

    try {
      // Check if modules directory exists
      const modulesExist = await fs.access(modulesPath).then(() => true).catch(() => false);
      if (!modulesExist) {
        this.log(`Modules directory not found: ${modulesPath}`);
        return discovered;
      }

      // Read all module directories
      const modules = await fs.readdir(modulesPath, { withFileTypes: true });

      for (const moduleEntry of modules) {
        if (!moduleEntry.isDirectory()) continue;

        const moduleName = moduleEntry.name;
        const agentsPath = path.join(modulesPath, moduleName, 'agents');

        // Check if agents directory exists
        const agentsExist = await fs.access(agentsPath).then(() => true).catch(() => false);
        if (!agentsExist) {
          continue;
        }

        // Read all agent files
        const agentFiles = await fs.readdir(agentsPath, { withFileTypes: true });

        for (const agentFile of agentFiles) {
          if (!agentFile.isFile()) continue;
          if (!agentFile.name.endsWith('.agent.yaml')) continue;

          // Extract agent name from filename (remove .agent.yaml)
          const agentName = agentFile.name.replace(/\.agent\.yaml$/, '');

          // Validate agent name follows kebab-case convention (lowercase letters, numbers, hyphens)
          if (!/^[a-z][a-z0-9-]*$/.test(agentName)) {
            this.log(`Skipping invalid agent filename: ${agentFile.name} (must be kebab-case)`);
            continue;
          }

          discovered.push({
            module: moduleName,
            agentName
          });
        }
      }

      return discovered;
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      const discoveryError = new BMADError(
        `Agent discovery failed: ${msg}`,
        'DISCOVERY_FAILED'
      );
      // Preserve original stack trace for debugging
      if (error instanceof Error && error.stack) {
        discoveryError.stack = error.stack;
      }
      throw discoveryError;
    }
  }

  /**
   * Register multiple agents in batch with graceful degradation
   *
   * Continues with partial agent set if some fail. Uses circuit breakers
   * and retry logic to handle transient failures.
   *
   * @param agents - Array of agent metadata to register
   * @private
   */
  private async batchRegisterAgents(
    agents: Array<{ module: string; agentName: string }>
  ): Promise<void> {
    let registered = 0;
    let failed = 0;

    for (const agent of agents) {
      const agentId = `${agent.module}/${agent.agentName}`;

      try {
        // Use circuit breaker if enabled
        if (this.enableCircuitBreakers && this._agentLoadBreaker) {
          await this._agentLoadBreaker.execute(async () => {
            await this.registerAgentWithRetry(agent.module, agent.agentName);
          });
        } else {
          await this.registerAgentWithRetry(agent.module, agent.agentName);
        }

        registered++;
        this.log(`Registered ${agentId}`);
      } catch (error) {
        failed++;
        const err = error as Error;
        const msg = err.message || String(error);

        // Track failure
        this.recordFailure({
          type: 'agent',
          identifier: agentId,
          error: err,
          timestamp: Date.now(),
        });
        this.failedAgents.add(agentId);

        this.logger.error('Failed to register agent', {
          agentId,
          error: msg,
          stack: err.stack,
        });

        // Continue with other agents even if one fails
      }
    }

    this.log(`Batch registration complete: ${registered} succeeded, ${failed} failed`);

    // Mark as degraded if any failures occurred
    if (failed > 0) {
      this.isDegraded = true;
      this.logger.warn('System in degraded mode due to agent registration failures', {
        registered,
        failed,
        totalAgents: agents.length,
        failureRate: `${((failed / agents.length) * 100).toFixed(1)}%`,
      });
    }

    // Only fail if ALL agents failed
    if (registered === 0 && agents.length > 0) {
      throw new BMADError(
        'All agent registrations failed',
        'REGISTRATION_FAILED'
      );
    }
  }

  /**
   * Register agent with retry logic
   * @private
   */
  private async registerAgentWithRetry(module: string, agentName: string): Promise<void> {
    if (this.enableRetry) {
      await retry(
        async () => await this.registry.registerAgent(module, agentName),
        {
          maxRetries: this.maxRetries,
          initialDelay: 1000,
          operationName: `RegisterAgent:${module}/${agentName}`,
          shouldRetry: shouldRetryTransientErrors,
          logger: this.logger,
        }
      );
    } else {
      await this.registry.registerAgent(module, agentName);
    }
  }

  /**
   * Register multiple workflows in batch
   *
   * @param workflows - Array of workflow metadata to register
   * @private
   */
  private async batchRegisterWorkflows(
    workflows: Array<{ module: string; workflowName: string; filePath: string }>
  ): Promise<void> {
    let registered = 0;
    let failed = 0;

    for (const workflow of workflows) {
      try {
        // Register workflow metadata only (lazy-load YAML on first access)
        this.workflowRegistry.register({
          module: workflow.module,
          name: workflow.workflowName,
          path: workflow.filePath,
        });

        registered++;
        this.log(`Registered ${workflow.module}/${workflow.workflowName}`);
      } catch (error) {
        failed++;
        const msg = error instanceof Error ? error.message : String(error);
        this.log(`Failed to register ${workflow.module}/${workflow.workflowName}: ${msg}`);
        // Continue with other workflows even if one fails
      }
    }

    this.log(`Batch workflow registration complete: ${registered} succeeded, ${failed} failed`);

    if (registered === 0 && workflows.length > 0) {
      throw new BMADError(
        'All workflow registrations failed',
        'WORKFLOW_REGISTRATION_FAILED'
      );
    }
  }

  /**
   * Select appropriate track based on task criteria
   *
   * Uses the 3-track adaptive system:
   * - Quick Flow: Bug fixes, < 100 LOC, low complexity
   * - Method: Products/platforms, 100-1000 LOC, medium complexity
   * - Enterprise: Mission-critical, compliance, high complexity
   *
   * @param criteria - Track selection criteria
   * @returns Track selection with rationale
   */
  async selectTrack(criteria: TrackCriteria): Promise<TrackSelection> {
    this.ensureInitialized();

    const {
      estimatedLOC = 0,
      requiresCompliance = false,
      complexity: manualComplexity = 5,
      repoContext,
      gitDiff
    } = criteria;

    // Extract keywords from repo context
    const keywords = repoContext ? this.extractKeywords(repoContext) : [];

    // Analyze git diff complexity if provided
    const diffComplexity = gitDiff ? this.analyzeDiffComplexity(gitDiff) : 0;

    // Use higher of manual complexity or diff complexity
    const complexity = Math.max(manualComplexity, diffComplexity);

    // Check for compliance-related keywords
    const complianceKeywords = [
      'security', 'compliance', 'audit', 'gdpr', 'hipaa', 'sox',
      'pci', 'authentication', 'authorization', 'encryption'
    ];
    const hasComplianceKeywords = keywords.some(k =>
      complianceKeywords.some(ck => k.includes(ck))
    );

    // Build detailed rationale parts
    const reasons: string[] = [];

    // Enterprise track triggers
    if (requiresCompliance || hasComplianceKeywords) {
      reasons.push(requiresCompliance
        ? 'Explicit Compliance requirement'
        : `Compliance keywords detected: ${keywords.filter(k => complianceKeywords.some(ck => k.includes(ck))).join(', ')}`
      );
    }

    if (complexity >= 8) {
      if (diffComplexity > manualComplexity) {
        reasons.push(`Git diff analysis shows high complexity (${diffComplexity}/10)`);
      } else {
        reasons.push(`High complexity detected (${complexity}/10)`);
      }
    }

    // Return Enterprise if we have reasons
    if (reasons.length > 0) {
      return {
        id: 'enterprise',
        rationale: `${reasons.join('; ')}. Full governance and security review required.`,
        recommendedWorkflows: ['prd', 'arch', 'security-review'],
        agents: ['pm', 'architect', 'security-engineer'],
      };
    }

    // Quick Flow triggers - but NOT if we have compliance keywords
    if (estimatedLOC < 100 && complexity <= 3 && !hasComplianceKeywords) {
      return {
        id: 'quick-flow',
        rationale: 'Small change with low complexity, suitable for rapid iteration',
        recommendedWorkflows: ['tech-spec'],
        agents: ['dev'],
      };
    }

    // Default to Method track
    let rationale = 'Standard product development workflow with balanced rigor';
    if (keywords.length > 0) {
      rationale += ` (detected: ${keywords.slice(0, 3).join(', ')})`;
    }
    if (diffComplexity > 0) {
      rationale += `, complexity ${complexity}/10`;
    }

    return {
      id: 'method',
      rationale,
      recommendedWorkflows: ['prd', 'tech-spec'],
      agents: ['pm', 'architect'],
    };
  }

  /**
   * Plan execution for a given track and phase
   *
   * @param options - Planning options
   * @returns Execution plan with assigned agents and workflows
   */
  async planExecution(_options: {
    track: Track;
    phase: Phase;
    context: ExecutionContext;
  }): Promise<ExecutionPlan> {
    throw new NotImplementedError(
      'planExecution',
      'Requires workflow loading, step resolution, agent assignment',
      '4_WEEK_PLAN_OVERVIEW.md Week 2-3'
    );
  }

  /**
   * Execute a workflow with assigned agents
   *
   * @param options - Execution options
   * @returns Execution result with artifacts and logs
   */
  async executeWorkflow(_options: WorkflowExecutionOptions): Promise<ExecutionResult> {
    throw new NotImplementedError(
      'executeWorkflow',
      'Workflow execution is Phase 3 scope',
      'IMPLEMENTATION_PLAN.md Phase 3'
    );
  }

  /**
   * Load a workflow by module and path
   *
   * @param module - Module name (e.g., "bmm")
   * @param workflowPath - Workflow path (e.g., "prd")
   * @returns Loaded workflow YAML
   */
  async loadWorkflow(module: string, workflowPath: string): Promise<WorkflowYAML> {
    this.ensureInitialized();

    const fullPath = getWorkflowPath(module, workflowPath, this.rootPath);
    const result = await this.loader.loadWorkflow(fullPath);
    return result.data;
  }

  /**
   * Get workflows for a specific track
   *
   * @param track - Track name (e.g., 'method', 'enterprise', 'quick-flow')
   * @returns Array of workflows tagged with the track
   */
  async getWorkflowsForTrack(track: string): Promise<WorkflowDef[]> {
    this.ensureInitialized();
    return await this.workflowRegistry.getByTrack(track);
  }

  /**
   * Get workflows for a specific phase
   *
   * @param phase - Phase name (e.g., 'discovery', 'design', 'implementation')
   * @returns Array of workflows containing the phase
   */
  async getWorkflowsForPhase(phase: string): Promise<WorkflowDef[]> {
    this.ensureInitialized();
    return await this.workflowRegistry.getByPhase(phase);
  }

  /**
   * Search workflows by multiple criteria
   *
   * @param criteria - Search criteria (phase, track, module, namePattern)
   * @returns Array of workflows matching all criteria
   */
  async searchWorkflows(criteria: {
    phase?: string;
    track?: string;
    module?: string;
    namePattern?: RegExp;
  }): Promise<WorkflowDef[]> {
    this.ensureInitialized();
    return await this.workflowRegistry.search(criteria);
  }

  /**
   * Get agent registry
   */
  getRegistry(): AgentRegistry {
    return this.registry;
  }

  /**
   * Get workflow registry
   */
  getWorkflowRegistry(): WorkflowRegistry {
    return this.workflowRegistry;
  }

  /**
   * Get manifest loader
   */
  getLoader(): ManifestLoader {
    return this.loader;
  }

  /**
   * Check if adapter is initialized
   */
  isInitialized(): boolean {
    return this.initialized;
  }

  /**
   * Get adapter statistics
   */
  getStats(): {
    initialized: boolean;
    registryStats: ReturnType<AgentRegistry['getStats']>;
    workflowStats: ReturnType<WorkflowRegistry['getStats']>;
  } {
    return {
      initialized: this.initialized,
      registryStats: this.registry.getStats(),
      workflowStats: this.workflowRegistry.getStats(),
    };
  }

  /**
   * Extract keywords from repository context
   *
   * Extracts relevant keywords from:
   * - Programming languages
   * - Frameworks
   * - Project description
   *
   * @param repoContext - Repository context
   * @returns Array of keywords
   * @private
   */
  private extractKeywords(repoContext: RepoContext): string[] {
    const keywords: string[] = [];

    // Extract from languages
    if (repoContext.languages) {
      keywords.push(...repoContext.languages.map(l => l.toLowerCase()));
    }

    // Extract from frameworks
    if (repoContext.frameworks) {
      keywords.push(...repoContext.frameworks.map(f => f.toLowerCase()));
    }

    // Extract from project description if available
    if (repoContext.description) {
      const descWords = repoContext.description
        .toLowerCase()
        .split(/\s+/)
        .filter((w: string) => w.length > 3);
      keywords.push(...descWords);
    }

    return keywords;
  }

  /**
   * Analyze git diff for complexity indicators
   *
   * Returns complexity score 1-10 based on:
   * - Lines changed
   * - Files touched
   * - Depth of changes (indentation changes)
   * - Critical file patterns (security, auth, database)
   *
   * @param gitDiff - Git diff string
   * @returns Complexity score (1-10)
   * @private
   */
  private analyzeDiffComplexity(gitDiff: string): number {
    // Size limit protection
    if (gitDiff.length > BMADAdapter.MAX_DIFF_SIZE_BYTES) {
      this.log(
        `Git diff exceeds ${BMADAdapter.MAX_DIFF_SIZE_BYTES} bytes (${gitDiff.length}), truncating for analysis`
      );
      gitDiff = gitDiff.substring(0, BMADAdapter.MAX_DIFF_SIZE_BYTES);
    }

    let complexity = 5; // Base complexity

    // Parse diff stats
    const lines = gitDiff.split('\n');

    // Line limit protection
    const maxLines = Math.min(lines.length, BMADAdapter.MAX_DIFF_LINES);
    if (lines.length > BMADAdapter.MAX_DIFF_LINES) {
      this.log(
        `Git diff exceeds ${BMADAdapter.MAX_DIFF_LINES} lines (${lines.length}), analyzing first ${maxLines} lines`
      );
    }

    let linesChanged = 0;
    let filesChanged = 0;
    let criticalFiles = 0;

    for (let i = 0; i < maxLines; i++) {
      const line = lines[i];

      // Count additions/deletions
      if (line.startsWith('+') && !line.startsWith('+++')) {
        linesChanged++;
      } else if (line.startsWith('-') && !line.startsWith('---')) {
        linesChanged++;
      }

      // Count files
      if (line.startsWith('diff --git')) {
        filesChanged++;

        // Check for critical files
        if (
          line.includes('/auth') ||
          line.includes('/security') ||
          line.includes('/database') ||
          line.includes('/migration') ||
          line.includes('schema')
        ) {
          criticalFiles++;
        }
      }
    }

    // Adjust complexity based on metrics
    if (linesChanged > 500) complexity += 2;
    else if (linesChanged > 200) complexity += 1;

    if (filesChanged > 10) complexity += 2;
    else if (filesChanged > 5) complexity += 1;

    if (criticalFiles > 0) complexity += 2;

    // Cap at 10
    return Math.min(complexity, 10);
  }

  /**
   * Record a failure for tracking
   */
  private recordFailure(failure: FailureRecord): void {
    this.failures.push(failure);

    // Mark system as degraded if we have failures
    if (!this.isDegraded && this.failures.length > 0) {
      this.isDegraded = true;
      this.logger.warn('System entered degraded mode', {
        failureCount: this.failures.length,
      });
    }
  }

  /**
   * Ensure adapter is initialized
   */
  private ensureInitialized(): void {
    if (!this.initialized) {
      throw new BMADError(
        'Adapter not initialized. Call initialize() first.',
        'NOT_INITIALIZED'
      );
    }
  }

  /**
   * Debug logging
   */
  private log(message: string): void {
    if (this.debug) {
      this.logger.debug(message);
    }
  }
}
