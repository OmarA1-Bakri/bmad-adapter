# Week 2 Work Plan - BMAD Adapter Core Implementation

**Created**: 2025-11-12
**Status**: Ready to Execute
**Based On**: 4_WEEK_PLAN_OVERVIEW.md
**Prerequisites**: Week 2 Day 1 COMPLETE ✅ (Score: A 92/100)

---

## Current State (Week 2 Day 1 Complete)

### ✅ What We Have
- **BMADAdapter.initialize()**: Fully implemented with:
  - Agent discovery (scans `src/modules/[module]/agents/*.agent.yaml`)
  - Kebab-case validation for agent filenames
  - Timeout protection (30s default, configurable)
  - Concurrent initialization safety (mutex pattern)
  - Graceful partial failure handling
  - Memory leak prevention (setTimeout cleanup)

- **BMADAdapter.selectTrack()**: Fully implemented with:
  - 3-track adaptive system (Quick Flow, Method, Enterprise)
  - LOC-based selection (< 100 = Quick Flow, ≥ 8 complexity = Enterprise)
  - Compliance triggers
  - Default value handling
  - 32 comprehensive tests

- **Test Coverage**:
  - 140 tests passing (41 new tests added in Day 1)
  - 93.63% coverage on adapter.ts
  - 68.83% overall coverage
  - All quality gates passing

- **Work-Critic Certification**: Grade A (92/100) - READY FOR WEEK 2 DAY 2

---

## Week 2 Remaining Work (Days 2-5)

### Day 2: Workflow Discovery Implementation (4-8 hours)

**Goal**: Enable adapter to discover and load BMAD workflow YAML files during initialization

#### Tasks

##### 1. Create WorkflowDiscovery Class
**File**: `src/adapters/bmad/workflow-discovery.ts`

**Implementation**:
```typescript
export interface WorkflowDiscoveryOptions {
  rootPath: string;
  debug?: boolean;
}

export class WorkflowDiscovery {
  private readonly rootPath: string;
  private readonly debug: boolean;

  constructor(options: WorkflowDiscoveryOptions) {
    this.rootPath = options.rootPath;
    this.debug = options.debug || false;
  }

  /**
   * Discover all workflow YAML files
   *
   * Scans: {rootPath}/src/modules/[module]/workflows/**\/*.workflow.yaml
   *
   * @returns Array of discovered workflow metadata
   */
  async discoverWorkflows(): Promise<Array<{
    module: string;
    workflowName: string;
    filePath: string;
  }>> {
    const { promises: fs } = await import('fs');
    const path = await import('path');
    const discovered: Array<{ module: string; workflowName: string; filePath: string }> = [];

    const modulesPath = path.join(this.rootPath, 'src', 'modules');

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
      const workflowsPath = path.join(modulesPath, moduleName, 'workflows');

      // Recursively scan workflows directory
      const workflows = await this.scanWorkflowDirectory(workflowsPath, moduleName);
      discovered.push(...workflows);
    }

    return discovered;
  }

  /**
   * Recursively scan workflow directory for .workflow.yaml files
   */
  private async scanWorkflowDirectory(
    dirPath: string,
    moduleName: string
  ): Promise<Array<{ module: string; workflowName: string; filePath: string }>> {
    const { promises: fs } = await import('fs');
    const path = await import('path');
    const discovered: Array<{ module: string; workflowName: string; filePath: string }> = [];

    // Check if directory exists
    const dirExists = await fs.access(dirPath).then(() => true).catch(() => false);
    if (!dirExists) {
      return discovered;
    }

    // Read directory entries
    const entries = await fs.readdir(dirPath, { withFileTypes: true });

    for (const entry of entries) {
      const entryPath = path.join(dirPath, entry.name);

      if (entry.isDirectory()) {
        // Recursively scan subdirectories
        const subWorkflows = await this.scanWorkflowDirectory(entryPath, moduleName);
        discovered.push(...subWorkflows);
      } else if (entry.isFile() && entry.name.endsWith('.workflow.yaml')) {
        // Extract workflow name from filename
        const workflowName = entry.name.replace(/\.workflow\.yaml$/, '');

        // Validate workflow name (kebab-case)
        if (!/^[a-z][a-z0-9-]*$/.test(workflowName)) {
          this.log(`Skipping invalid workflow filename: ${entry.name} (must be kebab-case)`);
          continue;
        }

        discovered.push({
          module: moduleName,
          workflowName,
          filePath: entryPath
        });
      }
    }

    return discovered;
  }

  private log(message: string): void {
    if (this.debug) {
      console.log(`[WorkflowDiscovery] ${message}`);
    }
  }
}
```

