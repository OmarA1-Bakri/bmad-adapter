/**
 * BMAD Workflow Registry
 *
 * Manages workflow discovery, storage, and lookup.
 * Provides type-safe access to workflows with validation and indexing.
 *
 * @module WorkflowRegistry
 */

import { WorkflowYAML, SchemaError } from './types.js';
import { MetricsCollector, METRIC_NAMES } from '../../utils/metrics.js';

/**
 * Workflow definition with metadata
 */
export interface WorkflowDef {
  module: string;
  name: string;
  path: string;
  yaml: WorkflowYAML;
}

/**
 * Workflow loader function type for lazy loading
 */
export type WorkflowLoader = (path: string) => Promise<WorkflowYAML>;

/**
 * Internal workflow entry (may have lazy-loaded yaml)
 */
interface WorkflowEntry {
  module: string;
  name: string;
  path: string;
  yaml?: WorkflowYAML;
}

/**
 * WorkflowRegistry - Manages BMAD workflow storage and lookup
 *
 * @example
 * ```typescript
 * const registry = new WorkflowRegistry();
 *
 * // Register workflow
 * registry.register({
 *   module: 'bmm',
 *   name: 'prd',
 *   path: '/path/to/prd.workflow.yaml',
 *   yaml: workflowData
 * });
 *
 * // Lookup by module and name
 * const workflow = registry.get('bmm', 'prd');
 *
 * // Get all workflows for module
 * const bmmWorkflows = registry.getByModule('bmm');
 * ```
 */
export class WorkflowRegistry {
  private readonly workflows: Map<string, WorkflowEntry> = new Map();
  private readonly phaseIndex: Map<string, Set<string>> = new Map();
  private readonly trackIndex: Map<string, Set<string>> = new Map();
  private readonly loader?: WorkflowLoader;
  private readonly metrics?: MetricsCollector;

  /**
   * Create a new WorkflowRegistry
   *
   * @param options - Registry options
   * @param options.loader - Optional lazy loader function for workflows
   * @param options.metrics - Optional metrics collector for observability
   */
  constructor(options?: { loader?: WorkflowLoader; metrics?: MetricsCollector }) {
    this.loader = options?.loader;
    this.metrics = options?.metrics;
  }

  /**
   * Register a workflow with automatic indexing
   *
   * Indexes workflows by:
   * - Phase names (from workflow.yaml.phases)
   * - Track names (from workflow.yaml.metadata.tracks)
   *
   * If yaml is provided, indexes immediately. Otherwise, indexes on first access.
   *
   * @param workflow - Workflow definition to register
   */
  register(workflow: WorkflowDef | Omit<WorkflowDef, 'yaml'>): void {
    const key = this.makeKey(workflow.module, workflow.name);

    const entry: WorkflowEntry = {
      module: workflow.module,
      name: workflow.name,
      path: workflow.path,
      yaml: 'yaml' in workflow ? workflow.yaml : undefined,
    };

    // Store the workflow entry (may not have yaml yet)
    this.workflows.set(key, entry);

    // Only build indexes if yaml is available
    if (entry.yaml) {
      this.buildIndexes(key, entry.yaml);
    }
  }

  /**
   * Build phase and track indexes for a workflow
   *
   * @param key - Workflow registry key
   * @param yaml - Workflow YAML data
   * @private
   */
  private buildIndexes(key: string, yaml: WorkflowYAML): void {
    // Validate and collect phase indexes FIRST (fail fast)
    const phaseKeys = new Set<string>();
    if (yaml.phases) {
      for (const phase of yaml.phases) {
        if (!phase.name || typeof phase.name !== 'string') {
          throw new SchemaError(
            `Invalid phase name in workflow ${key}`,
            'phases'
          );
        }
        phaseKeys.add(phase.name);
      }
    }

    // Validate and collect track indexes
    const trackKeys = new Set<string>();
    if (yaml.metadata?.tracks) {
      if (!Array.isArray(yaml.metadata.tracks)) {
        throw new SchemaError(
          `Tracks must be an array in workflow ${key}`,
          'metadata.tracks'
        );
      }
      for (const track of yaml.metadata.tracks) {
        if (typeof track !== 'string') {
          throw new SchemaError(
            `Track must be a string in workflow ${key}`,
            'metadata.tracks'
          );
        }
        trackKeys.add(track);
      }
    }

    // Update phase indexes
    for (const phaseName of phaseKeys) {
      if (!this.phaseIndex.has(phaseName)) {
        this.phaseIndex.set(phaseName, new Set());
      }
      this.phaseIndex.get(phaseName)!.add(key);
    }

    // Update track indexes
    for (const trackName of trackKeys) {
      if (!this.trackIndex.has(trackName)) {
        this.trackIndex.set(trackName, new Set());
      }
      this.trackIndex.get(trackName)!.add(key);
    }
  }

