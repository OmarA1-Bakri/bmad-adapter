/**
 * BMAD Agent Registry
 *
 * Manages agent discovery, loading, customization, and lookup.
 * Provides type-safe access to agents with validation and caching.
 *
 * @module AgentRegistry
 */

import { LRUCache } from 'lru-cache';
import { ManifestLoader, ManifestLoadResult } from './manifest-loader.js';
import {
  AgentYAML,
  CustomizeYAML,
  Agent,
  AgentDef,
  AgentNotFoundError,
  SchemaError,
  getAgentSourcePath,
  getCustomizePath,
} from './types.js';
import { Logger, createLogger } from '../../utils/logger.js';
import { MetricsCollector, METRIC_NAMES } from '../../utils/metrics.js';

/**
 * Agent registry options
 */
export interface AgentRegistryOptions {
  /** Root path for BMAD installation */
  rootPath: string;

  /** Manifest loader instance (optional, will create if not provided) */
  manifestLoader?: ManifestLoader;

  /** Enable agent caching (default: true) */
  enableCache?: boolean;

  /** Auto-load customizations (default: true) */
  autoLoadCustomize?: boolean;

  /** Maximum size of LRU cache (default: 50) */
  lruCacheMaxSize?: number;

  /** TTL for LRU cache entries in milliseconds (default: no expiration) */
  lruCacheTTL?: number;

  /** Logger instance (optional, will create if not provided) */
  logger?: Logger;

  /** Metrics collector instance (optional, no metrics if not provided) */
  metrics?: MetricsCollector;
}

/**
 * Agent lookup result
 */
export interface AgentLookupResult {
  /** Agent definition */
  agent: AgentDef;

  /** Match confidence (1.0 = exact, 0.8 = fuzzy) */
  confidence: number;

  /** Match reason */
  reason: string;
}

/**
 * AgentRegistry - Manages BMAD agent discovery and lookup
 *
 * @example
 * ```typescript
 * const registry = new AgentRegistry({ rootPath: '/path/to/bmad' });
 *
 * // Register agent
 * await registry.registerAgent('bmm', 'pm');
 *
 * // Lookup by role
 * const agent = await registry.findByRole('Product Manager');
 *
 * // List all agents
 * const agents = registry.listAgents();
 * ```
 */
export class AgentRegistry {
  private readonly rootPath: string;
  private readonly loader: ManifestLoader;
  private readonly enableCache: boolean;
  private readonly autoLoadCustomize: boolean;
  private readonly logger: Logger;
  private readonly metrics?: MetricsCollector;

  /** Agent cache: agentId -> AgentDef */
  private readonly agentCache: Map<string, AgentDef>;

  /** LRU cache for fast lookups: ${module}/${agentName} -> AgentDef */
  private readonly lruCache: LRUCache<string, AgentDef>;

  /** Role index: role -> agentId */
  private readonly roleIndex: Map<string, string>;

  /** Module index: module -> agentId[] */
  private readonly moduleIndex: Map<string, string[]>;

  constructor(options: AgentRegistryOptions) {
    if (!options.rootPath || typeof options.rootPath !== 'string') {
      throw new SchemaError('rootPath must be a non-empty string', 'rootPath');
    }

    this.rootPath = options.rootPath;
    this.loader = options.manifestLoader || new ManifestLoader({ rootPath: options.rootPath });
    this.enableCache = options.enableCache !== undefined ? options.enableCache : true;
    this.autoLoadCustomize =
      options.autoLoadCustomize !== undefined ? options.autoLoadCustomize : true;
    this.logger = options.logger || createLogger({ name: 'AgentRegistry' });
    this.metrics = options.metrics;

    this.agentCache = new Map();
    this.roleIndex = new Map();
    this.moduleIndex = new Map();

    // Initialize LRU cache with proper configuration
    const lruOptions: LRUCache.Options<string, AgentDef, unknown> = {
      max: options.lruCacheMaxSize || 50,
      updateAgeOnGet: true, // Move to end on access (true LRU semantics)
      updateAgeOnHas: false, // Don't update age on has() checks
    };

    // Add TTL if specified
    if (options.lruCacheTTL !== undefined) {
      lruOptions.ttl = options.lruCacheTTL;
    }

    this.lruCache = new LRUCache(lruOptions);
  }