##### 2. Create Initial WorkflowRegistry Class
**File**: `src/adapters/bmad/workflow-registry.ts`

**Implementation**:
```typescript
import { WorkflowYAML } from './types.js';

export interface WorkflowDef {
  module: string;
  name: string;
  path: string;
  yaml: WorkflowYAML;
}

export class WorkflowRegistry {
  private readonly workflows: Map<string, WorkflowDef> = new Map();

  /**
   * Register a workflow
   *
   * @param workflow - Workflow definition to register
   */
  register(workflow: WorkflowDef): void {
    const key = this.makeKey(workflow.module, workflow.name);
    this.workflows.set(key, workflow);
  }

  /**
   * Get workflow by module and name
   *
   * @param module - Module name
   * @param name - Workflow name
   * @returns Workflow definition or undefined
   */
  get(module: string, name: string): WorkflowDef | undefined {
    const key = this.makeKey(module, name);
    return this.workflows.get(key);
  }

  /**
   * Get all workflows for a module
   *
   * @param module - Module name
   * @returns Array of workflow definitions
   */
  getByModule(module: string): WorkflowDef[] {
    return Array.from(this.workflows.values()).filter(w => w.module === module);
  }

  /**
   * Get all workflows
   *
   * @returns Array of all workflow definitions
   */
  getAll(): WorkflowDef[] {
    return Array.from(this.workflows.values());
  }

  /**
   * Check if workflow exists
   *
   * @param module - Module name
   * @param name - Workflow name
   * @returns True if workflow exists
   */
  has(module: string, name: string): boolean {
    const key = this.makeKey(module, name);
    return this.workflows.has(key);
  }

  /**
   * Get registry statistics
   */
  getStats(): {
    totalWorkflows: number;
    moduleCount: number;
    workflowsByModule: Record<string, number>;
  } {
    const modules = new Set<string>();
    const workflowsByModule: Record<string, number> = {};

    for (const workflow of this.workflows.values()) {
      modules.add(workflow.module);
      workflowsByModule[workflow.module] = (workflowsByModule[workflow.module] || 0) + 1;
    }

    return {
      totalWorkflows: this.workflows.size,
      moduleCount: modules.size,
      workflowsByModule
    };
  }

  private makeKey(module: string, name: string): string {
    return `${module}/${name}`;
  }
}
```

##### 3. Integrate into BMADAdapter.initialize()
**File**: `src/adapters/bmad/adapter.ts`

