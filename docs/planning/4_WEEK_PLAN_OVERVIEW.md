# 4-Week Plan: BMAD Adapter Completion
**Status**: Phase 1 at 60% → Target 100%
**Duration**: 4 weeks (80 hours total)
**Start**: Ready to begin
**Goal**: Production-ready BMAD adapter with 90% test coverage

---

## Executive Summary

### Current State (Week 0)
- ✅ **Type System**: 9.6/10 safety, 920 lines, production-ready
- 🟡 **ManifestLoader**: 70% complete, 280 lines
- 🟡 **AgentRegistry**: 75% complete, 360 lines (has CRITICAL bug)
- 🟡 **BMADAdapter**: 30% complete, 360 lines (3 CRITICAL stubs)
- ❌ **Tests**: 0% coverage (promised 90%)
- ❌ **Integration**: No Plugin Sugar integration

### Target State (Week 4)
- ✅ **All CRITICAL Issues Fixed**: 6 blocking issues resolved
- ✅ **Complete Implementation**: All core functionality working
- ✅ **90% Test Coverage**: Comprehensive test suite
- ✅ **Production Ready**: Works with real BMAD installations
- ✅ **Documented**: README, API docs, troubleshooting guide
- 🟡 **Phase 2-4 Ready**: Foundation for workflow execution & Sugar integration

---

## Week-by-Week Overview

| Week | Focus | Deliverables | Success Criteria |
|------|-------|--------------|------------------|
| **Week 1** | Fix Critical Issues | 6 CRITICAL fixes + 30% tests | Code honest about capabilities |
| **Week 2** | Core Implementation | initialize(), discovery, enhanced track selection | Loads real BMAD manifests |
| **Week 3** | Testing & Polish | 90% coverage, cross-platform, documentation | All unit tests pass |
| **Week 4** | Acceptance & Cert | Integration tests, work-critic review, certification | Production-ready |

---

## Week 1: Critical Fixes (40 hours)

### Objective
**Make code honest about what works and what doesn't**

Currently, stub methods return fake success. This is DANGEROUS. Week 1 makes code fail loudly when features aren't implemented yet.

### Daily Breakdown

#### Day 1: AgentDef Type Conflict (8 hours)
**CRITICAL Issue #1**

**Problem**: Two incompatible `AgentDef` definitions
- `types.ts:549`: Extends `Agent`, has `compiledPath?`
- `agent-registry.ts:23`: Nested `agent: Agent`, has `loadedAt: Date`

**Fix Steps**:
1. Add `loadedAt: Date` field to `types.ts` AgentDef (line 549)
2. Delete duplicate definition from `agent-registry.ts` (lines 23-43)
3. Import `AgentDef` from `types.ts` into `agent-registry.ts`
4. Update `createAgentDef()` to spread Agent fields instead of nesting
5. Run `npm run build` - verify compilation
6. Write test: `tests/adapters/bmad/agent-def-consistency.test.ts`

**Success Criteria**:
- ✅ Only ONE AgentDef definition exists (in types.ts)
- ✅ All imports use types.ts definition
- ✅ `npm run build` succeeds
- ✅ Test verifies AgentDef structure

**Code Example**:
```typescript
// types.ts line 549 - Add loadedAt field
export interface AgentDef extends Agent {
  sourcePath: string;
  compiledPath?: string;
  loadedAt: Date;  // NEW: Track when loaded
}

// agent-registry.ts - Remove lines 23-43, import instead
import { AgentDef } from './types.js';

// agent-registry.ts - Update createAgentDef
private createAgentDef(result: ManifestLoadResult<AgentYAML>, sourcePath: string): AgentDef {
  return {
    ...result.data.agent,  // Spread Agent fields
    sourcePath,
    loadedAt: result.loadedAt,
  };
}
```

---

#### Day 2: MenuItem YAML Parsing (8 hours)
**CRITICAL Issue #2**

**Problem**: TypeScript expects `kind` discriminator but BMAD YAML doesn't have it

**BMAD YAML** (actual format):
```yaml
menu:
  - trigger: create-prd
    label: "Create PRD"
    workflow: prd/create.yaml  # No 'kind' field!
```

**Our TypeScript** (expects):
```typescript
interface WorkflowMenuItem {
  kind: 'workflow';  // ❌ YAML doesn't have this
  workflow: string;
}
```

**Fix Steps**:
1. Create `parseMenuItem()` helper in `types.ts`
2. Infer `kind` from which handler field exists
3. Validate exactly one handler per item
4. Update `ManifestLoader.loadAgent()` to use parser
5. Write tests with real BMAD YAML examples

**Success Criteria**:
- ✅ Parses BMAD YAML without expecting `kind`
- ✅ Correctly infers kind from handler presence
- ✅ Validates only one handler per item
- ✅ Tests pass with real BMAD examples

**Code Example**:
```typescript
// types.ts - Add parseMenuItem helper
export function parseMenuItem(raw: unknown): MenuItem {
  if (!isRecord(raw)) {
    throw new SchemaError('MenuItem must be object', 'menu');
  }

  // Extract base fields
  const { trigger, label } = raw;
  if (!trigger || !label) {
    throw new SchemaError('MenuItem needs trigger and label', 'menu');
  }

  const base = { trigger: String(trigger), label: String(label) };

  // Infer kind from handler (exactly one required)
  const handlers = [
    raw.workflow && 'workflow',
    raw.exec && 'exec',
    raw.action && 'action',
    raw['validate-workflow'] && 'validate-workflow'
  ].filter(Boolean);

  if (handlers.length === 0) {
    throw new SchemaError('MenuItem needs one handler (workflow/exec/action/validate-workflow)', 'menu');
  }
  if (handlers.length > 1) {
    throw new SchemaError(`MenuItem has multiple handlers: ${handlers.join(', ')}`, 'menu');
  }

  // Build typed MenuItem based on inferred kind
  switch (handlers[0]) {
    case 'workflow':
      return { kind: 'workflow', ...base, workflow: String(raw.workflow) };
    case 'exec':
      return { kind: 'exec', ...base, exec: String(raw.exec) };
    case 'action':
      return { kind: 'action', ...base, action: String(raw.action) };
    case 'validate-workflow':
      return {
        kind: 'validate-workflow',
        ...base,
        validateWorkflow: String(raw['validate-workflow']),
        workflow: raw.workflow ? String(raw.workflow) : undefined
      };
    default:
      throw new SchemaError('Unknown menu item handler', 'menu');
  }
}

// manifest-loader.ts - Use parser in loadAgent
const parsed = this.parseYAML(rawContent, fullPath);
if (!isAgentYAML(parsed)) {
  throw new SchemaError('Invalid AgentYAML', 'agent');
}

// Parse menu items if present
if (parsed.agent.menu) {
  parsed.agent.menu = parsed.agent.menu.map(item => parseMenuItem(item));
}
```