  /**
   * Get workflow by module and name
   *
   * Lazy-loads YAML on first access if loader was provided.
   *
   * @param module - Module name
   * @param name - Workflow name
   * @returns Workflow definition or undefined
   */
  async get(module: string, name: string): Promise<WorkflowDef | undefined> {
    const endTimer = this.metrics?.startTimer(METRIC_NAMES.WORKFLOW_LOOKUP_DURATION, {
      module,
    });

    try {
      const key = this.makeKey(module, name);
      this.metrics?.incrementCounter(METRIC_NAMES.WORKFLOW_LOOKUPS, { module });

      const entry = this.workflows.get(key);

      if (!entry) {
        return undefined;
      }

      // If yaml is already loaded, return immediately
      if (entry.yaml) {
        return entry as WorkflowDef;
      }

      // Lazy-load yaml if loader is available
      if (this.loader) {
        const lazyLoadTimer = this.metrics?.startTimer(METRIC_NAMES.WORKFLOW_LAZY_LOAD_DURATION, {
          module,
        });

        try {
          entry.yaml = await this.loader(entry.path);
          // Build indexes now that we have the yaml
          this.buildIndexes(key, entry.yaml);
          this.updateIndexSizeMetrics();
          return entry as WorkflowDef;
        } finally {
          lazyLoadTimer?.();
        }
      }

      // No yaml and no loader - this shouldn't happen but handle gracefully
      throw new SchemaError(
        `Workflow ${key} has no YAML data and no loader was provided`,
        'yaml'
      );
    } finally {
      endTimer?.();
    }
  }

  /**
   * Get all workflows for a module
   *
   * Lazy-loads YAML for any workflows that aren't loaded yet.
   *
   * @param module - Module name
   * @returns Array of workflow definitions
   */
  async getByModule(module: string): Promise<WorkflowDef[]> {
    const entries = Array.from(this.workflows.values()).filter(w => w.module === module);
    return await this.ensureYamlLoaded(entries);
  }

  /**
   * Get all registered workflows
   *
   * Lazy-loads YAML for any workflows that aren't loaded yet.
   *
   * @returns Array of all workflow definitions
   */
  async getAll(): Promise<WorkflowDef[]> {
    const entries = Array.from(this.workflows.values());
    return await this.ensureYamlLoaded(entries);
  }

  /**
   * Build indexes for all registered workflows
   *
   * Loads YAML for any workflows that don't have it yet and builds phase/track indexes.
   *
   * @private
   */
  private async buildAllIndexes(): Promise<void> {
    const allEntries = Array.from(this.workflows.values());
    await this.ensureYamlLoaded(allEntries);
  }

  /**
   * Ensure YAML is loaded for all workflow entries
   *
   * @param entries - Workflow entries to load
   * @returns Workflow definitions with YAML loaded
   * @private
   */
  private async ensureYamlLoaded(entries: WorkflowEntry[]): Promise<WorkflowDef[]> {
    const loaded: WorkflowDef[] = [];

    for (const entry of entries) {
      if (entry.yaml) {
        // Already loaded
        loaded.push(entry as WorkflowDef);
      } else if (this.loader) {
        // Lazy-load
        entry.yaml = await this.loader(entry.path);
        const key = this.makeKey(entry.module, entry.name);
        this.buildIndexes(key, entry.yaml);
        loaded.push(entry as WorkflowDef);
      } else {
        throw new SchemaError(
          `Workflow ${entry.module}/${entry.name} has no YAML data and no loader was provided`,
          'yaml'
        );
      }
    }

    return loaded;
  }

  /**
   * Check if workflow is registered
   *
   * @param module - Module name
   * @param name - Workflow name
   * @returns True if workflow exists in registry
   */
  has(module: string, name: string): boolean {
    const key = this.makeKey(module, name);
    return this.workflows.has(key);
  }

  /**
   * Get registry statistics
   *
   * @returns Statistics about registered workflows
   */
  getStats(): {
    totalWorkflows: number;
    moduleCount: number;
    workflowsByModule: Record<string, number>;
  } {
    const workflowsByModule: Record<string, number> = {};

    for (const workflow of this.workflows.values()) {
      if (!workflowsByModule[workflow.module]) {
        workflowsByModule[workflow.module] = 0;
      }
      workflowsByModule[workflow.module]++;
    }

    return {
      totalWorkflows: this.workflows.size,
      moduleCount: Object.keys(workflowsByModule).length,
      workflowsByModule,
    };
  }

  /**
   * Get workflows by phase
   *
   * Returns all workflows that contain the specified phase.
   * Lazy-loads YAML for workflows that aren't loaded yet.
   *
   * @param phase - Phase name to search for
   * @returns Array of workflows containing the phase
   */
  async getByPhase(phase: string): Promise<WorkflowDef[]> {
    // If index is empty but we have workflows, we need to build indexes first
    if (this.phaseIndex.size === 0 && this.workflows.size > 0) {
      await this.buildAllIndexes();
    }

    const keys = this.phaseIndex.get(phase);
    if (!keys) return [];

    const entries = Array.from(keys)
      .map(key => this.workflows.get(key)!)
      .filter(Boolean);

    return await this.ensureYamlLoaded(entries);
  }