**Changes**:
```typescript
import { WorkflowDiscovery } from './workflow-discovery.js';
import { WorkflowRegistry } from './workflow-registry.js';

export class BMADAdapter {
  // ... existing fields ...
  private readonly workflowRegistry: WorkflowRegistry;

  constructor(options: BMADAdapterOptions) {
    // ... existing initialization ...
    this.workflowRegistry = new WorkflowRegistry();
  }

  private async doInitialize(): Promise<void> {
    this.log('Starting initialization...');

    try {
      // Discover and register all agents (EXISTING)
      const agentPaths = await this.discoverAgents();
      this.log(`Discovered ${agentPaths.length} agents`);
      await this.batchRegisterAgents(agentPaths);
      this.log('All agents registered successfully');

      // NEW: Discover and register all workflows
      const workflowDiscovery = new WorkflowDiscovery({
        rootPath: this.rootPath,
        debug: this.debug
      });
      const workflows = await workflowDiscovery.discoverWorkflows();
      this.log(`Discovered ${workflows.length} workflows`);
      await this.batchRegisterWorkflows(workflows);
      this.log('All workflows registered successfully');

      // Mark as initialized
      this.initialized = true;
      this.log('Initialization complete');
    } catch (error) {
      // ... existing error handling ...
    }
  }

  /**
   * Register multiple workflows in batch
   */
  private async batchRegisterWorkflows(
    workflows: Array<{ module: string; workflowName: string; filePath: string }>
  ): Promise<void> {
    let registered = 0;
    let failed = 0;

    for (const workflow of workflows) {
      try {
        // Load workflow YAML
        const result = await this.loader.loadWorkflow(workflow.filePath);

        // Register in registry
        this.workflowRegistry.register({
          module: workflow.module,
          name: workflow.workflowName,
          path: workflow.filePath,
          yaml: result.data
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

    // Allow partial failures (at least some workflows must register)
    if (registered === 0 && workflows.length > 0) {
      throw new BMADError(
        'All workflow registrations failed',
        'WORKFLOW_REGISTRATION_FAILED'
      );
    }
  }

  /**
   * Get workflow registry
   */
  getWorkflowRegistry(): WorkflowRegistry {
    return this.workflowRegistry;
  }
}
```

##### 4. Comprehensive Tests
**File**: `tests/adapters/bmad/workflow-discovery.test.ts`

**Test Cases** (minimum 15 tests):
- Discovery finds workflows in single module
- Discovery finds workflows in multiple modules
- Discovery handles nested workflow directories
- Discovery validates kebab-case filenames
- Discovery skips invalid filenames
- Discovery handles missing workflows directory
- Discovery handles missing modules directory
- Registry stores and retrieves workflows
- Registry supports getByModule()
- Registry supports getAll()
- Registry supports has()
- Registry returns correct stats
- Integration: initialize() discovers workflows
- Integration: partial workflow failure doesn't break initialize()
- Integration: concurrent workflow registration is safe

**Success Criteria**:
- ✅ WorkflowDiscovery class implemented and tested
- ✅ WorkflowRegistry class implemented and tested
- ✅ initialize() successfully discovers workflows
- ✅ Test coverage ≥ 85% on new code
- ✅ All 140 existing tests still pass
- ✅ No regressions in agent discovery

**Estimated Time**: 4-8 hours

---

### Day 3: Enhanced Track Selection (4 hours)

**Goal**: Add keyword detection and git diff complexity analysis to selectTrack()

#### Tasks

##### 1. Add Keyword Extraction
**File**: `src/adapters/bmad/adapter.ts`

**Implementation**:
```typescript
/**
 * Extract keywords from repository context
 */
private extractKeywords(repoContext: RepoContext): string[] {
  const keywords: string[] = [];

  // Extract from languages
  if (repoContext.languages) {
    keywords.push(...repoContext.languages);
  }

  // Extract from frameworks
  if (repoContext.frameworks) {
    keywords.push(...repoContext.frameworks);
  }

  // Extract from project description if available
  if (repoContext.description) {
    const descWords = repoContext.description
      .toLowerCase()
      .split(/\s+/)
      .filter(w => w.length > 3);
    keywords.push(...descWords);
  }

  return keywords;
}
```

##### 2. Add Git Diff Complexity Analysis
**File**: `src/adapters/bmad/adapter.ts`

