# BMAD/MAD Integration API Documentation

## Overview

The BMAD (Business-Modular-Agent-Design) adapter provides a comprehensive TypeScript API for integrating BMAD's agent-based workflow system with Claude Code plugins. This integration enables intelligent track selection, workflow orchestration, and multi-agent coordination.

**Key Features:**
- Type-safe agent and workflow management
- Automatic agent discovery and registration
- Workflow indexing by phase and track
- Intelligent track selection based on task complexity
- Customization layer support
- Lazy-loading for optimal performance

**Architecture:**
```
BMADAdapter (Main Coordinator)
├── AgentRegistry (Agent Management)
├── WorkflowRegistry (Workflow Management)
├── ManifestLoader (YAML Parsing)
└── WorkflowDiscovery (File Discovery)
```

---

## BMADAdapter Class

The main coordinator for BMAD integration. Orchestrates track selection, workflow routing, and execution planning.

### Constructor

```typescript
new BMADAdapter(options: BMADAdapterOptions)
```

**Options:**

```typescript
interface BMADAdapterOptions {
  /** Root path for BMAD installation */
  rootPath: string;

  /** Enable debug logging (default: false) */
  debug?: boolean;

  /** Custom manifest loader */
  manifestLoader?: ManifestLoader;

  /** Custom agent registry */
  agentRegistry?: AgentRegistry;
}
```

**Example:**

```typescript
const adapter = new BMADAdapter({
  rootPath: '/path/to/bmad',
  debug: true
});
```

### Methods

#### `initialize(timeoutMs?: number): Promise<void>`

Initialize the adapter by discovering and registering all agents and workflows.

**Parameters:**
- `timeoutMs` (optional): Maximum time to wait for initialization in milliseconds (default: 30000)

**Throws:**
- `BMADError` - If initialization fails or times out

**Behavior:**
1. Discovers all agents in `{rootPath}/src/modules/[module]/agents/*.agent.yaml`
2. Registers discovered agents in the registry
3. Discovers all workflows in `{rootPath}/src/modules/[module]/workflows/**/*.workflow.yaml`
4. Builds workflow indexes for fast lookup by phase and track

**Thread-Safe:** This method is safe to call multiple times, including concurrently. If already initialized, returns immediately. If initialization is in progress, waits for completion.

**Example:**

```typescript
await adapter.initialize();
// or with custom timeout
await adapter.initialize(60000); // 60 second timeout
```

#### `selectTrack(criteria: TrackCriteria): Promise<TrackSelection>`

Select appropriate track based on task characteristics using BMAD's 3-track adaptive system.

**Track System:**
- **Quick Flow**: Bug fixes, < 100 LOC, low complexity
- **Method**: Products/platforms, 100-1000 LOC, medium complexity
- **Enterprise**: Mission-critical, compliance, high complexity

**Parameters:**

```typescript
interface TrackCriteria {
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
```

**Returns:**

```typescript
interface TrackSelection {
  id: Track;  // 'quick-flow' | 'method' | 'enterprise'
  rationale: string;
  recommendedWorkflows: readonly string[];
  agents: readonly string[];
  skipWorkflows?: readonly string[];
}
```

**Example:**

```typescript
const track = await adapter.selectTrack({
  estimatedLOC: 150,
  complexity: 5,
  repoContext: {
    projectRoot: '/path/to/project',
    languages: ['typescript', 'react'],
    frameworks: ['next.js'],
    fileCount: 250
  }
});

console.log(track.id); // 'method'
console.log(track.rationale); // Detailed explanation
console.log(track.recommendedWorkflows); // ['prd', 'tech-spec']
```

#### `loadWorkflow(module: string, workflowPath: string): Promise<WorkflowYAML>`

Load a workflow by module and path.

**Parameters:**
- `module`: Module name (e.g., "bmm", "bmb")
- `workflowPath`: Workflow path (e.g., "prd")

**Returns:** Loaded workflow YAML

**Throws:**
- `BMADError` - If adapter not initialized
- `FileNotFoundError` - If workflow file not found
- `ParseError` - If YAML parsing fails
- `SchemaError` - If validation fails

**Example:**