  /**
   * Register an agent by loading and validating its YAML file
   *
   * @param module - Module name (e.g., "bmm", "bmb")
   * @param agentName - Agent name (e.g., "pm", "architect")
   * @returns Registered AgentDef
   * @throws {FileNotFoundError} If agent file not found
   * @throws {SchemaError} If agent validation fails
   *
   * @example
   * ```typescript
   * const agent = await registry.registerAgent('bmm', 'pm');
   * console.log(agent.metadata.name); // "Product Manager"
   * ```
   */
  async registerAgent(module: string, agentName: string): Promise<AgentDef> {
    const endTimer = this.metrics?.startTimer(METRIC_NAMES.AGENT_REGISTRATION_DURATION, {
      module,
    });

    try {
      const sourcePath = getAgentSourcePath(module, agentName, this.rootPath);
      const agentResult = await this.loader.loadAgent(sourcePath);

      let agentDef = this.createAgentDef(agentResult, sourcePath);

      // Apply customization if enabled
      if (this.autoLoadCustomize) {
        agentDef = await this.applyCustomization(agentDef, module, agentName);
      }

      // Invalidate LRU cache entry for this agent (if re-registering)
      const cacheKey = this.buildCacheKey(module, agentName);
      if (this.lruCache.has(cacheKey)) {
        this.lruCache.delete(cacheKey);
      }

      // Cache and index
      if (this.enableCache) {
        this.cacheAgent(agentDef);
        this.indexAgent(agentDef);
      }

      // Update cache size metrics
      this.updateCacheSizeMetrics();

      return agentDef;
    } finally {
      endTimer?.();
    }
  }

  /**
   * Find agent by exact role match
   *
   * @param role - Role to search for (e.g., "Product Manager")
   * @returns AgentDef if found
   * @throws {AgentNotFoundError} If no agent with this role exists
   */
  findByRole(role: string): AgentDef {
    const endTimer = this.metrics?.startTimer(METRIC_NAMES.AGENT_LOOKUP_DURATION, {
      lookup_type: 'role',
    });

    try {
      const agentId = this.roleIndex.get(role);
      if (!agentId) {
        this.metrics?.incrementCounter(METRIC_NAMES.AGENT_CACHE_MISSES, { lookup_type: 'role' });
        throw new AgentNotFoundError(role);
      }

      const agent = this.agentCache.get(agentId);
      if (!agent) {
        this.metrics?.incrementCounter(METRIC_NAMES.AGENT_CACHE_MISSES, { lookup_type: 'role' });
        throw new AgentNotFoundError(role);
      }

      this.metrics?.incrementCounter(METRIC_NAMES.AGENT_CACHE_HITS, { lookup_type: 'role' });
      return agent;
    } finally {
      endTimer?.();
    }
  }

  /**
   * Find agent by ID
   *
   * @param id - Agent ID (e.g., "bmad/bmm/agents/pm.md")
   * @returns AgentDef if found
   * @throws {AgentNotFoundError} If no agent with this ID exists
   */
  findById(id: string): AgentDef {
    const agent = this.agentCache.get(id);
    if (!agent) {
      throw new AgentNotFoundError(id);
    }
    return agent;
  }

  /**
   * Fuzzy search for agents by role or title
   *
   * @param query - Search query
   * @param limit - Maximum results (default: 5)
   * @returns Array of lookup results sorted by confidence
   */
  search(query: string, limit: number = 5): AgentLookupResult[] {
    const endTimer = this.metrics?.startTimer(METRIC_NAMES.AGENT_SEARCH_DURATION);

    try {
      const results: AgentLookupResult[] = [];
      const queryLower = query.toLowerCase();

      for (const agent of this.agentCache.values()) {
        const role = agent.persona.role.toLowerCase();
        const title = agent.metadata.title.toLowerCase();
        const name = agent.metadata.name.toLowerCase();

        let confidence = 0;
        let reason = '';

        // Exact match
        if (role === queryLower || title === queryLower) {
          confidence = 1.0;
          reason = 'Exact match';
        }
        // Contains match
        else if (role.includes(queryLower)) {
          confidence = 0.9;
          reason = 'Role contains query';
        } else if (title.includes(queryLower)) {
          confidence = 0.85;
          reason = 'Title contains query';
        } else if (name.includes(queryLower)) {
          confidence = 0.8;
          reason = 'Name contains query';
        }

        if (confidence > 0) {
          results.push({ agent, confidence, reason });
        }
      }

      // Sort by confidence descending
      results.sort((a, b) => b.confidence - a.confidence);

      const finalResults = results.slice(0, limit);

      // Record metrics
      this.metrics?.incrementCounter(METRIC_NAMES.AGENT_SEARCH_RESULTS, {
        result_count: String(finalResults.length),
      });

      return finalResults;
    } finally {
      endTimer?.();
    }
  }