**Implementation**:
```typescript
/**
 * Analyze git diff for complexity indicators
 *
 * Returns complexity score 1-10 based on:
 * - Lines changed
 * - Files touched
 * - Depth of changes (indentation changes)
 * - Critical file patterns (security, auth, database)
 */
private analyzeDiffComplexity(gitDiff: string): number {
  let complexity = 5; // Base complexity

  // Parse diff stats
  const lines = gitDiff.split('\n');
  let linesChanged = 0;
  let filesChanged = 0;
  let criticalFiles = 0;

  for (const line of lines) {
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
```

##### 3. Enhance selectTrack() Logic
**File**: `src/adapters/bmad/adapter.ts`

**Changes**:
```typescript
async selectTrack(criteria: TrackCriteria): Promise<TrackSelection> {
  this.ensureInitialized();

  const { estimatedLOC = 0, requiresCompliance = false, complexity = 5, repoContext } = criteria;

  // NEW: Keyword detection for Enterprise track
  const keywords = this.extractKeywords(repoContext);
  const complianceKeywords = ['HIPAA', 'GDPR', 'SOC2', 'PCI', 'compliance', 'audit', 'security'];
  const hasComplianceKeywords = keywords.some(k =>
    complianceKeywords.some(ck => k.toLowerCase().includes(ck.toLowerCase()))
  );

  // NEW: Git diff complexity analysis
  let diffComplexity = complexity;
  if (repoContext?.gitDiff) {
    diffComplexity = Math.max(complexity, this.analyzeDiffComplexity(repoContext.gitDiff));
  }

  // Enterprise track triggers (ENHANCED)
  if (requiresCompliance || hasComplianceKeywords || diffComplexity >= 8) {
    return {
      id: 'enterprise',
      rationale: this.buildEnterpriseRationale(requiresCompliance, hasComplianceKeywords, diffComplexity, keywords),
      recommendedWorkflows: ['prd', 'arch', 'security-review', 'compliance-check'],
      agents: ['pm', 'architect', 'security-engineer', 'compliance-officer'],
    };
  }

  // Rest of existing logic...
}

/**
 * Build detailed rationale for Enterprise track selection
 */
private buildEnterpriseRationale(
  requiresCompliance: boolean,
  hasComplianceKeywords: boolean,
  complexity: number,
  keywords: string[]
): string {
  const reasons: string[] = [];

  if (requiresCompliance) {
    reasons.push('Explicit compliance requirement specified');
  }
  if (hasComplianceKeywords) {
    const matchedKeywords = keywords.filter(k =>
      ['HIPAA', 'GDPR', 'SOC2', 'PCI', 'compliance', 'audit', 'security'].some(ck =>
        k.toLowerCase().includes(ck.toLowerCase())
      )
    );
    reasons.push(`Compliance keywords detected: ${matchedKeywords.join(', ')}`);
  }
  if (complexity >= 8) {
    reasons.push(`High complexity detected (${complexity}/10)`);
  }

  return reasons.join('; ') + '. Full governance and security review required.';
}
```

##### 4. Comprehensive Tests
**File**: `tests/adapters/bmad/enhanced-track-selection.test.ts`

**Test Cases** (minimum 20 tests):
- Keyword extraction from languages
- Keyword extraction from frameworks
- Keyword extraction from description
- Compliance keyword detection triggers Enterprise
- Git diff analysis: high LOC (>500)
- Git diff analysis: many files (>10)
- Git diff analysis: critical files (auth, security)
- Git diff complexity overrides manual complexity
- Enterprise rationale includes detected keywords
- Enterprise rationale includes complexity score
- Quick Flow not selected when keywords present
- Method track with moderate git diff complexity
- All existing track selection tests still pass

**Success Criteria**:
- ✅ Keyword extraction working
- ✅ Git diff complexity analysis working
- ✅ Enterprise track triggered by keywords
- ✅ Detailed rationale includes all factors
- ✅ Test coverage ≥ 85% on new code
- ✅ All existing tests still pass

**Estimated Time**: 4 hours

---

### Day 4: Complete WorkflowRegistry with Indexing (4 hours)