```typescript
const workflow = await adapter.loadWorkflow('bmm', 'prd');
console.log(workflow.name); // "create-prd"
console.log(workflow.description); // "Product Requirements Document"
```

#### `getWorkflowsForTrack(track: string): Promise<WorkflowDef[]>`

Get all workflows tagged with a specific track.

**Parameters:**
- `track`: Track name ('method', 'enterprise', 'quick-flow')

**Returns:** Array of workflow definitions

**Example:**

```typescript
const methodWorkflows = await adapter.getWorkflowsForTrack('method');
for (const workflow of methodWorkflows) {
  console.log(`${workflow.module}/${workflow.name}`);
}
```

#### `getWorkflowsForPhase(phase: string): Promise<WorkflowDef[]>`

Get all workflows containing a specific phase.

**Parameters:**
- `phase`: Phase name ('analysis', 'planning', 'solutioning', 'implementation')

**Returns:** Array of workflow definitions

**Example:**

```typescript
const analysisWorkflows = await adapter.getWorkflowsForPhase('analysis');
```

#### `searchWorkflows(criteria): Promise<WorkflowDef[]>`

Search workflows by multiple criteria (all criteria are AND-ed together).

**Parameters:**

```typescript
{
  phase?: string;
  track?: string;
  module?: string;
  namePattern?: RegExp;
}
```

**Example:**

```typescript
const workflows = await adapter.searchWorkflows({
  track: 'method',
  phase: 'analysis',
  module: 'bmm'
});
```

#### `getRegistry(): AgentRegistry`

Get the agent registry instance.

**Example:**

```typescript
const registry = adapter.getRegistry();
const agent = registry.findByRole('Product Manager');
```

#### `getWorkflowRegistry(): WorkflowRegistry`

Get the workflow registry instance.

**Example:**

```typescript
const workflowRegistry = adapter.getWorkflowRegistry();
const stats = workflowRegistry.getStats();
```

#### `getLoader(): ManifestLoader`

Get the manifest loader instance.

**Example:**

```typescript
const loader = adapter.getLoader();
const exists = await loader.fileExists('path/to/file.yaml');
```

#### `isInitialized(): boolean`

Check if adapter is initialized.

**Example:**

```typescript
if (!adapter.isInitialized()) {
  await adapter.initialize();
}
```

#### `getStats(): object`

Get adapter statistics including agent and workflow counts.

**Returns:**

```typescript
{
  initialized: boolean;
  registryStats: {
    totalAgents: number;
    totalRoles: number;
    totalModules: number;
    customizedAgents: number;
  };
  workflowStats: {
    totalWorkflows: number;
    moduleCount: number;
    workflowsByModule: Record<string, number>;
  };
}
```

**Example:**

```typescript
const stats = adapter.getStats();
console.log(`Loaded ${stats.registryStats.totalAgents} agents`);
console.log(`Loaded ${stats.workflowStats.totalWorkflows} workflows`);
```

---

## AgentRegistry Class

Manages agent discovery, loading, customization, and lookup with type-safe access and caching.

### Constructor

```typescript
new AgentRegistry(options: AgentRegistryOptions)
```

**Options:**

```typescript
interface AgentRegistryOptions {
  /** Root path for BMAD installation */
  rootPath: string;

  /** Manifest loader instance (optional, will create if not provided) */
  manifestLoader?: ManifestLoader;

  /** Enable agent caching (default: true) */
  enableCache?: boolean;

  /** Auto-load customizations (default: true) */
  autoLoadCustomize?: boolean;
}
```

### Methods

#### `registerAgent(module: string, agentName: string): Promise<AgentDef>`

Register an agent by loading and validating its YAML file.

**Parameters:**
- `module`: Module name (e.g., "bmm", "bmb")
- `agentName`: Agent name (e.g., "pm", "architect")

**Returns:** Registered `AgentDef`

**Throws:**
- `FileNotFoundError` - If agent file not found
- `SchemaError` - If agent validation fails

**Behavior:**
1. Loads agent from `{rootPath}/src/modules/{module}/agents/{agentName}.agent.yaml`
2. Validates agent structure
3. Applies customization from `{rootPath}/bmad/_cfg/agents/{module}-{agentName}.customize.yaml` (if `autoLoadCustomize` enabled)
4. Caches agent for fast lookup
5. Builds search indexes

