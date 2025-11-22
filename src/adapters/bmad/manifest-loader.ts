/**
 * BMAD Manifest Loader
 *
 * Loads and parses BMAD agent and workflow manifests with comprehensive validation.
 * Uses enhanced type guards from types.ts for runtime safety.
 *
 * @module ManifestLoader
 */

import * as fs from 'fs/promises';
import * as yaml from 'js-yaml';
import path from 'path';
import {
  AgentYAML,
  WorkflowYAML,
  CustomizeYAML,
  isAgentYAML,
  isWorkflowYAML,
  isCustomizeYAML,
  parseMenuItem,
  ParseError,
  SchemaError,
  FileNotFoundError,
} from './types.js';

/**
 * Manifest loader options
 */
export interface ManifestLoaderOptions {
  /** Root directory for BMAD installation */
  rootPath: string;

  /** Enable strict validation (default: true) */
  strict?: boolean;

  /** Custom YAML schema options */
  yamlOptions?: yaml.LoadOptions;

  /**
   * Maximum YAML file size in bytes (default: 5MB)
   * Protects against YAML bomb attacks with extremely large files
   */
  maxFileSize?: number;

  /**
   * Maximum nesting depth for YAML structures (default: 20)
   * Protects against deeply nested structures that cause stack overflow
   */
  maxDepth?: number;

  /**
   * Maximum array length (default: 1000)
   * Protects against arrays with millions of elements that exhaust memory
   */
  maxArrayLength?: number;
}

/**
 * Manifest load result
 */
export interface ManifestLoadResult<T> {
  /** Loaded and validated data */
  data: T;

  /** Source file path */
  filePath: string;

  /** Raw YAML content */
  rawContent: string;

  /** Parse timestamp */
  loadedAt: Date;
}

/**
 * ManifestLoader - Loads and validates BMAD YAML manifests
 *
 * @example
 * ```typescript
 * const loader = new ManifestLoader({ rootPath: '/path/to/bmad' });
 *
 * // Load agent
 * const agent = await loader.loadAgent('bmad/bmm/agents/pm.md');
 *
 * // Load workflow
 * const workflow = await loader.loadWorkflow('bmad/bmm/workflows/prd/workflow.yaml');
 * ```
 */
export class ManifestLoader {
  private readonly rootPath: string;
  private readonly strict: boolean;
  private readonly yamlOptions: yaml.LoadOptions;
  private readonly maxFileSize: number;
  private readonly _maxDepth: number;
  private readonly _maxArrayLength: number;

  // Default security limits
  private static readonly DEFAULT_MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB
  private static readonly DEFAULT_MAX_DEPTH = 20;
  private static readonly DEFAULT_MAX_ARRAY_LENGTH = 1000;

  constructor(options: ManifestLoaderOptions) {
    if (!options.rootPath || typeof options.rootPath !== 'string') {
      throw new SchemaError('rootPath must be a non-empty string', 'rootPath');
    }

    this.rootPath = options.rootPath;
    this.strict = options.strict !== undefined ? options.strict : true;
    this.yamlOptions = options.yamlOptions || {};

    // Initialize security limits with defaults
    this.maxFileSize = options.maxFileSize ?? ManifestLoader.DEFAULT_MAX_FILE_SIZE;
    this._maxDepth = options.maxDepth ?? ManifestLoader.DEFAULT_MAX_DEPTH;
    this._maxArrayLength = options.maxArrayLength ?? ManifestLoader.DEFAULT_MAX_ARRAY_LENGTH;
  }