**Goal**: Add phase/track indexing and search capabilities to WorkflowRegistry

#### Tasks

##### 1. Add Phase and Track Indexes
**File**: `src/adapters/bmad/workflow-registry.ts`

**Enhancements**:
```typescript
export class WorkflowRegistry {
  private readonly workflows: Map<string, WorkflowDef> = new Map();
  private readonly phaseIndex: Map<string, Set<string>> = new Map(); // NEW
  private readonly trackIndex: Map<string, Set<string>> = new Map(); // NEW

  /**
   * Register a workflow with automatic indexing
   */
  register(workflow: WorkflowDef): void {
    const key = this.makeKey(workflow.module, workflow.name);
    this.workflows.set(key, workflow);

    // NEW: Index by phases
    if (workflow.yaml.phases) {
      for (const phase of workflow.yaml.phases) {
        if (!this.phaseIndex.has(phase.name)) {
          this.phaseIndex.set(phase.name, new Set());
        }
        this.phaseIndex.get(phase.name)!.add(key);
      }
    }

    // NEW: Index by tracks
    if (workflow.yaml.metadata?.tracks) {
      for (const track of workflow.yaml.metadata.tracks) {
        if (!this.trackIndex.has(track)) {
          this.trackIndex.set(track, new Set());
        }
        this.trackIndex.get(track)!.add(key);
      }
    }
  }

  /**
   * Get workflows by phase
   */
  getByPhase(phase: string): WorkflowDef[] {
    const keys = this.phaseIndex.get(phase);
    if (!keys) return [];

    return Array.from(keys)
      .map(key => this.workflows.get(key)!)
      .filter(Boolean);
  }

  /**
   * Get workflows by track
   */
  getByTrack(track: string): WorkflowDef[] {
    const keys = this.trackIndex.get(track);
    if (!keys) return [];

    return Array.from(keys)
      .map(key => this.workflows.get(key)!)
      .filter(Boolean);
  }

  /**
   * Search workflows by criteria
   */
  search(criteria: {
    phase?: string;
    track?: string;
    module?: string;
    namePattern?: RegExp;
  }): WorkflowDef[] {
    let results = this.getAll();

    if (criteria.phase) {
      const phaseWorkflows = this.getByPhase(criteria.phase);
      results = results.filter(w => phaseWorkflows.includes(w));
    }

    if (criteria.track) {
      const trackWorkflows = this.getByTrack(criteria.track);
      results = results.filter(w => trackWorkflows.includes(w));
    }

    if (criteria.module) {
      results = results.filter(w => w.module === criteria.module);
    }

    if (criteria.namePattern) {
      results = results.filter(w => criteria.namePattern!.test(w.name));
    }

    return results;
  }

  /**
   * Get all phases
   */
  getAllPhases(): string[] {
    return Array.from(this.phaseIndex.keys());
  }

  /**
   * Get all tracks
   */
  getAllTracks(): string[] {
    return Array.from(this.trackIndex.keys());
  }
}
```

##### 2. Add WorkflowRegistry to BMADAdapter
**File**: `src/adapters/bmad/adapter.ts`

**Add Public Methods**:
```typescript
/**
 * Get workflows for a specific phase
 */
getWorkflowsForPhase(phase: Phase): WorkflowDef[] {
  this.ensureInitialized();
  return this.workflowRegistry.getByPhase(phase);
}

/**
 * Get workflows for a specific track
 */
getWorkflowsForTrack(track: Track): WorkflowDef[] {
  this.ensureInitialized();
  return this.workflowRegistry.getByTrack(track);
}

/**
 * Search workflows by criteria
 */
searchWorkflows(criteria: {
  phase?: Phase;
  track?: Track;
  module?: string;
  namePattern?: RegExp;
}): WorkflowDef[] {
  this.ensureInitialized();
  return this.workflowRegistry.search(criteria);
}
```

##### 3. Comprehensive Tests
**File**: `tests/adapters/bmad/workflow-registry.test.ts`