**Example:**

```typescript
const agent = await registry.registerAgent('bmm', 'pm');
console.log(agent.metadata.name); // "Sarah"
console.log(agent.persona.role); // "Product Manager"
console.log(agent.customized); // true if customization was applied
```

#### `findByRole(role: string): AgentDef`

Find agent by exact role match.

**Parameters:**
- `role`: Role to search for (e.g., "Product Manager")

**Returns:** `AgentDef` if found

**Throws:**
- `AgentNotFoundError` - If no agent with this role exists

**Example:**

```typescript
const pm = registry.findByRole('Product Manager');
console.log(pm.metadata.name);
```

#### `findById(id: string): AgentDef`

Find agent by ID.

**Parameters:**
- `id`: Agent ID (e.g., "bmad/bmm/agents/pm.md")

**Returns:** `AgentDef` if found

**Throws:**
- `AgentNotFoundError` - If no agent with this ID exists

**Example:**

```typescript
const agent = registry.findById('bmad/bmm/agents/pm.md');
```

#### `search(query: string, limit?: number): AgentLookupResult[]`

Fuzzy search for agents by role, title, or name.

**Parameters:**
- `query`: Search query
- `limit`: Maximum results (default: 5)

**Returns:** Array of lookup results sorted by confidence

```typescript
interface AgentLookupResult {
  agent: AgentDef;
  confidence: number;  // 1.0 = exact, 0.9 = role contains, 0.85 = title contains, 0.8 = name contains
  reason: string;
}
```

**Example:**

```typescript
const results = registry.search('manager', 3);
for (const result of results) {
  console.log(`${result.agent.metadata.name} (${result.confidence}): ${result.reason}`);
}
```

#### `getAgentsByModule(module: string): AgentDef[]`

Get all agents in a module.

**Parameters:**
- `module`: Module name (e.g., "bmm")

**Returns:** Array of `AgentDef`

**Example:**

```typescript
const bmmAgents = registry.getAgentsByModule('bmm');
```

#### `listAgents(): AgentDef[]`

List all registered agents.

**Returns:** Array of all `AgentDef`

**Example:**

```typescript
const allAgents = registry.listAgents();
console.log(`Total agents: ${allAgents.length}`);
```

#### `getAgent(module: string, agentName: string): AgentDef | undefined`

Get agent by module and name with LRU caching.

**Parameters:**
- `module`: Module name (e.g., "bmm")
- `agentName`: Agent name (e.g., "pm")

**Returns:** `AgentDef` if found, `undefined` otherwise

**Example:**

```typescript
const agent = registry.getAgent('bmm', 'pm');
if (agent) {
  console.log(agent.metadata.title);
}
```

#### `hasAgent(id: string): boolean`

Check if agent is registered.

**Parameters:**
- `id`: Agent ID

**Returns:** `true` if agent exists in registry

**Example:**

```typescript
if (registry.hasAgent('bmad/bmm/agents/pm.md')) {
  // Agent exists
}
```

#### `clearCache(): void`

Clear all cached agents and indexes.

**Example:**

```typescript
registry.clearCache();
```

#### `getStats(): object`

Get registry statistics.

**Returns:**

```typescript
{
  totalAgents: number;
  totalRoles: number;
  totalModules: number;
  customizedAgents: number;
}
```

**Example:**

```typescript
const stats = registry.getStats();
console.log(`${stats.customizedAgents} of ${stats.totalAgents} agents are customized`);
```

---

## WorkflowRegistry Class

Manages workflow storage and lookup with lazy-loading support and phase/track indexing.

### Constructor

```typescript
new WorkflowRegistry(options?: { loader?: WorkflowLoader })
```

**Options:**

```typescript
type WorkflowLoader = (path: string) => Promise<WorkflowYAML>;

interface WorkflowRegistryOptions {
  loader?: WorkflowLoader;  // Optional lazy loader for workflow YAML
}
```

### Methods

#### `register(workflow: WorkflowDef | Omit<WorkflowDef, 'yaml'>): void`