**Test File**: `tests/adapters/bmad/menu-item-parser.test.ts`
```typescript
describe('parseMenuItem', () => {
  it('infers workflow kind from YAML', () => {
    const yaml = { trigger: 'create-prd', label: 'Create PRD', workflow: 'prd/create.yaml' };
    const item = parseMenuItem(yaml);
    expect(item.kind).toBe('workflow');
    expect(item.workflow).toBe('prd/create.yaml');
  });

  it('throws on multiple handlers', () => {
    const yaml = { trigger: 'foo', label: 'Foo', workflow: 'a.yaml', exec: 'script.sh' };
    expect(() => parseMenuItem(yaml)).toThrow('multiple handlers');
  });

  it('throws on no handlers', () => {
    const yaml = { trigger: 'foo', label: 'Foo' };
    expect(() => parseMenuItem(yaml)).toThrow('needs one handler');
  });
});
```

---

#### Day 3: Fix Dangerous Stubs (8 hours)
**CRITICAL Issues #3, #4, #5**

**Problem**: Methods return fake success instead of throwing errors

**Current Behavior** (DANGEROUS):
- `initialize()`: Sets flag, returns success, but loads nothing
- `planExecution()`: Returns empty plan with placeholder data
- `executeWorkflow()`: Returns "completed" without executing

**Why This is Bad**:
- Silent failures - looks successful but didn't work
- Breaks caller assumptions
- Hard to debug ("it says it worked!")

**Fix Steps**:
1. Create `NotImplementedError` class in `types.ts`
2. Update `initialize()` to throw with helpful message
3. Update `planExecution()` to throw with requirements
4. Update `executeWorkflow()` to throw with Phase 3 reference
5. Write tests verifying methods throw correctly

**Success Criteria**:
- ✅ NotImplementedError class exists
- ✅ All 3 methods throw errors (not return fake success)
- ✅ Error messages reference where to find implementation tasks
- ✅ Tests verify correct error throwing

**Code Example**:
```typescript
// types.ts - Add NotImplementedError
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

// adapter.ts - Fix initialize()
async initialize(): Promise<void> {
  throw new NotImplementedError(
    'initialize',
    'Requires agent discovery, workflow indexing, command registry',
    'PHASE_1_COMPLETION_PLAN.md Week 2 Days 1-3'
  );
}

// adapter.ts - Fix planExecution()
async planExecution(
  workflowId: string,
  track: TrackName,
  phase: PhaseName,
  context: ExecutionContext
): Promise<ExecutionPlan> {
  throw new NotImplementedError(
    'planExecution',
    'Requires workflow loading, step resolution, agent assignment',
    'PHASE_1_COMPLETION_PLAN.md Week 2-3'
  );
}

// adapter.ts - Fix executeWorkflow()
async executeWorkflow(
  workflow: WorkflowDef,
  context: ExecutionContext
): Promise<ExecutionResult> {
  throw new NotImplementedError(
    'executeWorkflow',
    'Workflow execution is Phase 3 scope',
    'IMPLEMENTATION_PLAN.md Phase 3'
  );
}
```

**Test File**: `tests/adapters/bmad/not-implemented.test.ts`
```typescript
describe('NotImplementedError methods', () => {
  it('initialize throws NotImplementedError', async () => {
    const adapter = new BMADAdapter({ rootPath: '/test' });
    await expect(adapter.initialize()).rejects.toThrow(NotImplementedError);
    await expect(adapter.initialize()).rejects.toThrow(/agent discovery/);
  });

  it('planExecution throws NotImplementedError', async () => {
    const adapter = new BMADAdapter({ rootPath: '/test' });
    await expect(
      adapter.planExecution('test-workflow', 'method', 'planning', {})
    ).rejects.toThrow(NotImplementedError);
  });

  it('executeWorkflow throws NotImplementedError', async () => {
    const adapter = new BMADAdapter({ rootPath: '/test' });
    const workflow = { id: 'test', module: 'test', phase: 'planning' } as WorkflowDef;
    await expect(
      adapter.executeWorkflow(workflow, {})
    ).rejects.toThrow(NotImplementedError);
  });
});
```

---

#### Day 4: Customization Merge + Scope Doc (8 hours)
**MAJOR Issue + CRITICAL Issue #6**

**Part A: Fix Customization Merge (4 hours)**

**Problems**:
1. Menu append creates duplicates (same trigger)
2. Persona replace is all-or-nothing (should deep merge)
3. No validation before merging

**Fix Steps**:
1. Fix menu merge to replace on duplicate trigger
2. Fix persona merge to deep merge fields
3. Add validation before applying customization
4. Write comprehensive merge tests

**Code Example**:
```typescript
// agent-registry.ts - Fix mergeCustomization

private mergeCustomization(base: Agent, customize: CustomizeYAML): Agent {
  const merged: Agent = { ...base };

  // Replace name if provided
  if (customize.name) {
    merged.name = customize.name;
  }

  // Deep merge persona (not replace)
  if (customize.persona) {
    merged.persona = {
      role: customize.persona.role ?? base.persona.role,
      identity: customize.persona.identity ?? base.persona.identity,
      communication_style: customize.persona.communication_style ?? base.persona.communication_style,
      principles: customize.persona.principles ?? base.persona.principles,
    };
  }

  // Merge menu: replace on duplicate trigger, append new
  if (customize.menu && customize.menu.length > 0) {
    const baseTriggers = new Map(
      (merged.menu || []).map(item => [item.trigger, item])
    );

    // Override/add custom menu items
    for (const customItem of customize.menu) {
      baseTriggers.set(customItem.trigger, customItem);
    }

    merged.menu = Array.from(baseTriggers.values());
  }

  // Append critical_actions (no duplicates based on trigger)
  if (customize.critical_actions && customize.critical_actions.length > 0) {
    const baseTriggers = new Set((merged.critical_actions || []).map(a => a.trigger));
    const newActions = customize.critical_actions.filter(a => !baseTriggers.has(a.trigger));
    merged.critical_actions = [...(merged.critical_actions || []), ...newActions];
  }

  // Append prompts (no duplicate names)
  if (customize.prompts && customize.prompts.length > 0) {
    const baseNames = new Set((merged.prompts || []).map(p => p.name));
    const newPrompts = customize.prompts.filter(p => !baseNames.has(p.name));
    merged.prompts = [...(merged.prompts || []), ...newPrompts];
  }

  return merged;
}
```