  /**
   * Get workflows by track
   *
   * Returns all workflows tagged with the specified track.
   * Lazy-loads YAML for workflows that aren't loaded yet.
   *
   * @param track - Track name to search for (e.g., 'method', 'enterprise', 'quick-flow')
   * @returns Array of workflows tagged with the track
   */
  async getByTrack(track: string): Promise<WorkflowDef[]> {
    // If index is empty but we have workflows, we need to build indexes first
    if (this.trackIndex.size === 0 && this.workflows.size > 0) {
      await this.buildAllIndexes();
    }

    const keys = this.trackIndex.get(track);
    if (!keys) return [];

    const entries = Array.from(keys)
      .map(key => this.workflows.get(key)!)
      .filter(Boolean);

    return await this.ensureYamlLoaded(entries);
  }

  /**
   * Search workflows by multiple criteria
   *
   * Supports filtering by:
   * - Phase name
   * - Track name
   * - Module name
   * - Name pattern (regex)
   *
   * All criteria are AND-ed together.
   * Lazy-loads YAML for workflows that aren't loaded yet.
   *
   * @param criteria - Search criteria
   * @returns Array of workflows matching all criteria
   */
  async search(criteria: {
    phase?: string;
    track?: string;
    module?: string;
    namePattern?: RegExp;
  }): Promise<WorkflowDef[]> {
    const endTimer = this.metrics?.startTimer(METRIC_NAMES.WORKFLOW_SEARCH_DURATION);
    // If indexes are empty but we have workflows, build indexes first
    if ((this.phaseIndex.size === 0 || this.trackIndex.size === 0) && this.workflows.size > 0) {
      await this.buildAllIndexes();
    }

    // Start with smallest indexed result set for performance
    let candidates: WorkflowDef[] | null = null;
    let usedPhase = false;
    let usedTrack = false;

    // Get phase workflows if specified
    if (criteria.phase) {
      candidates = await this.getByPhase(criteria.phase);
      usedPhase = true;
    }

    // Get track workflows if specified
    if (criteria.track) {
      const trackWorkflows = await this.getByTrack(criteria.track);

      // Use track index if smaller than phase index, or if phase not used
      if (!candidates || trackWorkflows.length < candidates.length) {
        // If we're switching from phase to track, we'll need to filter by phase
        if (usedPhase) {
          usedPhase = false; // Will need to filter by phase later
        }
        candidates = trackWorkflows;
        usedTrack = true;
      }
    }

    // If no indexes used, fall back to all workflows
    if (!candidates) {
      candidates = await this.getAll();
    }

    // Now filter the candidate set
    let results = candidates;

    // Filter by phase if not already used as starting point
    if (criteria.phase && !usedPhase) {
      const phaseWorkflows = await this.getByPhase(criteria.phase);
      const phaseKeys = new Set(
        phaseWorkflows.map(w => this.makeKey(w.module, w.name))
      );
      results = results.filter(w => phaseKeys.has(this.makeKey(w.module, w.name)));
    }

    // Filter by track if not already used as starting point
    if (criteria.track && !usedTrack) {
      const trackWorkflows = await this.getByTrack(criteria.track);
      const trackKeys = new Set(
        trackWorkflows.map(w => this.makeKey(w.module, w.name))
      );
      results = results.filter(w => trackKeys.has(this.makeKey(w.module, w.name)));
    }

    // Filter by module if specified
    if (criteria.module) {
      results = results.filter(w => w.module === criteria.module);
    }

    // Filter by name pattern if specified
    if (criteria.namePattern) {
      results = results.filter(w => criteria.namePattern!.test(w.name));
    }

    // Record metrics
    this.metrics?.incrementCounter(METRIC_NAMES.WORKFLOW_SEARCH_RESULTS, {
      result_count: String(results.length),
    });

    endTimer?.();
    return results;
  }

  /**
   * Clear all workflows from registry
   */
  clear(): void {
    this.workflows.clear();
    this.phaseIndex.clear();
    this.trackIndex.clear();
  }

  /**
   * Create registry key from module and name
   */
  private makeKey(module: string, name: string): string {
    return `${module}/${name}`;
  }

  /**
   * Update index size metrics
   */
  private updateIndexSizeMetrics(): void {
    this.metrics?.setGauge(METRIC_NAMES.WORKFLOW_INDEX_SIZE, this.workflows.size);
    this.metrics?.setGauge(METRIC_NAMES.WORKFLOW_PHASE_INDEX_SIZE, this.phaseIndex.size);
    this.metrics?.setGauge(METRIC_NAMES.WORKFLOW_TRACK_INDEX_SIZE, this.trackIndex.size);
  }
}