Register a workflow with automatic indexing.

**Parameters:**

```typescript
interface WorkflowDef {
  module: string;
  name: string;
  path: string;
  yaml?: WorkflowYAML;  // Optional - can be lazy-loaded
}
```

**Behavior:**
- Indexes workflows by phase names (from `workflow.phases`)
- Indexes workflows by track names (from `workflow.metadata.tracks`)
- If `yaml` is provided, indexes immediately
- If `yaml` is omitted, indexes on first access (lazy loading)

**Example:**

```typescript
registry.register({
  module: 'bmm',
  name: 'prd',
  path: '/path/to/prd.workflow.yaml',
  yaml: workflowData  // Optional
});
```

#### `get(module: string, name: string): Promise<WorkflowDef | undefined>`

Get workflow by module and name. Lazy-loads YAML on first access if loader was provided.

**Parameters:**
- `module`: Module name
- `name`: Workflow name

**Returns:** Workflow definition or `undefined`

**Example:**

```typescript
const workflow = await registry.get('bmm', 'prd');
if (workflow) {
  console.log(workflow.yaml.description);
}
```

#### `getByModule(module: string): Promise<WorkflowDef[]>`

Get all workflows for a module. Lazy-loads YAML for any workflows that aren't loaded yet.

**Parameters:**
- `module`: Module name

**Returns:** Array of workflow definitions

**Example:**

```typescript
const bmmWorkflows = await registry.getByModule('bmm');
```

#### `getAll(): Promise<WorkflowDef[]>`

Get all registered workflows. Lazy-loads YAML for any workflows that aren't loaded yet.

**Returns:** Array of all workflow definitions

**Example:**

```typescript
const allWorkflows = await registry.getAll();
```

#### `getByPhase(phase: string): Promise<WorkflowDef[]>`

Get workflows containing a specific phase.

**Parameters:**
- `phase`: Phase name (e.g., 'analysis', 'planning')

**Returns:** Array of workflows containing the phase

**Example:**

```typescript
const analysisWorkflows = await registry.getByPhase('analysis');
```

#### `getByTrack(track: string): Promise<WorkflowDef[]>`

Get workflows tagged with a specific track.

**Parameters:**
- `track`: Track name (e.g., 'method', 'enterprise', 'quick-flow')

**Returns:** Array of workflows tagged with the track

**Example:**

```typescript
const methodWorkflows = await registry.getByTrack('method');
```

#### `search(criteria): Promise<WorkflowDef[]>`

Search workflows by multiple criteria (all criteria are AND-ed together).

**Parameters:**

```typescript
{
  phase?: string;
  track?: string;
  module?: string;
  namePattern?: RegExp;
}
```

**Returns:** Array of workflows matching all criteria

**Example:**

```typescript
const workflows = await registry.search({
  phase: 'analysis',
  track: 'method',
  module: 'bmm',
  namePattern: /^prd/
});
```

#### `has(module: string, name: string): boolean`

Check if workflow is registered.

**Parameters:**
- `module`: Module name
- `name`: Workflow name

**Returns:** `true` if workflow exists in registry

**Example:**

```typescript
if (registry.has('bmm', 'prd')) {
  // Workflow is registered
}
```

#### `clear(): void`

Clear all workflows from registry.

**Example:**

```typescript
registry.clear();
```

#### `getStats(): object`

Get registry statistics.

**Returns:**

```typescript
{
  totalWorkflows: number;
  moduleCount: number;
  workflowsByModule: Record<string, number>;
}
```

**Example:**

```typescript
const stats = registry.getStats();
console.log(`${stats.totalWorkflows} workflows across ${stats.moduleCount} modules`);
```

---

## ManifestLoader Class

Loads and validates BMAD YAML manifests with comprehensive type checking.

### Constructor

```typescript
new ManifestLoader(options: ManifestLoaderOptions)
```

**Options:**

```typescript
interface ManifestLoaderOptions {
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
```

**Security Limits:**

The ManifestLoader includes built-in protection against YAML bomb attacks (malicious YAML files designed to cause Denial-of-Service). These limits are enforced automatically on all load operations:

