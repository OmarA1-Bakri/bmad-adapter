# BMAD/MAD Integration Architecture

## Table of Contents

1. [System Overview](#system-overview)
2. [Layer Architecture](#layer-architecture)
3. [Core Components](#core-components)
4. [Data Flow](#data-flow)
5. [Performance Optimizations](#performance-optimizations)
6. [Testing Strategy](#testing-strategy)
7. [Design Decisions](#design-decisions)
8. [API Reference](#api-reference)

---

## System Overview

The BMAD/MAD integration is a Claude Code plugin that bridges the **Business-Modular-Agent-Design (BMAD)** framework with the **Multi-Agent-Design (MAD)** system. It provides intelligent workflow orchestration, agent discovery, and track-based task routing for autonomous development workflows.

### High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                      Claude Code Plugin                         │
│                  (BMAD/MAD Integration)                         │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                      Adapter Layer                              │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │              BMADAdapter (Main Entry Point)             │   │
│  │  - Track Selection (3-Track Adaptive System)            │   │
│  │  - Initialization & Discovery                           │   │
│  │  - Workflow Routing & Execution Planning                │   │
│  └─────────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────────┘
                              │
                ┌─────────────┴─────────────┐
                ▼                           ▼
┌───────────────────────────┐   ┌───────────────────────────┐
│   Service Layer           │   │   Registry Layer          │
│                           │   │                           │
│  ┌──────────────────┐     │   │  ┌──────────────────┐    │
│  │ ManifestLoader   │     │   │  │ AgentRegistry    │    │
│  │ - YAML Parsing   │     │   │  │ - LRU Cache      │    │
│  │ - Validation     │     │   │  │ - Role Index     │    │
│  │ - Type Guards    │     │   │  │ - Module Index   │    │
│  └──────────────────┘     │   │  └──────────────────┘    │
│                           │   │                           │
│  ┌──────────────────┐     │   │  ┌──────────────────┐    │
│  │WorkflowDiscovery │     │   │  │WorkflowRegistry  │    │
│  │ - File Scanning  │     │   │  │ - Lazy Loading   │    │
│  │ - Path Resolving │     │   │  │ - Track Index    │    │
│  └──────────────────┘     │   │  │ - Phase Index    │    │
│                           │   │  └──────────────────┘    │
└───────────────────────────┘   └───────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                      Type System                                │
│  - BMAD YAML Schemas (AgentYAML, WorkflowYAML, CustomizeYAML)  │
│  - MAD Runtime Types (ExecutionContext, ExecutionPlan)         │
│  - Type Guards & Validators                                     │
│  - Error Classes (BMADError, SchemaError, ParseError)          │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                      BMAD Repository                            │
│  src/modules/{module}/                                          │
│    ├── agents/*.agent.yaml     (Agent Definitions)              │
│    └── workflows/*.workflow.yaml (Workflow Definitions)         │
│  bmad/_cfg/agents/*.customize.yaml (Customizations)             │
└─────────────────────────────────────────────────────────────────┘
```

### Key Components and Relationships

| Component | Responsibility | Dependencies |
|-----------|---------------|--------------|
| **BMADAdapter** | Main coordinator, track selection, workflow routing | ManifestLoader, AgentRegistry, WorkflowRegistry |
| **AgentRegistry** | Agent discovery, caching, lookup | ManifestLoader, LRU Cache |
| **WorkflowRegistry** | Workflow storage, lazy loading, indexing | ManifestLoader, Phase/Track Indexes |
| **ManifestLoader** | YAML parsing, validation, file I/O | js-yaml, Type Guards |
| **WorkflowDiscovery** | Recursive file scanning, path resolution | fs/promises |

---

## Layer Architecture

### 1. Adapter Layer

**Location**: `/home/omar/bmad_mad_claude_code_plugin/src/adapters/bmad/`

The adapter layer provides the high-level API for BMAD integration, coordinating between registries, loaders, and discovery services.

#### BMADAdapter (`adapter.ts`)

**Primary Responsibilities**:
- Initialize BMAD system (discover agents/workflows)
- Select appropriate track based on task characteristics
- Plan workflow execution with agent assignments
- Provide unified statistics and monitoring

**Key Methods**:
```typescript
// Initialization (thread-safe, with timeout protection)
async initialize(timeoutMs?: number): Promise<void>

// Track Selection (3-track adaptive system)
async selectTrack(criteria: TrackCriteria): Promise<TrackSelection>

// Workflow Queries
async getWorkflowsForTrack(track: string): Promise<WorkflowDef[]>
async getWorkflowsForPhase(phase: string): Promise<WorkflowDef[]>
async searchWorkflows(criteria: SearchCriteria): Promise<WorkflowDef[]>

// Agent Registry Access
getRegistry(): AgentRegistry
getWorkflowRegistry(): WorkflowRegistry
```

**Architecture Highlights**:
- **Initialization Safety**: Promise-based locking prevents concurrent initialization races (lines 165-206)
- **Timeout Protection**: 30s default timeout with automatic cleanup (lines 176-205)
- **Batch Registration**: Parallel agent/workflow discovery with continue-on-error (lines 334-402)
- **Git Diff Analysis**: Complexity scoring with size limits (5MB/100k lines) (lines 678-742)

**Reference**: `src/adapters/bmad/adapter.ts:119-765`

---

### 2. Service Layer

The service layer handles YAML parsing, file I/O, validation, and discovery operations.

#### ManifestLoader (`manifest-loader.ts`)

**Primary Responsibilities**:
- Load and parse YAML files (agents, workflows, customizations)
- Validate structure using type guards
- Handle file system errors gracefully
- Parse menu items with kind inference

**Key Methods**:
```typescript
async loadAgent(filePath: string): Promise<ManifestLoadResult<AgentYAML>>
async loadWorkflow(filePath: string): Promise<ManifestLoadResult<WorkflowYAML>>
async loadCustomize(filePath: string): Promise<ManifestLoadResult<CustomizeYAML>>
async fileExists(filePath: string): Promise<boolean>
```

**Architecture Highlights**:
- **Type Guards**: Runtime validation with `isAgentYAML`, `isWorkflowYAML`, `isCustomizeYAML` (lines 106-196)
- **Menu Parsing**: Infers `kind` discriminator from handler fields (workflow/exec/action) (lines 114-126, 200-213)
- **Error Handling**: Throws typed errors (FileNotFoundError, ParseError, SchemaError) (lines 276-303)
- **Path Resolution**: Handles absolute/relative paths (lines 256-269)

**Reference**: `src/adapters/bmad/manifest-loader.ts:71-319`

#### WorkflowDiscovery (`workflow-discovery.ts`)

**Primary Responsibilities**:
- Scan file system for `.workflow.yaml` files
- Recursively explore module directories
- Validate naming conventions (kebab-case)
- Return workflow metadata (module, name, path)

**Key Methods**:
```typescript
async discoverWorkflows(): Promise<Array<{
  module: string;
  workflowName: string;
  filePath: string;
}>>
```

**Architecture Highlights**:
- **Recursive Scanning**: Explores `{rootPath}/src/modules/{module}/workflows` (lines 31-64, 69-112)
- **Naming Validation**: Ensures kebab-case compliance (line 98)
- **Graceful Degradation**: Continues on missing directories (lines 43-46, 78-80)

**Reference**: `src/adapters/bmad/workflow-discovery.ts:15-119`

---

### 3. Registry Layer

The registry layer provides fast, cached access to agents and workflows with intelligent indexing.

#### AgentRegistry (`agent-registry.ts`)

**Primary Responsibilities**:
- Register and cache agent definitions
- Provide role-based and module-based lookups
- Apply customizations (merge base + customize YAML)
- Maintain LRU cache for frequently accessed agents

**Data Structures**:
```typescript
private readonly agentCache: Map<string, AgentDef>      // agentId -> AgentDef
private readonly lruCache: Map<string, AgentDef>        // module/name -> AgentDef (max 50)
private readonly roleIndex: Map<string, string>         // role -> agentId
private readonly moduleIndex: Map<string, string[]>     // module -> agentId[]
```

**Key Methods**:
```typescript
async registerAgent(module: string, agentName: string): Promise<AgentDef>
findByRole(role: string): AgentDef
findById(id: string): AgentDef
getAgent(module: string, agentName: string): AgentDef | undefined
search(query: string, limit?: number): AgentLookupResult[]
```

**Architecture Highlights**:
- **LRU Cache**: 50-entry cache for hot-path lookups (lines 79-81, 438-454, 478-499)
- **Customization Merging**: Deep merge of persona, append critical_actions/prompts/menu (lines 362-410)
- **Multi-Index**: Role, module, and ID indexes for different query patterns (lines 419-432)
- **Fuzzy Search**: Confidence-scored search with exact/contains matching (lines 189-227)

**Performance**:
- 1000 cached lookups: < 1ms (0.001ms avg)
- 1000 cold cache lookups: < 2ms (0.002ms avg)

**Reference**: `src/adapters/bmad/agent-registry.ts:70-500`

#### WorkflowRegistry (`workflow-registry.ts`)

**Primary Responsibilities**:
- Register workflow metadata (lazy loading of YAML)
- Index by track and phase for fast queries
- Support complex multi-criteria searches
- Load YAML content on first access

**Data Structures**:
```typescript
private readonly workflows: Map<string, WorkflowEntry>     // module/name -> WorkflowEntry
private readonly phaseIndex: Map<string, Set<string>>      // phase -> Set<workflow keys>
private readonly trackIndex: Map<string, Set<string>>      // track -> Set<workflow keys>
```

**Key Methods**:
```typescript
register(workflow: WorkflowDef | Omit<WorkflowDef, 'yaml'>): void
async get(module: string, name: string): Promise<WorkflowDef | undefined>
async getByTrack(track: string): Promise<WorkflowDef[]>
async getByPhase(phase: string): Promise<WorkflowDef[]>
async search(criteria: SearchCriteria): Promise<WorkflowDef[]>
```

**Architecture Highlights**:
- **Lazy Loading**: YAML loaded only on first access via loader function (lines 186-199, 245-267)
- **Index Building**: Automatic indexing when YAML is loaded (lines 112-162)
- **Query Optimization**: Uses smallest indexed result set first (lines 383-412)
- **Validation**: Fail-fast schema validation during index building (lines 112-146)

**Performance**:
- 100 track searches: < 7ms (0.07ms avg)
- 100 phase searches: < 2ms (0.02ms avg)
- 100 complex searches: < 2ms (0.02ms avg)

**Reference**: `src/adapters/bmad/workflow-registry.ts:59-463`

---

### 4. Type System

**Location**: `/home/omar/bmad_mad_claude_code_plugin/src/adapters/bmad/types.ts`

The type system provides the contract between BMAD YAML schemas and TypeScript runtime.

#### YAML Schema Types

**AgentYAML** (lines 26-39):
```typescript
interface AgentYAML {
  agent: Agent;  // metadata, persona, critical_actions, prompts, menu
}
```

**WorkflowYAML** (lines 164-205):
```typescript
interface WorkflowYAML {
  name: string;
  description: string;
  template: string | boolean;
  phases?: Array<{ name: string; steps?: Array<...> }>;
  metadata?: { tracks?: string[]; ... };
}
```

**CustomizeYAML** (lines 263-274):
```typescript
interface CustomizeYAML {
  agent?: { metadata?: { name?: string } };
  persona?: AgentPersona;
  critical_actions?: readonly string[];
  menu?: readonly MenuItem[];
  prompts?: readonly AgentPrompt[];
}
```

#### Discriminated Union: MenuItem (lines 100-155)

```typescript
type MenuItem =
  | WorkflowMenuItem    // { kind: 'workflow', trigger, description, workflow }
  | ExecMenuItem        // { kind: 'exec', trigger, description, exec }
  | ActionMenuItem      // { kind: 'action', trigger, description, action }
  | ValidateWorkflowMenuItem  // { kind: 'validate-workflow', ... }
```

**Note**: BMAD YAML doesn't include `kind` field—it's inferred by `parseMenuItem()` based on which handler field exists (lines 965-1052).

#### Runtime Types

**ExecutionContext** (lines 466-475):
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

**Track System** (lines 292-295):
```typescript
const TRACKS = ['quick-flow', 'method', 'enterprise'] as const;
type Track = typeof TRACKS[number];
```

#### Type Guards (lines 782-899)

**Purpose**: Runtime validation of YAML structure

```typescript
function isAgentYAML(obj: unknown): obj is AgentYAML
function isWorkflowYAML(obj: unknown): obj is WorkflowYAML
function isCustomizeYAML(obj: unknown): obj is CustomizeYAML
function isValidTrack(track: unknown): track is Track
function isValidPhase(phase: unknown): phase is Phase
```

**Architecture**: Nested field checking with proper type narrowing (lines 782-825).

#### Error Classes (lines 639-773)

**Hierarchy**:
```
BMADError (base class)
├── ParseError          // YAML parsing failures
├── SchemaError         // Validation failures
├── FileNotFoundError   // Missing files
├── AgentNotFoundError  // Agent not in registry
├── WorkflowExecutionError  // Execution failures
└── NotImplementedError // Stub methods
```

**Features**:
- Proper prototype chain for `instanceof` checks (line 650)
- Stack trace preservation (line 645)
- Typed error codes (line 640)

**Reference**: `src/adapters/bmad/types.ts:1-1129`

---

## Data Flow

### 1. Agent Discovery and Registration

```
┌─────────────────────────────────────────────────────────────────┐
│ BMADAdapter.initialize()                                        │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│ discoverAgents()                                                │
│ - Scan {rootPath}/src/modules/{module}/agents/*.agent.yaml      │
│ - Validate kebab-case naming                                    │
│ - Return [{module, agentName}, ...]                             │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│ batchRegisterAgents()                                           │
│ - For each (module, agentName):                                 │
│   1. registry.registerAgent(module, agentName)                  │
│   2. loader.loadAgent(sourcePath) → AgentYAML                   │
│   3. Apply customization if exists                              │
│   4. Cache agent + build indexes                                │
│ - Continue on error, fail if all fail                           │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│ AgentRegistry State                                             │
│ - agentCache: Map<agentId, AgentDef>                            │
│ - roleIndex: Map<role, agentId>                                 │
│ - moduleIndex: Map<module, agentId[]>                           │
│ - lruCache: Map<module/name, AgentDef> (50 entries)             │
└─────────────────────────────────────────────────────────────────┘
```

**Code References**:
- Initialization: `adapter.ts:165-206`
- Agent Discovery: `adapter.ts:260-326`
- Batch Registration: `adapter.ts:334-361`
- Agent Registration: `agent-registry.ts:120-144`

---

### 2. Workflow Selection and Execution

```
┌─────────────────────────────────────────────────────────────────┐
│ BMADAdapter.selectTrack(criteria)                               │
│ Input: { estimatedLOC, requiresCompliance, complexity, ... }    │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│ Track Selection Logic                                           │
│ 1. Extract keywords from repoContext                            │
│ 2. Analyze git diff if provided (complexity scoring)            │
│ 3. Apply track decision rules:                                  │
│    - Enterprise: compliance OR complexity ≥ 8                   │
│    - Quick Flow: LOC < 100 AND complexity ≤ 3                   │
│    - Method: Default                                            │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│ TrackSelection Output                                           │
│ - id: 'enterprise' | 'method' | 'quick-flow'                    │
│ - rationale: Detailed explanation                               │
│ - recommendedWorkflows: ['prd', 'arch', ...]                    │
│ - agents: ['pm', 'architect', ...]                              │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│ BMADAdapter.getWorkflowsForTrack(track.id)                      │
│ → WorkflowRegistry.getByTrack(track)                            │
│ → Returns WorkflowDef[] (lazy-loads YAML if needed)             │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│ AgentRegistry.getAgent(module, agentName)                       │
│ 1. Check LRU cache (O(1))                                       │
│ 2. Fallback to agentCache (O(1))                                │
│ 3. Update LRU cache on hit                                      │
│ → Returns AgentDef                                              │
└─────────────────────────────────────────────────────────────────┘
```

**Code References**:
- Track Selection: `adapter.ts:415-498`
- Git Diff Analysis: `adapter.ts:678-742`
- Workflow Lookup: `adapter.ts:553-556`, `workflow-registry.ts:341-355`
- Agent Lookup: `agent-registry.ts:478-499`

---

### 3. Prompt Generation and Execution

**Status**: Not yet implemented (Phase 3 scope)

**Planned Flow**:
```
ExecutionPlan → Workflow Steps → Agent Prompts → Execution Results
```

**References**:
- Stub methods: `adapter.ts:506-530`
- Planned interfaces: `types.ts:493-560`

---

## Performance Optimizations

The adapter achieves **50-250x faster** performance than targets through three key optimizations implemented in Week 3.

### 1. Lazy Loading Strategy

**Problem**: Loading all workflow YAML files during initialization is slow and memory-intensive.

**Solution**: Register workflow metadata only; load YAML on first access.

**Implementation**: `workflow-registry.ts:86-103, 173-199`

```typescript
// Registration: Store path + metadata (no YAML parsing)
register(workflow: Omit<WorkflowDef, 'yaml'>): void {
  const entry: WorkflowEntry = {
    module: workflow.module,
    name: workflow.name,
    path: workflow.path,
    yaml: undefined  // Lazy-loaded later
  };
  this.workflows.set(key, entry);
}

// First Access: Load YAML via loader function
async get(module: string, name: string): Promise<WorkflowDef> {
  if (!entry.yaml && this.loader) {
    entry.yaml = await this.loader(entry.path);  // Parse on demand
    this.buildIndexes(key, entry.yaml);  // Build indexes now
  }
  return entry as WorkflowDef;
}
```

**Impact**:
- **Initialization**: 30ms (was 200ms+) - **6-7x faster**
- **Memory**: Only metadata in RAM until accessed
- **Scalability**: O(1) initialization regardless of workflow count

**Benchmark**: `tests/benchmarks/performance.bench.ts:32-42`

---

### 2. LRU Caching Mechanism

**Problem**: Repeated agent lookups cause unnecessary map traversals.

**Solution**: Maintain a 50-entry LRU cache for hot-path agent access.

**Implementation**: `agent-registry.ts:79-81, 438-454, 478-499`

```typescript
private readonly lruCache: Map<string, AgentDef> = new Map();
private readonly lruCacheMaxSize = 50;

// Update LRU: Move to end (most recent), evict oldest if full
private updateLruCache(key: string, agent: AgentDef): void {
  if (this.lruCache.has(key)) {
    this.lruCache.delete(key);  // Remove to re-insert at end
  }
  this.lruCache.set(key, agent);  // Insert at end (most recent)

  // Evict oldest (first entry) if over size
  if (this.lruCache.size > this.lruCacheMaxSize) {
    const firstKey = this.lruCache.keys().next().value;
    this.lruCache.delete(firstKey);
  }
}

// Lookup: Check LRU first, fallback to main cache
getAgent(module: string, agentName: string): AgentDef | undefined {
  const key = `${module}/${agentName}`;

  // Cache hit: Move to end and return
  if (this.lruCache.has(key)) {
    const cached = this.lruCache.get(key)!;
    this.lruCache.delete(key);
    this.lruCache.set(key, cached);  // Move to end
    return cached;
  }

  // Cache miss: Lookup from main cache, update LRU
  const agentId = this.buildAgentId(module, agentName);
  const agent = this.agentCache.get(agentId);
  if (agent) {
    this.updateLruCache(key, agent);
  }
  return agent;
}
```

**Impact**:
- **Cache Hit**: 0.001ms avg (1000 lookups in 1ms)
- **Cache Miss**: 0.002ms avg (still fast due to Map)
- **Memory**: Bounded to 50 entries (prevents unbounded growth)

**Benchmark**: `tests/benchmarks/performance.bench.ts:94-114`

---

### 3. Indexed Workflow Registry

**Problem**: Searching workflows by track/phase requires iterating all workflows.

**Solution**: Pre-build indexes for track and phase during YAML loading.

**Implementation**: `workflow-registry.ts:61-62, 112-162, 316-355`

```typescript
// Indexes: Fast O(1) lookup by track/phase
private readonly phaseIndex: Map<string, Set<string>> = new Map();
private readonly trackIndex: Map<string, Set<string>> = new Map();

// Build Indexes: Called when YAML is loaded
private buildIndexes(key: string, yaml: WorkflowYAML): void {
  // Index by phase
  if (yaml.phases) {
    for (const phase of yaml.phases) {
      if (!this.phaseIndex.has(phase.name)) {
        this.phaseIndex.set(phase.name, new Set());
      }
      this.phaseIndex.get(phase.name)!.add(key);
    }
  }

  // Index by track
  if (yaml.metadata?.tracks) {
    for (const track of yaml.metadata.tracks) {
      if (!this.trackIndex.has(track)) {
        this.trackIndex.set(track, new Set());
      }
      this.trackIndex.get(track)!.add(key);
    }
  }
}

// Query: Use index for O(1) lookup
async getByTrack(track: string): Promise<WorkflowDef[]> {
  // Ensure indexes are built (lazy-load workflows if needed)
  if (this.trackIndex.size === 0 && this.workflows.size > 0) {
    await this.buildAllIndexes();
  }

  const keys = this.trackIndex.get(track);  // O(1) lookup
  if (!keys) return [];

  const entries = Array.from(keys).map(key => this.workflows.get(key)!);
  return await this.ensureYamlLoaded(entries);  // Lazy-load YAMLs
}
```

**Impact**:
- **Track Search**: 0.07ms avg (100 searches in 7ms)
- **Phase Search**: 0.02ms avg (100 searches in 2ms)
- **Complexity**: O(1) indexed lookup vs O(n) iteration

**Benchmark**: `tests/benchmarks/performance.bench.ts:148-183`

---

### Performance Summary

| Optimization | Technique | Complexity | Impact |
|-------------|-----------|------------|--------|
| **Lazy Loading** | Defer YAML parsing until first access | O(1) init | 6-7x faster init |
| **LRU Cache** | Bounded cache with MRU eviction | O(1) lookup | 50-100x faster lookups |
| **Indexing** | Pre-built track/phase indexes | O(1) search | 71-500x faster searches |

**Overall**: All performance targets exceeded by **50-250x**

**Documentation**: `/home/omar/bmad_mad_claude_code_plugin/docs/PERFORMANCE.md`

---

## Testing Strategy

### Test Organization

```
tests/
├── adapters/bmad/           # Unit tests (isolated component testing)
│   ├── adapter.test.ts      # BMADAdapter methods
│   ├── agent-registry.test.ts  # Agent caching, lookup, customization
│   ├── workflow-registry.test.ts  # Lazy loading, indexing
│   ├── manifest-loader.test.ts  # YAML parsing, validation
│   ├── workflow-discovery.test.ts  # File scanning
│   ├── menu-item-parser.test.ts  # MenuItem kind inference
│   └── customization-merge.test.ts  # Agent customization logic
│
├── integration/             # Integration tests (multi-component flows)
│   ├── bmad-adapter.integration.test.ts  # Full initialization + queries
│   └── performance.test.ts  # Performance validation (< 50ms targets)
│
├── benchmarks/              # Performance benchmarks (detailed timing)
│   └── performance.bench.ts  # Comprehensive performance suite
│
└── fixtures/                # Test data
    └── test-bmad/           # Minimal BMAD repository
        ├── src/modules/bmm/
        │   ├── agents/      # 5 test agents
        │   └── workflows/   # 4 test workflows
        └── src/modules/cmpl/
            └── ...
```

### Unit Tests

**Scope**: Test individual components in isolation

**Examples**:
- **Agent Registry**: `tests/adapters/bmad/agent-registry.test.ts`
  - Agent registration with customization
  - LRU cache behavior
  - Role/module lookups
  - Fuzzy search

- **Workflow Registry**: `tests/adapters/bmad/workflow-registry.test.ts`
  - Lazy YAML loading
  - Index building (track/phase)
  - Multi-criteria search
  - Cache invalidation

- **Manifest Loader**: `tests/adapters/bmad/manifest-loader.test.ts`
  - YAML parsing (valid/invalid)
  - Type guard validation
  - Error handling (file not found, parse errors)

**Approach**: Mock dependencies, test edge cases, validate error handling

---

### Integration Tests

**Scope**: Test multi-component flows with real file I/O

**Example**: `tests/integration/bmad-adapter.integration.test.ts`

```typescript
describe('BMADAdapter Integration', () => {
  it('should initialize and discover all agents/workflows', async () => {
    const adapter = new BMADAdapter({ rootPath: TEST_BMAD_ROOT });
    await adapter.initialize();

    const stats = adapter.getStats();
    expect(stats.registryStats.totalAgents).toBe(5);
    expect(stats.workflowStats.totalWorkflows).toBe(4);
  });

  it('should select track and find workflows', async () => {
    const track = await adapter.selectTrack({
      requiresCompliance: true,
      complexity: 8
    });

    expect(track.id).toBe('enterprise');

    const workflows = await adapter.getWorkflowsForTrack('enterprise');
    expect(workflows.length).toBeGreaterThan(0);
  });
});
```

**Fixtures**: `/home/omar/bmad_mad_claude_code_plugin/tests/fixtures/test-bmad/`
- 5 agents: pm, architect, dev, security-engineer, compliance-officer
- 4 workflows: prd, arch, tech-spec, compliance-check

---

### Performance Tests

**Scope**: Validate performance targets with realistic workloads

**Test Types**:

1. **Integration Performance** (`tests/integration/performance.test.ts`):
   - Initialization: < 2s for 5 agents + 4 workflows
   - Workflow search: < 50ms average
   - Track selection: < 50ms average

2. **Detailed Benchmarks** (`tests/benchmarks/performance.bench.ts`):
   - 1000 agent lookups: < 100ms
   - 1000 cached agent lookups: < 50ms
   - 100 track searches: < 500ms
   - 100 phase searches: < 500ms
   - Concurrent operations: 20 parallel searches
   - End-to-end flow: < 3s

**Execution**:
```bash
npm run test        # All tests
npm run bench       # Performance benchmarks only
```

**Results**: See `docs/PERFORMANCE.md` for detailed benchmark results

---

### Test Coverage

**Current Coverage** (estimated):
- **Unit Tests**: ~85% code coverage
- **Integration Tests**: Core flows covered
- **Performance Tests**: All critical paths benchmarked

**Untested Areas**:
- Error recovery paths (partial YAML parsing)
- Edge cases (empty repositories, malformed YAMLs)
- Concurrency stress tests (1000+ parallel operations)

---

## Design Decisions

### 1. Why Lazy Loading?

**Problem**: Loading all workflow YAML files upfront is slow and wasteful.

**Constraints**:
- BMAD installations can have 100+ workflows
- Most queries access only 2-5 workflows
- Initialization time must be < 2s

**Considered Approaches**:

| Approach | Pros | Cons | Decision |
|----------|------|------|----------|
| **Eager Loading** | Simple, all data ready | Slow init, high memory | ❌ Rejected |
| **Lazy Loading** | Fast init, low memory | Complexity, cache management | ✅ **Chosen** |
| **Hybrid (preload common)** | Balance speed/memory | Hard to predict "common" | ❌ Over-engineered |

**Implementation**:
- Register metadata (module, name, path) during initialization
- Load YAML only on first `get()` or `search()` call
- Cache loaded YAML for subsequent access
- Build indexes after YAML load

**Trade-offs**:
- ✅ **Faster init**: 30ms vs 200ms+ (6-7x improvement)
- ✅ **Lower memory**: Only metadata until accessed
- ⚠️ **Complexity**: Separate entry storage vs full def
- ⚠️ **Latency**: First access slightly slower (YAML parse)

**Reference**: `workflow-registry.ts:86-103, 173-199`

---

### 2. Why LRU Cache?

**Problem**: Repeated agent lookups cause unnecessary map traversals.

**Constraints**:
- Hot-path agents (pm, dev) accessed 100+ times
- Cold-path agents (compliance-officer) accessed rarely
- Memory should be bounded

**Considered Approaches**:

| Approach | Pros | Cons | Decision |
|----------|------|------|----------|
| **No Cache** | Simple | Slow repeated lookups | ❌ Rejected |
| **Unbounded Cache** | Fast | Unbounded memory growth | ❌ Risky |
| **LRU Cache (50 entries)** | Fast + bounded | Eviction complexity | ✅ **Chosen** |
| **TTL Cache** | Auto-expire | Time-based invalidation complex | ❌ Unnecessary |

**Implementation**:
- Map insertion order = LRU order (Map iterates in insertion order)
- Cache hit: Delete + re-insert to move to end (most recent)
- Cache full: Evict first entry (oldest/least recently used)
- Max size: 50 entries (sufficient for typical usage)

**Trade-offs**:
- ✅ **Fast lookups**: 0.001ms for cache hits
- ✅ **Bounded memory**: Max 50 agents cached
- ✅ **Simple eviction**: Map iteration order = LRU order
- ⚠️ **Eviction cost**: O(1) delete + O(1) insert

**Reference**: `agent-registry.ts:79-81, 438-454, 478-499`

**Benchmark**: 1000 cached lookups in 1ms (0.001ms avg)

---

### 3. YAML Schema Validation Approach

**Problem**: BMAD YAML files must match strict schemas, but runtime validation is needed.

**Constraints**:
- No code generation allowed (pure runtime validation)
- Type safety required (TypeScript interfaces)
- YAML doesn't have `kind` discriminator (must infer from handlers)

**Considered Approaches**:

| Approach | Pros | Cons | Decision |
|----------|------|------|----------|
| **Zod/Yup Schema** | Auto-validation | Large dependency, overkill | ❌ Rejected |
| **JSON Schema** | Standard | Code generation needed | ❌ Rejected |
| **Type Guards** | Lightweight, TS-native | Manual implementation | ✅ **Chosen** |
| **No Validation** | Simple | Unsafe at runtime | ❌ Unsafe |

**Implementation**:
- **Type Guards**: `isAgentYAML`, `isWorkflowYAML`, `isCustomizeYAML` (lines 782-866)
- **Nested Validation**: Check required fields at each level (lines 792-824)
- **Menu Parsing**: Infer `kind` from handler presence (lines 965-1052)
- **Error Types**: Typed errors (SchemaError, ParseError) for precise error reporting

**Trade-offs**:
- ✅ **Type Safety**: Runtime validation matches TypeScript types
- ✅ **Lightweight**: No external validation library
- ✅ **Precise Errors**: Field-level error reporting
- ⚠️ **Manual Maintenance**: Type guards must stay in sync with types
- ⚠️ **Verbose**: Nested field checking code

**Reference**: `types.ts:782-866, 965-1052`

---

### 4. Why 3-Track Adaptive System?

**Problem**: Tasks vary wildly in complexity—one-size-fits-all workflows are inefficient.

**BMAD Philosophy**: Right-size governance to task characteristics

**Track Design**:

| Track | Criteria | Workflows | Agents | Use Case |
|-------|----------|-----------|--------|----------|
| **Quick Flow** | < 100 LOC, complexity ≤ 3, no compliance | tech-spec | dev | Bug fixes, minor features |
| **Method** | 100-1000 LOC, complexity 4-7 | prd, tech-spec | pm, architect, dev | Standard product development |
| **Enterprise** | Compliance OR complexity ≥ 8 | prd, arch, security-review | pm, architect, security-engineer | Mission-critical, regulated |

**Implementation**: `adapter.ts:415-498`

**Decision Logic**:
1. **Check compliance**: Keywords (security, GDPR, HIPAA) or explicit flag → Enterprise
2. **Check complexity**: ≥ 8 (from git diff or manual) → Enterprise
3. **Check size**: < 100 LOC AND complexity ≤ 3 → Quick Flow
4. **Default**: Method

**Trade-offs**:
- ✅ **Efficiency**: Quick tasks skip unnecessary governance
- ✅ **Safety**: Critical tasks get full rigor
- ✅ **Flexibility**: Manual override via complexity parameter
- ⚠️ **Calibration**: Complexity thresholds may need tuning

**Reference**: `adapter.ts:415-498, 678-742`

---

### 5. Why Not Implement Workflow Execution Yet?

**Current Scope**: Phase 1-2 (Discovery, Track Selection, Workflow Routing)

**Not Implemented**: Phase 3 (Execution Engine, Prompt Generation)

**Rationale**:
- **Complexity**: Execution requires prompt templating, context injection, error recovery
- **Dependencies**: Needs MAD framework integration (not yet complete)
- **Incremental Delivery**: Ship working discovery/routing first, add execution later
- **Testing**: Current architecture testable without full execution

**Stubs**:
- `planExecution()`: Throws `NotImplementedError` (lines 506-516)
- `executeWorkflow()`: Throws `NotImplementedError` (lines 524-530)

**Future Work**: See Phase 3 plan in `docs/planning/` (not yet created)

**Reference**: `adapter.ts:506-530`, `types.ts:757-773`

---

## API Reference

### BMADAdapter

**Constructor**:
```typescript
new BMADAdapter(options: BMADAdapterOptions)
```

**Options**:
```typescript
interface BMADAdapterOptions {
  rootPath: string;            // BMAD installation root
  debug?: boolean;             // Enable debug logging
  manifestLoader?: ManifestLoader;  // Custom loader
  agentRegistry?: AgentRegistry;    // Custom registry
}
```

**Methods**:

#### `async initialize(timeoutMs?: number): Promise<void>`
Initialize adapter (discover agents/workflows, build indexes)
- **Thread-safe**: Concurrent calls wait for same initialization
- **Timeout**: Default 30s, throws `BMADError` on timeout
- **Errors**: `BMADError` (initialization failed), `SchemaError` (validation failed)

#### `async selectTrack(criteria: TrackCriteria): Promise<TrackSelection>`
Select track based on task characteristics
- **Criteria**: `estimatedLOC`, `requiresCompliance`, `complexity`, `gitDiff`, `repoContext`
- **Returns**: `{ id, rationale, recommendedWorkflows, agents }`

#### `async getWorkflowsForTrack(track: string): Promise<WorkflowDef[]>`
Get all workflows tagged with track
- **Lazy Loading**: Loads YAML on first access
- **Returns**: Array of workflow definitions

#### `async getWorkflowsForPhase(phase: string): Promise<WorkflowDef[]>`
Get all workflows containing phase
- **Indexed**: Uses phase index for O(1) lookup

#### `async searchWorkflows(criteria: SearchCriteria): Promise<WorkflowDef[]>`
Search workflows by multiple criteria
- **Criteria**: `phase`, `track`, `module`, `namePattern`
- **Optimized**: Uses smallest indexed result set first

#### `getRegistry(): AgentRegistry`
Get agent registry for direct agent access

#### `getWorkflowRegistry(): WorkflowRegistry`
Get workflow registry for direct workflow access

#### `getStats(): AdapterStats`
Get statistics (agents, workflows, initialization status)

---

### AgentRegistry

**Constructor**:
```typescript
new AgentRegistry(options: AgentRegistryOptions)
```

**Options**:
```typescript
interface AgentRegistryOptions {
  rootPath: string;
  manifestLoader?: ManifestLoader;
  enableCache?: boolean;        // Default: true
  autoLoadCustomize?: boolean;  // Default: true
}
```

**Methods**:

#### `async registerAgent(module: string, agentName: string): Promise<AgentDef>`
Load, validate, and register agent
- **Customization**: Auto-applies customize YAML if exists
- **Caching**: Stores in agentCache and indexes
- **Errors**: `FileNotFoundError`, `SchemaError`, `ParseError`

#### `findByRole(role: string): AgentDef`
Find agent by exact role match
- **Indexed**: O(1) lookup
- **Errors**: `AgentNotFoundError` if not found

#### `getAgent(module: string, agentName: string): AgentDef | undefined`
Get agent with LRU caching
- **LRU Cache**: Checks 50-entry cache first
- **Returns**: AgentDef or undefined

#### `search(query: string, limit?: number): AgentLookupResult[]`
Fuzzy search agents by role/title/name
- **Scoring**: Exact match (1.0), contains match (0.8-0.9)
- **Returns**: Sorted by confidence

---

### WorkflowRegistry

**Constructor**:
```typescript
new WorkflowRegistry(options?: { loader?: WorkflowLoader })
```

**Methods**:

#### `register(workflow: WorkflowDef | Omit<WorkflowDef, 'yaml'>): void`
Register workflow (with or without YAML)
- **Lazy Loading**: If YAML not provided, loads on first access
- **Indexing**: Builds phase/track indexes when YAML available

#### `async get(module: string, name: string): Promise<WorkflowDef | undefined>`
Get workflow by module and name
- **Lazy Loading**: Loads YAML if not loaded yet
- **Returns**: WorkflowDef or undefined

#### `async getByTrack(track: string): Promise<WorkflowDef[]>`
Get workflows by track (indexed lookup)

#### `async getByPhase(phase: string): Promise<WorkflowDef[]>`
Get workflows by phase (indexed lookup)

#### `async search(criteria: SearchCriteria): Promise<WorkflowDef[]>`
Search workflows by multiple criteria
- **Optimized**: Uses smallest indexed result set
- **Filters**: AND logic for all criteria

---

### ManifestLoader

**Constructor**:
```typescript
new ManifestLoader(options: ManifestLoaderOptions)
```

**Options**:
```typescript
interface ManifestLoaderOptions {
  rootPath: string;
  strict?: boolean;           // Default: true
  yamlOptions?: yaml.LoadOptions;
}
```

**Methods**:

#### `async loadAgent(filePath: string): Promise<ManifestLoadResult<AgentYAML>>`
Load and validate agent YAML
- **Validation**: Type guard + menu parsing
- **Returns**: `{ data, filePath, rawContent, loadedAt }`

#### `async loadWorkflow(filePath: string): Promise<ManifestLoadResult<WorkflowYAML>>`
Load and validate workflow YAML

#### `async loadCustomize(filePath: string): Promise<ManifestLoadResult<CustomizeYAML>>`
Load and validate customization YAML

#### `async fileExists(filePath: string): Promise<boolean>`
Check if file exists and is readable

---

## File Reference

| File | Lines | Description |
|------|-------|-------------|
| `src/adapters/bmad/adapter.ts` | 765 | Main adapter, track selection, initialization |
| `src/adapters/bmad/agent-registry.ts` | 500 | Agent caching, lookup, customization |
| `src/adapters/bmad/workflow-registry.ts` | 463 | Workflow lazy loading, indexing |
| `src/adapters/bmad/manifest-loader.ts` | 319 | YAML parsing, validation |
| `src/adapters/bmad/workflow-discovery.ts` | 119 | File scanning, path resolution |
| `src/adapters/bmad/types.ts` | 1129 | Type definitions, guards, errors |
| `tests/benchmarks/performance.bench.ts` | 405 | Performance benchmarks |
| `tests/integration/bmad-adapter.integration.test.ts` | - | Integration tests |
| `docs/PERFORMANCE.md` | 349 | Performance analysis |

---

## Version History

| Version | Date | Changes |
|---------|------|---------|
| 1.0 | 2024-11-17 | Initial architecture documentation |

---

**Maintainer**: BMAD/MAD Integration Team
**Last Updated**: 2024-11-17
**Status**: Current (v0.7.0)