**Part B: Document Scope (4 hours)**

**Problem**: No Plugin Sugar integration exists (the entire goal!)

**Fix Steps**:
1. Update README.md with Phase 1-4 scope
2. Clarify Phase 1 = Adapter only
3. Clarify Phase 4 = Sugar integration (future)
4. Update package.json version to 0.7.0 (honest about status)

**Success Criteria**:
- ✅ Customization merge handles duplicates correctly
- ✅ Persona deep merge works
- ✅ Tests verify merge behavior
- ✅ README clarifies scope
- ✅ Version number reflects reality

---

#### Day 5: Write Critical Tests (8 hours)
**30% Coverage Target**

**Problem**: 0% test coverage despite 90% promise

**Test Files to Create**:

1. **Type Guards** (`tests/adapters/bmad/type-guards.test.ts`) - 2 hours
   - Test all type guards (isAgentYAML, isWorkflowYAML, etc.)
   - Positive and negative cases
   - Edge cases (missing fields, wrong types)

2. **ManifestLoader** (`tests/adapters/bmad/manifest-loader.test.ts`) - 2 hours
   - Test YAML loading (valid files)
   - Test validation (invalid files)
   - Test error handling (file not found, parse errors)

3. **AgentRegistry** (`tests/adapters/bmad/agent-registry.test.ts`) - 2 hours
   - Test agent registration
   - Test customization merge
   - Test caching and indexing
   - Test search functionality

4. **Fixtures** (`tests/fixtures/*.yaml`) - 1 hour
   - Create valid agent.yaml examples
   - Create valid workflow.yaml examples
   - Create invalid examples for error testing

5. **Test Infrastructure** - 1 hour
   - Set up jest properly
   - Create test helpers
   - Configure coverage reporting

**Success Criteria**:
- ✅ 30% overall coverage
- ✅ 40 tests total
- ✅ All critical paths tested
- ✅ `npm test` passes
- ✅ Coverage report generated

**Test Example**:
```typescript
// tests/adapters/bmad/type-guards.test.ts
describe('Type Guards', () => {
  describe('isAgentYAML', () => {
    it('accepts valid agent YAML', () => {
      const valid = {
        agent: {
          metadata: { id: 'pm', name: 'Product Manager', title: 'PM', icon: '📋', module: 'bmm' },
          persona: { role: 'PM', identity: 'PM', communication_style: 'clear', principles: ['users'] },
          menu: [],
          prompts: []
        }
      };
      expect(isAgentYAML(valid)).toBe(true);
    });

    it('rejects missing metadata', () => {
      const invalid = { agent: { persona: {}, menu: [], prompts: [] } };
      expect(isAgentYAML(invalid)).toBe(false);
    });

    it('rejects missing persona', () => {
      const invalid = { agent: { metadata: {}, menu: [], prompts: [] } };
      expect(isAgentYAML(invalid)).toBe(false);
    });
  });
});
```

---

### Week 1 Deliverables

**Code Changes**:
- ✅ 1 type conflict fixed
- ✅ 1 parsing helper added
- ✅ 1 error class added
- ✅ 3 stub methods fixed
- ✅ 1 merge function fixed
- ✅ Documentation updated

**Tests Added**:
- ✅ 40+ tests across 4 test files
- ✅ Test fixtures created
- ✅ 30% coverage achieved

**Documentation**:
- ✅ README.md with scope
- ✅ Package version updated to 0.7.0

**Success Metrics**:
```bash
npm run build    # ✅ Compiles with no errors
npm test         # ✅ 40 tests pass
npm run coverage # ✅ 30% coverage
```

**Week 1 Completion Checklist**:
- [ ] AgentDef type conflict fixed
- [ ] MenuItem YAML parsing works with real BMAD files
- [ ] Stub methods throw NotImplementedError
- [ ] Customization merge handles duplicates
- [ ] 40+ tests written
- [ ] 30% test coverage achieved
- [ ] All tests passing
- [ ] Documentation updated
- [ ] Version bumped to 0.7.0
- [ ] Git commit: "Week 1 complete: All CRITICAL issues fixed"

---

## Week 2: Core Implementation (20 hours)

### Objective
**Implement real functionality for initialize(), discovery, and track selection**

After Week 1, code is honest about what works. Week 2 makes core features actually work.

### Day-by-Day Tasks

#### Days 1-2: Implement initialize() (8 hours)

**What It Should Do**:
1. Discover all agents in BMAD installation
2. Build agent index (by module, role, name)
3. Discover all workflows
4. Build workflow index (by phase, track)
5. Register commands from agent menus
6. Cache everything for fast lookup

**Implementation Plan**:

**Create AgentDiscovery Class** (4 hours):
```typescript
// agent-discovery.ts
export class AgentDiscovery {
  constructor(private rootPath: string, private loader: ManifestLoader) {}

  async discoverAll(): Promise<AgentDef[]> {
    const agents: AgentDef[] = [];

    // Scan bmm/ and bmx/ directories
    for (const module of ['bmm', 'bmx']) {
      const modulePath = path.join(this.rootPath, module);
      if (!fs.existsSync(modulePath)) continue;

      const agentDirs = fs.readdirSync(modulePath);
      for (const agentName of agentDirs) {
        const agentPath = path.join(modulePath, agentName, 'agent.yaml');
        if (fs.existsSync(agentPath)) {
          const agent = await this.loader.loadAgent(agentPath);
          agents.push({
            ...agent.data.agent,
            sourcePath: agentPath,
            loadedAt: agent.loadedAt
          });
        }
      }
    }

    return agents;
  }
}
```