- **File Size Limit** (default: 5MB): Prevents loading extremely large files that could exhaust memory
- **Depth Limit** (default: 20): Prevents deeply nested structures that cause stack overflow
- **Array Length Limit** (default: 1000): Prevents arrays with millions of elements that exhaust memory

All limits are configurable via `ManifestLoaderOptions`. Set to `Infinity` to disable a specific limit (not recommended for untrusted input).

**Example:**

```typescript
// Use default security limits (recommended)
const loader = new ManifestLoader({ rootPath: '/path/to/bmad' });

// Customize security limits for specific use cases
const customLoader = new ManifestLoader({
  rootPath: '/path/to/bmad',
  maxFileSize: 10 * 1024 * 1024,  // 10MB
  maxDepth: 30,                     // Allow deeper nesting
  maxArrayLength: 5000              // Allow larger arrays
});

// Disable limits (ONLY for trusted input)
const unsafeLoader = new ManifestLoader({
  rootPath: '/path/to/bmad',
  maxFileSize: Infinity,
  maxDepth: Infinity,
  maxArrayLength: Infinity
});
```

### Methods

#### `loadAgent(filePath: string): Promise<ManifestLoadResult<AgentYAML>>`

Load and validate an Agent YAML file.

**Parameters:**
- `filePath`: Path to agent YAML file (absolute or relative to rootPath)

**Returns:**

```typescript
interface ManifestLoadResult<T> {
  data: T;
  filePath: string;
  rawContent: string;
  loadedAt: Date;
}
```

**Throws:**
- `FileNotFoundError` - If file doesn't exist
- `ParseError` - If YAML parsing fails
- `SchemaError` - If validation fails

**Example:**

```typescript
const result = await loader.loadAgent('src/modules/bmm/agents/pm.agent.yaml');
console.log(result.data.agent.metadata.name); // "Sarah"
console.log(result.loadedAt); // Timestamp
```

#### `loadWorkflow(filePath: string): Promise<ManifestLoadResult<WorkflowYAML>>`

Load and validate a Workflow YAML file.

**Parameters:**
- `filePath`: Path to workflow YAML file

**Returns:** `ManifestLoadResult<WorkflowYAML>`

**Throws:**
- `FileNotFoundError` - If file doesn't exist
- `ParseError` - If YAML parsing fails
- `SchemaError` - If validation fails

**Example:**

```typescript
const result = await loader.loadWorkflow('bmad/bmm/workflows/prd/workflow.yaml');
console.log(result.data.name); // "create-prd"
```

#### `loadCustomize(filePath: string): Promise<ManifestLoadResult<CustomizeYAML>>`

Load and validate a Customization YAML file.

**Parameters:**
- `filePath`: Path to customize YAML file

**Returns:** `ManifestLoadResult<CustomizeYAML>`

**Throws:**
- `FileNotFoundError` - If file doesn't exist
- `ParseError` - If YAML parsing fails
- `SchemaError` - If validation fails (strict mode only)

**Example:**

```typescript
const result = await loader.loadCustomize('bmad/_cfg/agents/bmm-pm.customize.yaml');
if (result.data.persona?.role) {
  console.log(`Custom role: ${result.data.persona.role}`);
}
```

#### `fileExists(filePath: string): Promise<boolean>`

Check if a file exists and is readable.

**Parameters:**
- `filePath`: Path to check (absolute or relative to rootPath)

**Returns:** `true` if file exists and is readable

**Example:**

```typescript
const exists = await loader.fileExists('src/modules/bmm/agents/pm.agent.yaml');
```

#### `loadRaw(filePath: string): Promise<unknown>`

Load raw YAML without validation.

**Parameters:**
- `filePath`: Path to YAML file

**Returns:** Parsed YAML as `unknown` (caller must validate)

**Throws:**
- `FileNotFoundError` - If file doesn't exist
- `ParseError` - If YAML parsing fails

**Example:**

```typescript
const data = await loader.loadRaw('path/to/file.yaml');
// Validate data manually
```

#### `getRootPath(): string`

Get the root path for this loader.

**Example:**

```typescript
const root = loader.getRootPath();
```

#### `isStrict(): boolean`

Get strict mode setting.