  /**
   * Load and validate an Agent YAML file
   *
   * @param filePath - Path to agent YAML file (absolute or relative to rootPath)
   * @returns Validated AgentYAML with metadata
   * @throws {FileNotFoundError} If file doesn't exist
   * @throws {ParseError} If YAML parsing fails
   * @throws {SchemaError} If validation fails
   *
   * @example
   * ```typescript
   * const agent = await loader.loadAgent('src/modules/bmm/agents/pm.agent.yaml');
   * console.log(agent.data.agent.metadata.name); // "John"
   * ```
   */
  async loadAgent(filePath: string): Promise<ManifestLoadResult<AgentYAML>> {
    const fullPath = this.resolvePath(filePath);
    const rawContent = await this.readFile(fullPath);
    const parsed = this.parseYAML(rawContent, fullPath);

    if (!isAgentYAML(parsed)) {
      throw new SchemaError(
        `Invalid AgentYAML structure in ${fullPath}. Must have agent.metadata (id, name, title, icon, module) and agent.persona (role, identity, communication_style, principles)`,
        'agent'
      );
    }

    // Parse menu items if present (infer 'kind' from handler fields)
    if (parsed.agent.menu && Array.isArray(parsed.agent.menu)) {
      try {
        parsed.agent.menu = parsed.agent.menu.map((item) => parseMenuItem(item));
      } catch (error) {
        if (error instanceof SchemaError) {
          throw new SchemaError(
            `Invalid menu item in ${fullPath}: ${error.message}`,
            'agent.menu'
          );
        }
        throw error;
      }
    }

    return {
      data: parsed,
      filePath: fullPath,
      rawContent,
      loadedAt: new Date(),
    };
  }

  /**
   * Load and validate a Workflow YAML file
   *
   * @param filePath - Path to workflow YAML file
   * @returns Validated WorkflowYAML with metadata
   * @throws {FileNotFoundError} If file doesn't exist
   * @throws {ParseError} If YAML parsing fails
   * @throws {SchemaError} If validation fails
   *
   * @example
   * ```typescript
   * const workflow = await loader.loadWorkflow('bmad/bmm/workflows/prd/workflow.yaml');
   * console.log(workflow.data.name); // "create-prd"
   * ```
   */
  async loadWorkflow(filePath: string): Promise<ManifestLoadResult<WorkflowYAML>> {
    const fullPath = this.resolvePath(filePath);
    const rawContent = await this.readFile(fullPath);
    const parsed = this.parseYAML(rawContent, fullPath);

    if (!isWorkflowYAML(parsed)) {
      throw new SchemaError(
        `Invalid WorkflowYAML structure in ${fullPath}. Must have name, description, installed_path, and config_source`,
        'workflow'
      );
    }

    return {
      data: parsed,
      filePath: fullPath,
      rawContent,
      loadedAt: new Date(),
    };
  }

  /**
   * Load and validate a Customization YAML file
   *
   * @param filePath - Path to customize YAML file
   * @returns Validated CustomizeYAML with metadata
   * @throws {FileNotFoundError} If file doesn't exist
   * @throws {ParseError} If YAML parsing fails
   * @throws {SchemaError} If validation fails (strict mode only)
   *
   * @example
   * ```typescript
   * const customize = await loader.loadCustomize('bmad/_cfg/agents/bmm-pm.customize.yaml');
   * console.log(customize.data.persona?.role); // Optional customizations
   * ```
   */
  async loadCustomize(filePath: string): Promise<ManifestLoadResult<CustomizeYAML>> {
    const fullPath = this.resolvePath(filePath);
    const rawContent = await this.readFile(fullPath);
    const parsed = this.parseYAML(rawContent, fullPath);

    if (this.strict && !isCustomizeYAML(parsed)) {
      throw new SchemaError(
        `Invalid CustomizeYAML structure in ${fullPath}. Must have at least one of: agent, persona, menu, prompts, memories, critical_actions`,
        'customize'
      );
    }

    const customizeData = parsed as CustomizeYAML;

    // Parse menu items if present (infer 'kind' from handler fields)
    if (customizeData.menu && Array.isArray(customizeData.menu)) {
      try {
        customizeData.menu = customizeData.menu.map((item) => parseMenuItem(item));
      } catch (error) {
        if (error instanceof SchemaError) {
          throw new SchemaError(
            `Invalid menu item in ${fullPath}: ${error.message}`,
            'customize.menu'
          );
        }
        throw error;
      }
    }

    // In non-strict mode, return any parsed YAML
    return {
      data: customizeData,
      filePath: fullPath,
      rawContent,
      loadedAt: new Date(),
    };
  }