**Test Cases** (minimum 25 tests):
- Register workflow creates phase index entries
- Register workflow creates track index entries
- getByPhase() returns correct workflows
- getByTrack() returns correct workflows
- search() with single criterion
- search() with multiple criteria
- search() with namePattern
- getAllPhases() returns all unique phases
- getAllTracks() returns all unique tracks
- Workflow with multiple phases indexed correctly
- Workflow with multiple tracks indexed correctly
- Search with no results returns empty array
- Integration: adapter.getWorkflowsForPhase()
- Integration: adapter.getWorkflowsForTrack()
- Integration: adapter.searchWorkflows()

**Success Criteria**:
- ✅ Phase indexing working
- ✅ Track indexing working
- ✅ Search with multiple criteria working
- ✅ Test coverage ≥ 85% on new code
- ✅ All existing tests still pass

**Estimated Time**: 4 hours

---

### Day 5: Integration Testing with Real BMAD (4 hours)

**Goal**: Test adapter with actual BMAD installation to verify real-world functionality

#### Tasks

##### 1. Set Up Test BMAD Installation
**Directory**: `tests/fixtures/test-bmad/`

**Structure**:
```
tests/fixtures/test-bmad/
├── src/
│   └── modules/
│       ├── bmm/
│       │   ├── agents/
│       │   │   ├── pm.agent.yaml
│       │   │   ├── architect.agent.yaml
│       │   │   └── dev.agent.yaml
│       │   └── workflows/
│       │       ├── prd.workflow.yaml
│       │       └── tech-spec.workflow.yaml
│       └── compliance/
│           ├── agents/
│           │   └── compliance-officer.agent.yaml
│           └── workflows/
│               └── compliance-check.workflow.yaml
```

**Sample Agent YAML** (pm.agent.yaml):
```yaml
name: pm
displayName: Product Manager
role: product-management
capabilities:
  - requirement-gathering
  - stakeholder-communication
  - roadmap-planning
systemPrompt: |
  You are a Product Manager AI agent...
```

**Sample Workflow YAML** (prd.workflow.yaml):
```yaml
id: prd
name: Product Requirements Document
version: 1.0.0
metadata:
  tracks:
    - method
    - enterprise
  estimatedDuration: 4h
phases:
  - name: discovery
    steps:
      - id: gather-requirements
        agent: pm
        prompt: Gather product requirements...
  - name: documentation
    steps:
      - id: write-prd
        agent: pm
        prompt: Write comprehensive PRD...
```

##### 2. Create Integration Tests
**File**: `tests/integration/bmad-adapter.integration.test.ts`

**Test Cases** (minimum 10 tests):
- Load real BMAD installation
- Discover all agents in test installation
- Discover all workflows in test installation
- Verify agent count matches expected
- Verify workflow count matches expected
- Load specific agent by module/name
- Load specific workflow by module/name
- Test selectTrack() with real workflows
- Test getWorkflowsForPhase() with real workflows
- Test getWorkflowsForTrack() with real workflows
- Verify all workflows have valid YAML
- Verify all agents have valid YAML
- Test adapter stats with real data