**Create WorkflowDiscovery Class** (4 hours):
```typescript
// workflow-discovery.ts
export class WorkflowDiscovery {
  constructor(private rootPath: string, private loader: ManifestLoader) {}

  async discoverAll(): Promise<WorkflowDef[]> {
    const workflows: WorkflowDef[] = [];

    // Scan workflow directories by phase
    const phaseDirs = ['analysis', 'planning', 'solutioning', 'implementation'];

    for (const phase of phaseDirs) {
      const phasePath = path.join(this.rootPath, 'workflows', phase);
      if (!fs.existsSync(phasePath)) continue;

      const files = this.findYAMLFiles(phasePath);
      for (const file of files) {
        const workflow = await this.loader.loadWorkflow(file);
        workflows.push({
          ...workflow.data.workflow,
          phase: phase as PhaseName,
          sourcePath: file
        });
      }
    }

    return workflows;
  }

  private findYAMLFiles(dir: string): string[] {
    const files: string[] = [];
    const entries = fs.readdirSync(dir, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        files.push(...this.findYAMLFiles(fullPath));
      } else if (entry.name.endsWith('.yaml') || entry.name.endsWith('.yml')) {
        files.push(fullPath);
      }
    }

    return files;
  }
}
```

**Update BMADAdapter.initialize()** (2 hours):
```typescript
// adapter.ts
async initialize(): Promise<void> {
  if (this.initialized) return;

  // Discover all agents
  const discovery = new AgentDiscovery(this.rootPath, this.loader);
  const agents = await discovery.discoverAll();

  // Register all agents
  for (const agent of agents) {
    await this.registry.registerAgent(agent.metadata.module, agent.metadata.name);
  }

  // Discover all workflows
  const workflowDiscovery = new WorkflowDiscovery(this.rootPath, this.loader);
  const workflows = await workflowDiscovery.discoverAll();

  // Build workflow registry
  this.workflowRegistry = new WorkflowRegistry(workflows);

  this.initialized = true;
}
```

**Tests** (2 hours):
- Test agent discovery finds all agents
- Test workflow discovery finds all workflows
- Test initialize() populates registries
- Test duplicate agents are handled

**Success Criteria**:
- ✅ Discovers all agents in bmm/ and bmx/
- ✅ Discovers all workflows in workflows/
- ✅ Builds complete indexes
- ✅ Caches everything
- ✅ Tests verify discovery

---

#### Day 3: Enhance Track Selection (4 hours)

**Current**: Naive LOC/compliance/complexity checks
**Target**: Smart analysis with keyword detection and git diff

**Implementation**:
```typescript
// adapter.ts - Enhance selectTrack

async selectTrack(criteria: TrackCriteria): Promise<TrackSelection> {
  const {
    estimatedLOC = 0,
    requiresCompliance = false,
    complexity = 5,
    repoContext
  } = criteria;

  // Keyword detection for Enterprise track
  const keywords = this.extractKeywords(repoContext);
  const complianceKeywords = ['HIPAA', 'GDPR', 'SOC2', 'PCI', 'compliance', 'audit'];
  const hasComplianceKeywords = keywords.some(k =>
    complianceKeywords.some(ck => k.toLowerCase().includes(ck.toLowerCase()))
  );

  // Git diff analysis for complexity
  let diffComplexity = complexity;
  if (repoContext?.gitDiff) {
    diffComplexity = this.analyzeDiffComplexity(repoContext.gitDiff);
  }

  // Enterprise track triggers
  if (requiresCompliance || hasComplianceKeywords || diffComplexity >= 8) {
    return {
      id: 'enterprise',
      rationale: this.buildRationale('enterprise', {
        compliance: requiresCompliance || hasComplianceKeywords,
        complexity: diffComplexity,
        keywords
      }),
      recommendedWorkflows: ['prd', 'arch', 'security-review', 'compliance-check'],
      agents: ['pm', 'architect', 'security-engineer', 'compliance-officer'],
    };
  }

  // Quick Flow triggers
  if (estimatedLOC < 100 && diffComplexity <= 3) {
    return {
      id: 'quick-flow',
      rationale: `Small change (${estimatedLOC} LOC) with low complexity`,
      recommendedWorkflows: ['tech-spec'],
      agents: ['dev'],
    };
  }

  // Method track (default)
  return {
    id: 'method',
    rationale: 'Standard product development workflow',
    recommendedWorkflows: ['prd', 'tech-spec'],
    agents: ['pm', 'architect', 'dev'],
  };
}

private extractKeywords(context?: RepositoryContext): string[] {
  if (!context) return [];

  const keywords: string[] = [];

  // Extract from task description
  if (context.taskDescription) {
    keywords.push(...context.taskDescription.split(/\s+/));
  }

  // Extract from file paths
  if (context.changedFiles) {
    keywords.push(...context.changedFiles.flatMap(f => f.split('/')));
  }

  return keywords;
}

private analyzeDiffComplexity(gitDiff: string): number {
  const lines = gitDiff.split('\n');
  const changedLines = lines.filter(l => l.startsWith('+') || l.startsWith('-')).length;
  const files = new Set(lines.filter(l => l.startsWith('diff --git')).map(l => l.split(' ')[2]));

  // Complexity heuristics
  let complexity = 5; // baseline

  if (changedLines > 500) complexity += 3;
  else if (changedLines > 200) complexity += 2;
  else if (changedLines > 100) complexity += 1;

  if (files.size > 10) complexity += 2;
  else if (files.size > 5) complexity += 1;

  // Check for critical files
  const criticalPatterns = ['auth', 'security', 'payment', 'database', 'migration'];
  const hasCritical = Array.from(files).some(f =>
    criticalPatterns.some(p => f.toLowerCase().includes(p))
  );
  if (hasCritical) complexity += 2;

  return Math.min(complexity, 10);
}
```

**Tests**:
- Test keyword detection
- Test git diff complexity analysis
- Test track selection with various inputs
- Test rationale generation

**Success Criteria**:
- ✅ Detects compliance keywords
- ✅ Analyzes git diffs
- ✅ Returns appropriate track
- ✅ Rationale is meaningful

---

#### Day 4: Build WorkflowRegistry (4 hours)

**Purpose**: Fast workflow lookup by phase, track, name