**Example:**

```typescript
if (loader.isStrict()) {
  console.log('Strict validation enabled');
}
```

---

## Type Definitions

### Core Types

#### `AgentDef`

Agent definition after loading, including metadata and customization status.

```typescript
interface AgentDef extends Agent {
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
```

#### `Agent`

Core agent structure from YAML.

```typescript
interface Agent {
  metadata: AgentMetadata;
  persona: AgentPersona;
  critical_actions?: readonly string[];
  prompts?: readonly AgentPrompt[];
  menu?: readonly MenuItem[];
}
```

#### `AgentMetadata`

Agent identification and display information.

```typescript
interface AgentMetadata {
  /** Unique identifier (e.g., "bmad/bmm/agents/pm.md") */
  id: string;

  /** Display name (e.g., "Sarah") */
  name: string;

  /** Professional title (e.g., "Product Manager") */
  title: string;

  /** Single emoji (e.g., "🎯") */
  icon: string;

  /** Module name (e.g., "bmm", "bmb") */
  module: string;

  /** Agent type (default: "simple") */
  type?: "simple" | "expert" | "module";
}
```

#### `AgentPersona`

Agent personality and communication profile.

```typescript
interface AgentPersona {
  /** Primary function/expertise (1-2 lines) */
  role: string;

  /** Background and strengths (3-5 lines) */
  identity: string;

  /** How agent interacts (3-5 lines) */
  communication_style: string;

  /** Core beliefs and methodology (3-5 principles) */
  principles: readonly string[];
}
```

#### `MenuItem`

Menu item discriminated union (exactly one handler per item).

```typescript
type MenuItem =
  | WorkflowMenuItem
  | ExecMenuItem
  | ActionMenuItem
  | ValidateWorkflowMenuItem;

interface WorkflowMenuItem {
  kind: 'workflow';
  trigger: string;
  description: string;
  workflow: string;
  data?: string;
}

interface ExecMenuItem {
  kind: 'exec';
  trigger: string;
  description: string;
  exec: string;
  data?: string;
}

interface ActionMenuItem {
  kind: 'action';
  trigger: string;
  description: string;
  action: string;
  data?: string;
}

interface ValidateWorkflowMenuItem {
  kind: 'validate-workflow';
  trigger: string;
  description: string;
  validateWorkflow: string;
  workflow?: string;
  data?: string;
}
```

#### `WorkflowDef`

Workflow definition after loading.

```typescript
interface WorkflowDef extends WorkflowYAML {
  /** Workflow unique ID */
  id: string;

  /** Module this workflow belongs to */
  module: string;

  /** Phase (derived from path or metadata) */
  phase: Phase;

  /** Source file path */
  sourcePath: string;
}
```

#### `WorkflowYAML`

Complete Workflow YAML structure.

```typescript
interface WorkflowYAML {
  name: string;
  description: string;
  installed_path: string;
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
  phases?: Array<{
    name: string;
    steps?: Array<{
      id: string;
      agent?: string;
      prompt?: string;
    }>;
  }>;
  metadata?: {
    tracks?: string[];
    estimatedDuration?: string;
    [key: string]: unknown;
  };
}
```

### Track and Phase

```typescript
// Track types
type Track = 'quick-flow' | 'method' | 'enterprise';
const TRACKS = ['quick-flow', 'method', 'enterprise'] as const;

// Phase types
type Phase = 'analysis' | 'planning' | 'solutioning' | 'implementation';
const PHASES = ['analysis', 'planning', 'solutioning', 'implementation'] as const;
```

### Repository Context

```typescript
interface RepoContext {
  projectRoot: string;
  gitCommit?: string;
  modifiedFiles?: readonly string[];
  gitDiffLines?: number;
  languages: readonly string[];
  frameworks: readonly string[];
  fileCount: number;
  missionCritical?: boolean;
  compliance?: readonly string[];
  description?: string;
}
```

### Execution Context

```typescript
interface ExecutionContext {
  project_meta: ProjectMeta;
  repo_scan: RepoContext;
  current_story?: CurrentStory;
  tech_spec?: TechSpec;
  nfr_state?: NFRState;
  workflow_state: WorkflowState;
  extensions?: Record<string, unknown>;
}
```