**Implementation**:
```typescript
describe('BMADAdapter Integration Tests', () => {
  let adapter: BMADAdapter;
  const testBMADPath = path.join(__dirname, '../fixtures/test-bmad');

  beforeAll(async () => {
    adapter = new BMADAdapter({ rootPath: testBMADPath });
    await adapter.initialize();
  });

  it('should discover all agents in test installation', () => {
    const stats = adapter.getRegistry().getStats();
    expect(stats.totalAgents).toBeGreaterThan(0);
    expect(stats.totalAgents).toBe(4); // pm, architect, dev, compliance-officer
  });

  it('should discover all workflows in test installation', () => {
    const stats = adapter.getWorkflowRegistry().getStats();
    expect(stats.totalWorkflows).toBeGreaterThan(0);
    expect(stats.totalWorkflows).toBe(3); // prd, tech-spec, compliance-check
  });

  it('should load specific agent correctly', () => {
    const pm = adapter.getRegistry().getAgent('bmm', 'pm');
    expect(pm).toBeDefined();
    expect(pm?.name).toBe('pm');
    expect(pm?.displayName).toBe('Product Manager');
  });

  it('should load specific workflow correctly', () => {
    const prd = adapter.getWorkflowRegistry().get('bmm', 'prd');
    expect(prd).toBeDefined();
    expect(prd?.yaml.name).toBe('Product Requirements Document');
  });

  it('should get workflows for enterprise track', () => {
    const workflows = adapter.getWorkflowsForTrack('enterprise');
    expect(workflows.length).toBeGreaterThan(0);
    const workflowNames = workflows.map(w => w.name);
    expect(workflowNames).toContain('prd');
    expect(workflowNames).toContain('compliance-check');
  });

  // ... more tests
});
```

##### 3. Performance Testing
**File**: `tests/integration/performance.test.ts`

**Test Cases**:
- Initialize with 100+ agents completes in < 5s
- Initialize with 50+ workflows completes in < 5s
- Workflow search with complex criteria completes in < 100ms
- Agent lookup completes in < 10ms
- Track selection completes in < 50ms

##### 4. Error Handling Tests
**File**: `tests/integration/error-handling.test.ts`

**Test Cases**:
- Handle invalid agent YAML gracefully
- Handle invalid workflow YAML gracefully
- Handle missing modules directory
- Handle permission errors
- Handle circular dependencies in workflows
- Provide clear error messages

**Success Criteria**:
- ✅ All integration tests passing
- ✅ Real BMAD installation loads successfully
- ✅ Performance benchmarks met
- ✅ Error handling comprehensive
- ✅ All quality gates passing
- ✅ Total test count ≥ 180

**Estimated Time**: 4 hours

---

## Overall Week 2 Success Criteria

### Functionality
- ✅ BMADAdapter.initialize() discovers both agents AND workflows
- ✅ WorkflowRegistry supports phase/track indexing and search
- ✅ selectTrack() uses keyword detection and git diff analysis
- ✅ All public APIs tested with real BMAD installation
- ✅ Performance meets benchmarks (< 5s init, < 100ms search)

### Code Quality
- ✅ Test coverage ≥ 85% on all new code
- ✅ Zero linting errors
- ✅ Zero build errors
- ✅ Total test count ≥ 180 (from current 140)
- ✅ All quality gates passing

### Documentation
- ✅ All public methods have JSDoc
- ✅ Implementation matches 4_WEEK_PLAN_OVERVIEW.md
- ✅ Integration test README explaining test BMAD setup
- ✅ WEEK_2_COMPLETE.md documenting all deliverables

### Work-Critic Grade Target
- **Target**: A- to A (85-95/100)
- **Minimum**: B+ (82/100)

---

## Execution Strategy

### Recommended Approach

1. **Day 2 Focus**: Get workflow discovery working end-to-end
   - Start with WorkflowDiscovery class
   - Add basic WorkflowRegistry
   - Integrate into initialize()
   - Write comprehensive tests
   - **Checkpoint**: Run work-critic review

2. **Day 3 Focus**: Enhance track selection intelligence
   - Add keyword extraction
   - Add git diff analysis
   - Enhance selectTrack() logic
   - Write comprehensive tests
   - **Checkpoint**: Run work-critic review

3. **Day 4 Focus**: Complete workflow indexing and search
   - Add phase/track indexes
   - Add search functionality
   - Expose through adapter APIs
   - Write comprehensive tests
   - **Checkpoint**: Run work-critic review

4. **Day 5 Focus**: Integration and validation
   - Set up test BMAD installation
   - Write integration tests
   - Performance testing
   - Error handling validation
   - **Final Checkpoint**: Comprehensive work-critic review