  /**
   * Get all agents in a module
   *
   * @param module - Module name (e.g., "bmm")
   * @returns Array of AgentDef
   */
  getAgentsByModule(module: string): AgentDef[] {
    const agentIds = this.moduleIndex.get(module) || [];
    return agentIds.map((id) => this.agentCache.get(id)).filter((a): a is AgentDef => a !== undefined);
  }

  /**
   * List all registered agents
   *
   * @returns Array of all AgentDef
   */
  listAgents(): AgentDef[] {
    return Array.from(this.agentCache.values());
  }

  /**
   * Check if agent is registered
   *
   * @param id - Agent ID
   * @returns True if agent exists in registry
   */
  hasAgent(id: string): boolean {
    return this.agentCache.has(id);
  }

  /**
   * Clear all cached agents
   */
  clearCache(): void {
    this.agentCache.clear();
    this.roleIndex.clear();
    this.moduleIndex.clear();
    this.lruCache.clear();
  }

  /**
   * Get registry statistics
   */
  getStats(): {
    totalAgents: number;
    totalRoles: number;
    totalModules: number;
    customizedAgents: number;
  } {
    const customizedAgents = Array.from(this.agentCache.values()).filter((a) => a.customized).length;

    return {
      totalAgents: this.agentCache.size,
      totalRoles: this.roleIndex.size,
      totalModules: this.moduleIndex.size,
      customizedAgents,
    };
  }

  /**
   * Create AgentDef from loaded YAML
   */
  private createAgentDef(
    result: ManifestLoadResult<AgentYAML>,
    sourcePath: string
  ): AgentDef {
    // Calculate compiled path: agent.yaml -> agent.md
    const compiledPath = sourcePath.replace(/agent\.yaml$/, 'agent.md');

    return {
      ...result.data.agent,  // Spread all Agent fields (metadata, persona, menu, etc.)
      sourcePath,
      compiledPath,
      customized: false,
      loadedAt: result.loadedAt,
    };
  }

  /**
   * Apply customization if customize file exists
   */
  private async applyCustomization(
    agentDef: AgentDef,
    module: string,
    agentName: string
  ): Promise<AgentDef> {
    const customizePath = getCustomizePath(module, agentName, this.rootPath);

    // Check if customize file exists
    const exists = await this.loader.fileExists(customizePath);
    if (!exists) {
      return agentDef;
    }

    try {
      const customizeResult = await this.loader.loadCustomize(customizePath);

      // Extract Agent fields from agentDef (which extends Agent)
      const baseAgent: Agent = {
        metadata: agentDef.metadata,
        persona: agentDef.persona,
        menu: agentDef.menu,
        critical_actions: agentDef.critical_actions,
        prompts: agentDef.prompts,
      };

      const merged = this.mergeCustomization(baseAgent, customizeResult.data);

      // Record successful customization
      this.metrics?.incrementCounter(METRIC_NAMES.AGENT_CUSTOMIZATION_SUCCESS, {
        module,
        agent: agentName,
      });

      return {
        ...merged,  // Spread merged Agent fields
        sourcePath: agentDef.sourcePath,
        compiledPath: agentDef.compiledPath,
        customizePath,
        customized: true,
        loadedAt: agentDef.loadedAt,
      };
    } catch (error) {
      // If customization fails, return base agent (non-fatal)
      this.metrics?.incrementCounter(METRIC_NAMES.AGENT_CUSTOMIZATION_FAILURE, {
        module,
        agent: agentName,
        error: error instanceof Error ? error.name : 'UnknownError',
      });

      this.logger.warn('Failed to apply customization', {
        agentName,
        module,
        customizePath,
        error: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      });
      return agentDef;
    }
  }