  /**
   * Check if a file exists
   *
   * @param filePath - Path to check (absolute or relative to rootPath)
   * @returns True if file exists and is readable
   */
  async fileExists(filePath: string): Promise<boolean> {
    try {
      const fullPath = this.resolvePath(filePath);
      await fs.access(fullPath, fs.constants.R_OK);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Load raw YAML without validation
   *
   * @param filePath - Path to YAML file
   * @returns Parsed YAML as unknown (caller must validate)
   * @throws {FileNotFoundError} If file doesn't exist
   * @throws {ParseError} If YAML parsing fails
   */
  async loadRaw(filePath: string): Promise<unknown> {
    const fullPath = this.resolvePath(filePath);
    const rawContent = await this.readFile(fullPath);
    return this.parseYAML(rawContent, fullPath);
  }

  /**
   * Resolve file path (absolute or relative to rootPath)
   */
  private resolvePath(filePath: string): string {
    if (!filePath || typeof filePath !== 'string') {
      throw new SchemaError('filePath must be a non-empty string', 'filePath');
    }

    // If already absolute, return as-is
    if (path.isAbsolute(filePath)) {
      return filePath;
    }

    // Otherwise, resolve relative to rootPath
    return path.join(this.rootPath, filePath);
  }

  /**
   * Read file contents with security checks
   *
   * @throws {FileNotFoundError} If file doesn't exist or isn't readable
   * @throws {SchemaError} If file size exceeds maxFileSize limit
   */
  private async readFile(filePath: string): Promise<string> {
    try {
      // Check file size before reading to prevent DoS attacks
      const stats = await fs.stat(filePath);
      if (stats.size > this.maxFileSize) {
        throw new SchemaError(
          `YAML file exceeds maximum size limit: ${stats.size} bytes > ${this.maxFileSize} bytes (${Math.round(this.maxFileSize / (1024 * 1024))}MB). This protects against YAML bomb attacks.`,
          filePath
        );
      }

      return await fs.readFile(filePath, 'utf-8');
    } catch (error) {
      if (error instanceof SchemaError) {
        throw error;
      }
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        throw new FileNotFoundError(filePath);
      }
      throw new ParseError(
        `Failed to read file ${filePath}: ${(error as Error).message}`,
        filePath
      );
    }
  }

  /**
   * Parse YAML content with security validation
   *
   * @throws {ParseError} If YAML is invalid
   * @throws {SchemaError} If YAML structure exceeds security limits
   */
  private parseYAML(content: string, filePath: string): unknown {
    try {
      const parsed = yaml.load(content, this.yamlOptions);

      // Validate YAML structure against security limits
      this.validateYamlStructure(parsed, filePath);

      return parsed;
    } catch (error) {
      if (error instanceof SchemaError) {
        throw error;
      }
      throw new ParseError(
        `Failed to parse YAML in ${filePath}: ${(error as Error).message}`,
        filePath
      );
    }
  }

  /**
   * Validate YAML structure against security limits
   *
   * Recursively checks object depth and array lengths to prevent YAML bomb attacks.
   *
   * @param obj - Object to validate
   * @param filePath - Source file path for error reporting
   * @param currentDepth - Current recursion depth (internal use)
   * @throws {SchemaError} If depth or array length limits are exceeded
   */
  private validateYamlStructure(obj: unknown, filePath: string, currentDepth = 0): void {
    // Check depth limit
    if (currentDepth > this._maxDepth) {
      throw new SchemaError(
        `YAML structure exceeds maximum depth limit: ${currentDepth} > ${this._maxDepth}. This protects against deeply nested structures that cause stack overflow.`,
        filePath
      );
    }

    // Validate arrays
    if (Array.isArray(obj)) {
      if (obj.length > this._maxArrayLength) {
        throw new SchemaError(
          `YAML array exceeds maximum length limit: ${obj.length} > ${this._maxArrayLength}. This protects against arrays with excessive elements that exhaust memory.`,
          filePath
        );
      }

      // Recursively validate array elements
      for (const item of obj) {
        this.validateYamlStructure(item, filePath, currentDepth + 1);
      }
    }
    // Validate objects
    else if (obj !== null && typeof obj === 'object') {
      // Recursively validate object values
      for (const value of Object.values(obj)) {
        this.validateYamlStructure(value, filePath, currentDepth + 1);
      }
    }
    // Primitives (string, number, boolean, null) are safe - no validation needed
  }

  /**
   * Get the root path for this loader
   */
  getRootPath(): string {
    return this.rootPath;
  }

  /**
   * Get strict mode setting
   */
  isStrict(): boolean {
    return this.strict;
  }
}