### Quality Gates (Run After Each Day)

```bash
# Build
npm run clean && npm run build

# Tests
npm test

# Coverage
npm run test:coverage

# Lint
npm run lint

# Work-Critic Review
# Use work-critic agent for daily reviews
```

---

## Risk Mitigation

### Potential Risks

1. **Workflow YAML Parsing Complexity**
   - **Risk**: Complex nested YAML structures
   - **Mitigation**: Use existing ManifestLoader, comprehensive validation

2. **Performance with Large Installations**
   - **Risk**: Slow initialization with 100+ workflows
   - **Mitigation**: Add caching, lazy loading, performance tests

3. **Git Diff Analysis Edge Cases**
   - **Risk**: Unusual diff formats breaking parser
   - **Mitigation**: Defensive parsing, fallback to manual complexity

4. **Test BMAD Setup Complexity**
   - **Risk**: Time-consuming to create realistic test data
   - **Mitigation**: Start minimal, expand as needed

### Contingency Plans

- **If Day 2 runs long**: Simplify WorkflowRegistry (skip indexing, do in Day 4)
- **If Day 3 runs long**: Skip git diff analysis, keep keyword detection only
- **If Day 4 runs long**: Skip search, implement basic phase/track getters only
- **If Day 5 runs long**: Reduce integration test scope, focus on critical paths

---

## Deliverables Checklist

### Code Files (New)
- [ ] `src/adapters/bmad/workflow-discovery.ts`
- [ ] `src/adapters/bmad/workflow-registry.ts`
- [ ] `tests/adapters/bmad/workflow-discovery.test.ts`
- [ ] `tests/adapters/bmad/workflow-registry.test.ts`
- [ ] `tests/adapters/bmad/enhanced-track-selection.test.ts`
- [ ] `tests/integration/bmad-adapter.integration.test.ts`
- [ ] `tests/integration/performance.test.ts`
- [ ] `tests/integration/error-handling.test.ts`
- [ ] `tests/fixtures/test-bmad/` (directory structure)

### Code Files (Modified)
- [ ] `src/adapters/bmad/adapter.ts` (workflow integration, enhanced selectTrack)
- [ ] `src/adapters/bmad/index.ts` (export new classes)
- [ ] `src/adapters/bmad/types.ts` (new types if needed)

### Documentation
- [ ] `WEEK_2_COMPLETE.md` (comprehensive completion report)
- [ ] `tests/fixtures/test-bmad/README.md` (test setup explanation)
- [ ] Updated JSDoc in all new/modified files

### Quality Assurance
- [ ] All tests passing (≥180 total)
- [ ] Coverage ≥85% on new code
- [ ] Zero build errors
- [ ] Zero lint warnings
- [ ] Work-critic grade ≥B+ (82/100)

---

## Time Estimates

| Day | Task | Estimate | Running Total |
|-----|------|----------|---------------|
| 2 | Workflow Discovery Implementation | 4-8 hours | 4-8 hours |
| 3 | Enhanced Track Selection | 4 hours | 8-12 hours |
| 4 | Complete WorkflowRegistry | 4 hours | 12-16 hours |
| 5 | Integration Testing | 4 hours | 16-20 hours |
| **Total** | | **16-20 hours** | |

**Buffer**: 4 hours (20% contingency)
**Week 2 Total**: 20-24 hours

---

## Ready to Execute

**Prerequisites**: ✅ All met
- Week 2 Day 1 complete and certified (A 92/100)
- 140 tests passing, 93.63% coverage on adapter.ts
- All quality gates passing
- Work-critic certification received

**Next Step**: Begin Week 2 Day 2 - Workflow Discovery Implementation

**Confidence Level**: VERY HIGH

This plan is comprehensive, realistic, and builds incrementally on our solid Week 2 Day 1 foundation.

---

**End of Week 2 Work Plan**