  /**
   * Merge customization with base agent
   * Following BMAD merge behavior:
   * - agent.metadata.name: Replace
   * - persona: Deep merge (field-by-field with fallback to base)
   * - critical_actions: Append (no duplicates - string values)
   * - memories: Append
   * - menu: Replace on duplicate trigger, append new
   * - prompts: Append (no duplicates by id)
   */
  private mergeCustomization(base: Agent, customize: CustomizeYAML): Agent {
    const merged: Agent = { ...base };

    // Replace name if provided (empty string = use base)
    if (customize.agent?.metadata?.name && customize.agent.metadata.name !== '') {
      merged.metadata = {
        ...merged.metadata,
        name: customize.agent.metadata.name,
      };
    }

    // Deep merge persona (field-by-field, not all-or-nothing)
    if (customize.persona) {
      merged.persona = {
        role: customize.persona.role ?? base.persona.role,
        identity: customize.persona.identity ?? base.persona.identity,
        communication_style: customize.persona.communication_style ?? base.persona.communication_style,
        principles: customize.persona.principles ?? base.persona.principles,
      };
    }

    // Append critical_actions (avoid duplicates - they're just strings)
    if (customize.critical_actions && customize.critical_actions.length > 0) {
      const baseActions = new Set(merged.critical_actions || []);
      const newActions = customize.critical_actions.filter((action) => !baseActions.has(action));
      merged.critical_actions = [...(merged.critical_actions || []), ...newActions];
    }

    // Merge menu: replace on duplicate trigger, append new
    if (customize.menu && customize.menu.length > 0) {
      const baseTriggers = new Map((merged.menu || []).map((item) => [item.trigger, item]));

      // Override/add custom menu items
      for (const customItem of customize.menu) {
        baseTriggers.set(customItem.trigger, customItem);
      }

      merged.menu = Array.from(baseTriggers.values());
    }

    // Append prompts (avoid duplicates by id)
    if (customize.prompts && customize.prompts.length > 0) {
      const baseIds = new Set((merged.prompts || []).map((p) => p.id));
      const newPrompts = customize.prompts.filter((p) => !baseIds.has(p.id));
      merged.prompts = [...(merged.prompts || []), ...newPrompts];
    }

    return merged;
  }

  /**
   * Cache agent for fast lookup
   */
  private cacheAgent(agentDef: AgentDef): void {
    this.agentCache.set(agentDef.metadata.id, agentDef);
  }

  /**
   * Index agent for search
   */
  private indexAgent(agentDef: AgentDef): void {
    // Index by role
    this.roleIndex.set(agentDef.persona.role, agentDef.metadata.id);

    // Index by module
    const module = agentDef.metadata.module;
    if (!this.moduleIndex.has(module)) {
      this.moduleIndex.set(module, []);
    }
    this.moduleIndex.get(module)!.push(agentDef.metadata.id);
  }


  /**
   * Build cache key from module and agent name
   */
  private buildCacheKey(module: string, agentName: string): string {
    return `${module}/${agentName}`;
  }

  /**
   * Build agent ID from module and agent name
   */
  private buildAgentId(module: string, agentName: string): string {
    // Agent IDs follow pattern: bmad/{module}/agents/{agentName}.md
    return `bmad/${module}/agents/${agentName}.md`;
  }

  /**
   * Get agent by module and name with LRU caching
   *
   * @param module - Module name (e.g., "bmm")
   * @param agentName - Agent name (e.g., "pm")
   * @returns AgentDef if found, undefined otherwise
   */
  getAgent(module: string, agentName: string): AgentDef | undefined {
    const endTimer = this.metrics?.startTimer(METRIC_NAMES.AGENT_LOOKUP_DURATION, {
      lookup_type: 'module_agent',
    });

    try {
      const key = this.buildCacheKey(module, agentName);

      // Track cache lookup
      this.metrics?.incrementCounter(METRIC_NAMES.AGENT_CACHE_LOOKUPS, { module });

      // Check LRU cache first
      // The get() method automatically updates the age (moves to end) due to updateAgeOnGet: true
      const cached = this.lruCache.get(key);
      if (cached !== undefined) {
        this.metrics?.incrementCounter(METRIC_NAMES.AGENT_CACHE_HITS, {
          lookup_type: 'lru',
          module,
        });
        return cached;
      }

      // Lookup from agent cache
      const agentId = this.buildAgentId(module, agentName);
      const agent = this.agentCache.get(agentId);

      if (agent) {
        // Add to LRU cache (automatic eviction if needed)
        this.lruCache.set(key, agent);
        this.metrics?.incrementCounter(METRIC_NAMES.AGENT_CACHE_HITS, {
          lookup_type: 'main',
          module,
        });
      } else {
        this.metrics?.incrementCounter(METRIC_NAMES.AGENT_CACHE_MISSES, { module });
      }

      return agent;
    } finally {
      endTimer?.();
    }
  }

  /**
   * Update cache size metrics
   */
  private updateCacheSizeMetrics(): void {
    this.metrics?.setGauge(METRIC_NAMES.AGENT_CACHE_SIZE, this.agentCache.size);
    this.metrics?.setGauge(METRIC_NAMES.AGENT_LRU_CACHE_SIZE, this.lruCache.size);
  }
}