---

## Error Handling

All BMAD errors extend the base `BMADError` class with specific error codes.

### Error Classes

```typescript
class BMADError extends Error {
  code: string;
}

class ParseError extends BMADError {
  filePath: string;
  code: 'PARSE_ERROR';
}

class SchemaError extends BMADError {
  field: string;
  code: 'SCHEMA_ERROR';
}

class FileNotFoundError extends BMADError {
  filePath: string;
  code: 'FILE_NOT_FOUND';
}

class AgentNotFoundError extends BMADError {
  role: string;
  code: 'AGENT_NOT_FOUND';
}

class NotImplementedError extends BMADError {
  method: string;
  reason?: string;
  reference?: string;
  code: 'NOT_IMPLEMENTED';
}

class WorkflowExecutionError extends BMADError {
  workflowId: string;
  step?: string;
  code: 'WORKFLOW_EXECUTION_ERROR';
}
```

### Error Handling Example

```typescript
try {
  const agent = await registry.registerAgent('bmm', 'pm');
} catch (error) {
  if (error instanceof FileNotFoundError) {
    console.error(`Agent file not found: ${error.filePath}`);
  } else if (error instanceof SchemaError) {
    console.error(`Validation failed for field ${error.field}: ${error.message}`);
  } else if (error instanceof ParseError) {
    console.error(`YAML parsing failed: ${error.message}`);
  } else {
    console.error(`Unexpected error: ${error}`);
  }
}
```

---

## Usage Examples

### Complete Workflow Example

```typescript
import { BMADAdapter } from '@bmad/adapter';

// 1. Initialize adapter
const adapter = new BMADAdapter({
  rootPath: '/path/to/bmad',
  debug: true
});

await adapter.initialize();

// 2. Select track based on task
const track = await adapter.selectTrack({
  estimatedLOC: 250,
  complexity: 6,
  repoContext: {
    projectRoot: '/path/to/project',
    languages: ['typescript'],
    frameworks: ['react', 'next.js'],
    fileCount: 150
  }
});

console.log(`Selected track: ${track.id}`);
console.log(`Rationale: ${track.rationale}`);
console.log(`Recommended workflows: ${track.recommendedWorkflows.join(', ')}`);

// 3. Get workflows for selected track
const workflows = await adapter.getWorkflowsForTrack(track.id);

// 4. Get agents
const registry = adapter.getRegistry();
const pm = registry.findByRole('Product Manager');

// 5. Load specific workflow
const prdWorkflow = await adapter.loadWorkflow('bmm', 'prd');

// 6. Check statistics
const stats = adapter.getStats();
console.log(`Total agents: ${stats.registryStats.totalAgents}`);
console.log(`Total workflows: ${stats.workflowStats.totalWorkflows}`);
```

### Agent Search Example

```typescript
const registry = adapter.getRegistry();

// Exact role match
const pm = registry.findByRole('Product Manager');

// Fuzzy search
const results = registry.search('architect', 5);
for (const result of results) {
  console.log(`${result.agent.metadata.name} (confidence: ${result.confidence})`);
  console.log(`  ${result.reason}`);
}

// List all agents
const allAgents = registry.listAgents();
console.log(`Found ${allAgents.length} agents`);

// Get agents by module
const bmmAgents = registry.getAgentsByModule('bmm');
```

### Workflow Discovery Example

```typescript
const workflowRegistry = adapter.getWorkflowRegistry();

// Get by phase
const analysisWorkflows = await workflowRegistry.getByPhase('analysis');

// Get by track
const enterpriseWorkflows = await workflowRegistry.getByTrack('enterprise');

// Complex search
const workflows = await workflowRegistry.search({
  phase: 'planning',
  track: 'method',
  module: 'bmm',
  namePattern: /^tech-/
});

// Check if specific workflow exists
if (workflowRegistry.has('bmm', 'prd')) {
  const workflow = await workflowRegistry.get('bmm', 'prd');
  console.log(workflow?.yaml.description);
}
```

### Custom Manifest Loading Example