**Implementation**:
```typescript
// workflow-registry.ts
export class WorkflowRegistry {
  private readonly workflows: Map<string, WorkflowDef>;
  private readonly phaseIndex: Map<PhaseName, string[]>;
  private readonly trackIndex: Map<TrackName, string[]>;

  constructor(workflows: WorkflowDef[]) {
    this.workflows = new Map();
    this.phaseIndex = new Map();
    this.trackIndex = new Map();

    for (const workflow of workflows) {
      this.addWorkflow(workflow);
    }
  }

  private addWorkflow(workflow: WorkflowDef): void {
    const id = workflow.id || workflow.metadata.name;
    this.workflows.set(id, workflow);

    // Index by phase
    if (!this.phaseIndex.has(workflow.phase)) {
      this.phaseIndex.set(workflow.phase, []);
    }
    this.phaseIndex.get(workflow.phase)!.push(id);

    // Index by track (if specified)
    if (workflow.metadata.track) {
      if (!this.trackIndex.has(workflow.metadata.track)) {
        this.trackIndex.set(workflow.metadata.track, []);
      }
      this.trackIndex.get(workflow.metadata.track)!.push(id);
    }
  }

  getByName(name: string): WorkflowDef | undefined {
    return this.workflows.get(name);
  }

  getByPhase(phase: PhaseName): WorkflowDef[] {
    const ids = this.phaseIndex.get(phase) || [];
    return ids.map(id => this.workflows.get(id)!);
  }

  getByTrack(track: TrackName): WorkflowDef[] {
    const ids = this.trackIndex.get(track) || [];
    return ids.map(id => this.workflows.get(id)!);
  }

  search(query: string): WorkflowDef[] {
    const results: Array<{ workflow: WorkflowDef; score: number }> = [];

    for (const [id, workflow] of this.workflows) {
      let score = 0;

      if (id.includes(query)) score += 10;
      if (workflow.metadata.name.includes(query)) score += 5;
      if (workflow.metadata.description?.includes(query)) score += 3;

      if (score > 0) {
        results.push({ workflow, score });
      }
    }

    return results
      .sort((a, b) => b.score - a.score)
      .map(r => r.workflow);
  }
}
```

**Tests**:
- Test workflow registration
- Test phase lookup
- Test track lookup
- Test search functionality

---

#### Day 5: Integration Testing (4 hours)

**Goal**: Test with real BMAD installation

**Tasks**:
1. Get access to real BMAD installation (or create test fixtures)
2. Test initialize() with real BMAD
3. Verify all BMM agents load
4. Verify all workflows load
5. Test track selection with real repo context
6. Test customization with real customize.yaml files

**Test File**: `tests/integration/real-bmad.test.ts`
```typescript
describe('Real BMAD Integration', () => {
  const bmadRoot = process.env.BMAD_ROOT || '/path/to/bmad';
  let adapter: BMADAdapter;

  beforeAll(async () => {
    adapter = new BMADAdapter({ rootPath: bmadRoot });
    await adapter.initialize();
  });

  it('loads all BMM agents', async () => {
    const agents = await adapter.listAgents({ module: 'bmm' });
    expect(agents.length).toBeGreaterThan(0);
    expect(agents).toContainEqual(expect.objectContaining({ name: 'Product Manager' }));
  });

  it('loads all workflows', async () => {
    const workflows = await adapter.listWorkflows();
    expect(workflows.length).toBeGreaterThan(0);
  });

  it('selects appropriate track', async () => {
    const track = await adapter.selectTrack({
      estimatedLOC: 50,
      complexity: 3,
      repoContext: { taskDescription: 'Fix button alignment' }
    });
    expect(track.id).toBe('quick-flow');
  });
});
```

**Success Criteria**:
- ✅ Works with real BMAD installation
- ✅ Loads all agents successfully
- ✅ Loads all workflows successfully
- ✅ Track selection makes sense

---

### Week 2 Deliverables

**New Classes**:
- ✅ AgentDiscovery (agent scanning)
- ✅ WorkflowDiscovery (workflow scanning)
- ✅ WorkflowRegistry (workflow indexing)

**Enhanced Methods**:
- ✅ initialize() fully implemented
- ✅ selectTrack() with keyword detection
- ✅ Track selection with git diff analysis

**Tests**:
- ✅ 30+ new tests
- ✅ Integration test with real BMAD
- ✅ 50% overall coverage

**Success Metrics**:
```bash
npm run build    # ✅ Compiles
npm test         # ✅ 70+ tests pass
npm run coverage # ✅ 50% coverage
```

---

## Week 3: Testing & Polish (20 hours)

### Objective
**Achieve 90% test coverage and cross-platform support**

### Daily Breakdown

#### Days 1-2: Comprehensive Test Suite (8 hours)

**Goal**: 90% test coverage

**Test Files to Create/Expand**:

1. **Error Handling** (`tests/adapters/bmad/error-handling.test.ts`) - 2 hours
   - Test all error classes
   - Test error messages
   - Test error context
   - Test stack traces

2. **Path Helpers** (`tests/adapters/bmad/path-helpers.test.ts`) - 2 hours
   - Test all path helper functions
   - Test cross-platform paths
   - Test edge cases (empty strings, special characters)

3. **Customization** (`tests/adapters/bmad/customization.test.ts`) - 2 hours
   - Test all merge scenarios
   - Test duplicate handling
   - Test deep merge
   - Test validation

4. **Edge Cases** (`tests/adapters/bmad/edge-cases.test.ts`) - 2 hours
   - Test empty manifests
   - Test missing optional fields
   - Test malformed YAML
   - Test concurrent operations

**Coverage Analysis**:
```bash
npm run coverage -- --coverage-threshold=90
```

**Success Criteria**:
- ✅ 90% statement coverage
- ✅ 85% branch coverage
- ✅ 90% function coverage
- ✅ 100+ total tests

---

#### Day 3: Cross-Platform Support (4 hours)

**Problem**: Path handling uses string concatenation (not cross-platform)

**Fix**: Use Node.js `path` module everywhere

**Files to Update**:
1. `types.ts` - All path helpers
2. `manifest-loader.ts` - Path resolution
3. `agent-registry.ts` - Path construction
4. `adapter.ts` - Path handling

**Code Changes**:
```typescript
// Before (NOT cross-platform)
const agentPath = `${root}/bmm/${agentName}/agent.yaml`;

// After (cross-platform)
const agentPath = path.join(root, 'bmm', agentName, 'agent.yaml');
```