```typescript
import { ManifestLoader } from '@bmad/adapter';

const loader = new ManifestLoader({
  rootPath: '/path/to/bmad',
  strict: true
});

// Load agent with full metadata
const agentResult = await loader.loadAgent('src/modules/bmm/agents/pm.agent.yaml');
console.log(`Loaded at: ${agentResult.loadedAt}`);
console.log(`File path: ${agentResult.filePath}`);
console.log(`Agent: ${agentResult.data.agent.metadata.name}`);

// Check if customization exists
const hasCustomize = await loader.fileExists('bmad/_cfg/agents/bmm-pm.customize.yaml');
if (hasCustomize) {
  const customize = await loader.loadCustomize('bmad/_cfg/agents/bmm-pm.customize.yaml');
  console.log('Customizations applied:', Object.keys(customize.data));
}
```

### Type Guards Example

```typescript
import { isAgentYAML, isWorkflowYAML, parseMenuItem } from '@bmad/adapter';

const loader = new ManifestLoader({ rootPath: '/path/to/bmad' });
const raw = await loader.loadRaw('some-file.yaml');

if (isAgentYAML(raw)) {
  // TypeScript knows this is AgentYAML
  console.log(raw.agent.metadata.name);
} else if (isWorkflowYAML(raw)) {
  // TypeScript knows this is WorkflowYAML
  console.log(raw.name);
}

// Parse menu items (infers 'kind' from handler)
const rawMenuItem = {
  trigger: 'create-prd',
  label: 'Create PRD',
  workflow: 'prd/create.yaml'
};

const menuItem = parseMenuItem(rawMenuItem);
// menuItem = { kind: 'workflow', trigger: 'create-prd', description: 'Create PRD', workflow: 'prd/create.yaml' }
```

---

## Path Helper Functions

Utility functions for resolving BMAD file paths:

```typescript
import {
  getAgentPath,
  getAgentSourcePath,
  getCustomizePath,
  getWorkflowPath
} from '@bmad/adapter';

// Get compiled agent path
const compiledPath = getAgentPath('bmm', 'pm', '/path/to/bmad');
// '/path/to/bmad/bmad/bmm/agents/pm.md'

// Get agent source YAML path
const sourcePath = getAgentSourcePath('bmm', 'pm', '/path/to/bmad');
// '/path/to/bmad/src/modules/bmm/agents/pm.agent.yaml'

// Get customization path
const customizePath = getCustomizePath('bmm', 'pm', '/path/to/bmad');
// '/path/to/bmad/bmad/_cfg/agents/bmm-pm.customize.yaml'

// Get workflow path
const workflowPath = getWorkflowPath('bmm', 'prd', '/path/to/bmad');
// '/path/to/bmad/bmad/bmm/workflows/prd/workflow.yaml'
```

---

## Performance Considerations

### Initialization
- Agent and workflow discovery is done once during `initialize()`
- Subsequent calls to `initialize()` return immediately if already initialized
- Thread-safe initialization with timeout protection

### Caching
- **Agent Registry**: Uses LRU cache (max 50 entries) for frequently accessed agents
- **Workflow Registry**: Supports lazy-loading of workflow YAML to reduce memory footprint
- All caches can be cleared with `clearCache()` / `clear()` methods

### Indexing
- Workflows are indexed by phase and track for O(1) lookups
- Agent role index provides O(1) exact role matching
- Module indexes enable fast module-based filtering

### Best Practices

1. **Initialize once**: Call `adapter.initialize()` once at startup
2. **Reuse instances**: Don't create multiple adapter instances
3. **Use lazy loading**: Register workflows without YAML data for faster startup
4. **Batch operations**: Use `searchWorkflows()` instead of multiple individual lookups
5. **Monitor stats**: Use `getStats()` to track memory usage

---

## Version Compatibility

- **BMAD Version**: 6.x
- **Node.js**: >= 18.0.0
- **TypeScript**: >= 5.0.0

---

## Additional Resources

- **Schema Reference**: `/docs/SCHEMA_REFERENCE.md`
- **BMAD Documentation**: `/docs/bmad_repo_docs.md`
- **Performance Guide**: `/docs/PERFORMANCE.md`
- **Source Code**: `/src/adapters/bmad/`