**Test on Windows**:
```bash
# Use WSL or Windows Node
npm test  # Should pass on Windows
```

**Success Criteria**:
- ✅ All path helpers use `path` module
- ✅ Tests pass on Windows
- ✅ Tests pass on Linux
- ✅ Tests pass on macOS

---

#### Day 4: Documentation (4 hours)

**Create/Update**:

1. **README.md** - 2 hours
   - Installation
   - Quick start
   - API overview
   - Examples
   - Phase 1-4 scope

2. **API.md** - 1 hour
   - All public classes
   - All public methods
   - All types
   - Examples

3. **TROUBLESHOOTING.md** - 1 hour
   - Common errors
   - Solutions
   - FAQ

**README Example**:
```markdown
# BMAD Adapter for Plugin Sugar

Type-safe TypeScript adapter for loading and managing BMAD (Build More, Architect Dreams) manifests.

## Installation

```bash
npm install bmad-adapter
```

## Quick Start

```typescript
import { BMADAdapter } from 'bmad-adapter';

const adapter = new BMADAdapter({ rootPath: '/path/to/bmad' });
await adapter.initialize();

const track = await adapter.selectTrack({
  estimatedLOC: 200,
  complexity: 5
});

console.log(track.id); // 'method'
```

## Features

- ✅ Type-safe YAML loading (9.6/10 safety)
- ✅ Agent discovery and customization
- ✅ Workflow indexing
- ✅ Smart track selection
- ✅ 90% test coverage
- ✅ Cross-platform support

## API

See [API.md](./API.md) for complete API reference.

## Phases

- **Phase 1** (CURRENT): BMAD Adapter - Load manifests, manage agents
- **Phase 2** (PLANNED): Workflow Execution
- **Phase 3** (PLANNED): Party Mode (multi-agent collaboration)
- **Phase 4** (PLANNED): Plugin Sugar Integration

## License

MIT
```

**Success Criteria**:
- ✅ README.md complete
- ✅ API.md complete
- ✅ TROUBLESHOOTING.md complete
- ✅ All examples work

---

#### Day 5: Performance & Optimization (4 hours)

**Optimizations**:

1. **Caching** - 2 hours
   - Agent lookup caching
   - Workflow lookup caching
   - YAML parse caching

2. **Lazy Loading** - 1 hour
   - Don't load all workflows on initialize
   - Load workflows on-demand

3. **Benchmarks** - 1 hour
   - Measure initialize() time
   - Measure track selection time
   - Measure agent lookup time

**Benchmark Example**:
```typescript
// tests/benchmarks/performance.bench.ts
describe('Performance Benchmarks', () => {
  it('initialize() completes in <1s for 50 agents', async () => {
    const start = Date.now();
    await adapter.initialize();
    const duration = Date.now() - start;
    expect(duration).toBeLessThan(1000);
  });

  it('selectTrack() completes in <100ms', async () => {
    const start = Date.now();
    await adapter.selectTrack({ estimatedLOC: 100 });
    const duration = Date.now() - start;
    expect(duration).toBeLessThan(100);
  });
});
```

**Success Criteria**:
- ✅ initialize() <1s for 50 agents
- ✅ selectTrack() <100ms
- ✅ Agent lookup <10ms
- ✅ Caching reduces repeated calls by 90%

---

### Week 3 Deliverables

**Testing**:
- ✅ 90% test coverage achieved
- ✅ 100+ total tests
- ✅ All edge cases covered
- ✅ Performance benchmarks passing

**Documentation**:
- ✅ README.md
- ✅ API.md
- ✅ TROUBLESHOOTING.md

**Cross-Platform**:
- ✅ Works on Windows
- ✅ Works on Linux
- ✅ Works on macOS

**Performance**:
- ✅ Fast initialization
- ✅ Fast track selection
- ✅ Efficient caching

---

## Week 4: Acceptance & Certification (20 hours)

### Objective
**Run acceptance tests, get work-critic certification, finalize Phase 1**

### Daily Breakdown

#### Days 1-2: Acceptance Tests (8 hours)

**The 10 Acceptance Tests** (from bmad_sugar_integration.yaml):

1. **Loads All BMM Agents** - 1 hour
```typescript
it('loads all BMM agents without errors', async () => {
  const agents = await adapter.listAgents({ module: 'bmm' });
  expect(agents.length).toBeGreaterThanOrEqual(8); // PM, Arch, Dev, etc.
  for (const agent of agents) {
    expect(agent.metadata.id).toBeTruthy();
    expect(agent.persona.role).toBeTruthy();
  }
});
```

2. **Applies Customization Correctly** - 1 hour
```typescript
it('merges customization without duplicates', async () => {
  const customized = await adapter.getAgent('bmm', 'pm', { customize: true });
  const base = await adapter.getAgent('bmm', 'pm', { customize: false });

  expect(customized.name).not.toBe(base.name); // Name replaced
  expect(customized.menu.length).toBeGreaterThanOrEqual(base.menu.length); // Menu appended

  // No duplicate triggers
  const triggers = customized.menu.map(m => m.trigger);
  expect(new Set(triggers).size).toBe(triggers.length);
});
```

3. **Selects Correct Track** - 1 hour
```typescript
it('selects Quick Flow for small changes', async () => {
  const track = await adapter.selectTrack({
    estimatedLOC: 50,
    complexity: 2,
    repoContext: { taskDescription: 'Fix typo' }
  });
  expect(track.id).toBe('quick-flow');
});

it('selects Enterprise for compliance', async () => {
  const track = await adapter.selectTrack({
    estimatedLOC: 500,
    requiresCompliance: true,
    repoContext: { taskDescription: 'HIPAA audit logging' }
  });
  expect(track.id).toBe('enterprise');
});
```

4. **Finds Workflows by Phase** - 1 hour
```typescript
it('finds all planning workflows', async () => {
  const workflows = await adapter.listWorkflows({ phase: 'planning' });
  expect(workflows.length).toBeGreaterThan(0);
  expect(workflows).toContainEqual(expect.objectContaining({ metadata: { name: 'PRD' } }));
});
```

5. **Fuzzy Search Works** - 1 hour
```typescript
it('finds agents by fuzzy search', async () => {
  const results = await adapter.searchAgents('product');
  expect(results.length).toBeGreaterThan(0);
  expect(results[0].confidence).toBeGreaterThan(0.5);
  expect(results[0].agent.metadata.name).toContain('Product');
});
```

6. **Error Handling** - 1 hour
```typescript
it('throws FileNotFoundError for missing agent', async () => {
  await expect(
    adapter.getAgent('bmm', 'nonexistent')
  ).rejects.toThrow(FileNotFoundError);
});

it('throws SchemaError for invalid YAML', async () => {
  await expect(
    loader.loadAgent('/path/to/invalid.yaml')
  ).rejects.toThrow(SchemaError);
});
```

7. **Type Safety** - 1 hour
```typescript
it('type guards reject invalid data', () => {
  const invalid = { agent: { metadata: {} } }; // Missing persona
  expect(isAgentYAML(invalid)).toBe(false);
});
```

8. **Caching Works** - 1 hour
```typescript
it('caches agents after first load', async () => {
  const first = await adapter.getAgent('bmm', 'pm');
  const second = await adapter.getAgent('bmm', 'pm');
  expect(second).toBe(first); // Same reference = cached
});
```

9. **Cross-Platform Paths** - 30 min
```typescript
it('handles paths correctly on Windows', () => {
  const agentPath = getAgentPath('bmm', 'pm', 'C:\\bmad');
  expect(agentPath).toContain('bmm');
  expect(agentPath).toContain('pm');
});
```

10. **Performance** - 30 min
```typescript
it('initializes quickly', async () => {
  const start = Date.now();
  await adapter.initialize();
  expect(Date.now() - start).toBeLessThan(1000);
});
```

**Success Criteria**:
- ✅ All 10 acceptance tests pass
- ✅ Tests run on CI
- ✅ Coverage maintained at 90%

---

#### Day 3: Work-Critic Review (4 hours)

**Request Final Review**:
```bash
# Run all checks
npm run build
npm test
npm run coverage
npm run lint

# Request work-critic review
```

**Work-Critic Checklist**:
- [ ] All CRITICAL issues fixed
- [ ] All MAJOR issues fixed
- [ ] 90% test coverage achieved
- [ ] All acceptance tests pass
- [ ] Documentation complete
- [ ] No stub methods returning fake success
- [ ] Type safety maintained at 9.6/10
- [ ] Works with real BMAD installation
- [ ] Cross-platform support verified
- [ ] Performance benchmarks passing

**Expected Issues**:
- Minor polish (naming, comments)
- Edge case tests
- Documentation clarifications

**Success Criteria**:
- ✅ Work-critic certifies Phase 1 complete
- ✅ 95%+ implementation score
- ✅ Production-ready status confirmed

---

#### Day 4: Final Polish (4 hours)

**Address work-critic feedback**:
1. Fix any minor issues (2 hours)
2. Add missing tests (1 hour)
3. Update documentation (1 hour)

**Final Checklist**:
- [ ] All work-critic issues addressed
- [ ] npm run build - success
- [ ] npm test - 100+ tests pass
- [ ] npm run coverage - 90%+ coverage
- [ ] README complete
- [ ] API docs complete
- [ ] Examples work
- [ ] Changelog updated

**Success Criteria**:
- ✅ All issues resolved
- ✅ All metrics green
- ✅ Documentation complete

---

#### Day 5: Release & Handoff (4 hours)

**Release Preparation**:

1. **Version Bump** (1 hour)
```bash
npm version 1.0.0
git tag v1.0.0
```

2. **Changelog** (1 hour)
```markdown
# Changelog

## [1.0.0] - 2025-11-XX

### Phase 1 Complete - BMAD Adapter

**Features**:
- Type-safe YAML loading (9.6/10 safety)
- Agent discovery and registration
- Customization merging
- Workflow indexing
- Smart track selection
- Fuzzy search

**Quality**:
- 90% test coverage
- 100+ tests
- Cross-platform support
- Performance optimized

**Documentation**:
- Complete README
- API reference
- Troubleshooting guide
- Examples

**Breaking Changes**: None (initial release)
```

3. **Publish** (1 hour)
```bash
npm publish
```

4. **Handoff Documentation** (1 hour)

**Create PHASE_2_KICKOFF.md**:
```markdown
# Phase 2 Kickoff - Workflow Execution

**Phase 1 Status**: ✅ COMPLETE (100%)

**What Phase 1 Delivered**:
- Complete BMAD adapter
- 90% test coverage
- Production-ready
- Works with real BMAD

**Phase 2 Goals**:
- Implement planExecution() fully
- Build workflow step resolution
- Create agent assignment logic
- Run workflows end-to-end

**Estimated Duration**: 6 weeks

**Prerequisites**:
- Phase 1 complete ✅
- Real BMAD installation available
- Plugin Sugar interface defined
```

**Success Criteria**:
- ✅ Version 1.0.0 released
- ✅ Changelog complete
- ✅ Package published
- ✅ Phase 2 kickoff doc ready

---

### Week 4 Deliverables

**Testing**:
- ✅ All 10 acceptance tests passing
- ✅ Work-critic certification achieved
- ✅ 90%+ coverage maintained

**Release**:
- ✅ Version 1.0.0 published
- ✅ Changelog complete
- ✅ Documentation finalized

**Handoff**:
- ✅ Phase 2 kickoff doc ready
- ✅ All known issues documented
- ✅ Roadmap updated

---

## Success Metrics

### Week-by-Week Progress

| Metric | Week 0 | Week 1 | Week 2 | Week 3 | Week 4 |
|--------|--------|--------|--------|--------|--------|
| **Completion** | 60% | 70% | 85% | 95% | 100% |
| **Test Coverage** | 0% | 30% | 50% | 90% | 90% |
| **CRITICAL Issues** | 6 | 0 | 0 | 0 | 0 |
| **MAJOR Issues** | 3 | 1 | 0 | 0 | 0 |
| **Tests** | 0 | 40 | 70 | 100 | 110 |
| **Documentation** | Minimal | Basic | Good | Complete | Complete |

### Final Scorecard (Week 4)

**Type Safety**: 9.6/10 ✅
**Implementation**: 9.5/10 ✅
**Test Coverage**: 90%+ ✅
**Documentation**: Complete ✅
**Performance**: Excellent ✅
**Cross-Platform**: Yes ✅
**Production Ready**: Yes ✅

**Overall Score**: 9.5/10 - Production Ready

---

## Risk Management

### Week 1 Risks
- **Risk**: Tests take longer than estimated
- **Mitigation**: Prioritize critical paths, defer edge cases to Week 3
- **Contingency**: Extend Week 1 by 1 day

### Week 2 Risks
- **Risk**: No access to real BMAD installation
- **Mitigation**: Create comprehensive test fixtures
- **Contingency**: Week 5 integration with real BMAD

### Week 3 Risks
- **Risk**: Can't achieve 90% coverage
- **Mitigation**: Focus on critical paths, not trivial code
- **Contingency**: Accept 85% if work-critic approves

### Week 4 Risks
- **Risk**: Work-critic finds major issues
- **Mitigation**: Address immediately, extend Week 4
- **Contingency**: Week 5 for polish

---

## Resources Required

### Development Environment
- Node.js 20+
- TypeScript 5.3+
- Jest 29+
- Real BMAD installation (or test fixtures)

### Time Commitment
- **Week 1**: 40 hours (full-time week)
- **Week 2**: 20 hours (half-time week)
- **Week 3**: 20 hours (half-time week)
- **Week 4**: 20 hours (half-time week)
- **Total**: 100 hours (2.5 full-time weeks)

### External Dependencies
- BMAD framework documentation
- Plugin Sugar interface spec (for Phase 2 prep)
- CI/CD pipeline (optional for Week 4)

---

## Communication Plan

### Daily Standups (Optional)
- What did I complete yesterday?
- What am I working on today?
- Any blockers?

### Weekly Check-ins
- **Week 1 End**: Are all CRITICAL issues fixed?
- **Week 2 End**: Does initialize() work with real BMAD?
- **Week 3 End**: Is coverage at 90%?
- **Week 4 End**: Did work-critic certify?

### Milestone Demos
- **Week 1**: Demo stub errors (honest failures)
- **Week 2**: Demo initialize() loading real BMAD
- **Week 3**: Demo 90% coverage report
- **Week 4**: Demo acceptance tests passing

---

## Post-Phase 1 Roadmap

### Phase 2: Workflow Execution (6 weeks)
- Implement planExecution() fully
- Build workflow step resolution
- Create agent assignment logic
- Execute workflows end-to-end

### Phase 3: Party Mode (4 weeks)
- Multi-agent coordination
- Round-robin collaboration
- Context sharing
- Conflict resolution

### Phase 4: Plugin Sugar Integration (4 weeks)
- SugarTaskFactory
- SugarAgentMapper
- ContextBridge
- Plugin entry point

**Total Estimated Time to Full Integration**: 18 weeks (4.5 months)

---

## Appendix A: Quick Reference Commands

```bash
# Build
npm run build

# Test
npm test
npm run test:watch
npm run coverage

# Lint
npm run lint
npm run lint:fix

# Clean
rm -rf dist/
rm -rf coverage/

# Version
npm version patch  # 1.0.0 -> 1.0.1
npm version minor  # 1.0.0 -> 1.1.0
npm version major  # 1.0.0 -> 2.0.0

# Publish
npm publish
```

---

## Appendix B: File Structure (Week 4)

```
bmad_mad_claude_code_plugin/
├── src/
│   └── adapters/
│       └── bmad/
│           ├── types.ts              (920 lines, 9.6/10 safety)
│           ├── manifest-loader.ts    (280 lines, complete)
│           ├── agent-registry.ts     (360 lines, complete)
│           ├── agent-discovery.ts    (NEW - Week 2)
│           ├── workflow-discovery.ts (NEW - Week 2)
│           ├── workflow-registry.ts  (NEW - Week 2)
│           ├── adapter.ts            (400 lines, complete)
│           └── index.ts              (120 lines, public API)
├── tests/
│   ├── adapters/
│   │   └── bmad/
│   │       ├── type-guards.test.ts
│   │       ├── manifest-loader.test.ts
│   │       ├── agent-registry.test.ts
│   │       ├── agent-discovery.test.ts
│   │       ├── workflow-registry.test.ts
│   │       ├── adapter.test.ts
│   │       ├── customization.test.ts
│   │       ├── error-handling.test.ts
│   │       ├── path-helpers.test.ts
│   │       └── edge-cases.test.ts
│   ├── integration/
│   │   └── real-bmad.test.ts
│   ├── acceptance/
│   │   └── acceptance.test.ts
│   ├── fixtures/
│   │   ├── valid-agent.yaml
│   │   ├── valid-workflow.yaml
│   │   ├── valid-customize.yaml
│   │   └── invalid-examples/
│   └── benchmarks/
│       └── performance.bench.ts
├── docs/
│   ├── README.md
│   ├── API.md
│   ├── TROUBLESHOOTING.md
│   └── EXAMPLES.md
├── package.json
├── tsconfig.json
├── jest.config.js
├── .gitignore
└── CHANGELOG.md
```

---

## Appendix C: Success Criteria Summary

### Week 1 Success Criteria
- [ ] All 6 CRITICAL issues fixed
- [ ] All stub methods throw NotImplementedError
- [ ] MenuItem parsing works with real BMAD YAML
- [ ] Customization merge handles duplicates
- [ ] 40+ tests written
- [ ] 30% test coverage
- [ ] npm run build succeeds
- [ ] Documentation updated

### Week 2 Success Criteria
- [ ] initialize() fully implemented
- [ ] Agent discovery works
- [ ] Workflow discovery works
- [ ] WorkflowRegistry built
- [ ] Track selection enhanced
- [ ] Works with real BMAD installation
- [ ] 50% test coverage

### Week 3 Success Criteria
- [ ] 90% test coverage achieved
- [ ] Cross-platform support verified
- [ ] Documentation complete
- [ ] Performance benchmarks passing
- [ ] 100+ tests total

### Week 4 Success Criteria
- [ ] All 10 acceptance tests pass
- [ ] Work-critic certification achieved
- [ ] Version 1.0.0 released
- [ ] Phase 2 kickoff doc ready
- [ ] Production-ready status confirmed

---

## End of Plan

**Next Action**: Start Week 1, Day 1 - Fix AgentDef type conflict
**Reference**: QUICK_START_FIXES.md
**Estimated Completion**: 4 weeks from start
**Final Target**: Production-ready Phase 1 (100% complete)
