# BMAD × Plugin Sugar - Implementation Plan

## Executive Summary

Transform plugin sugar into an autonomous BMAD-powered development system capable of:
- Analyzing project goals → selecting optimal development track
- Assembling expert agent teams → orchestrating multi-phase workflows
- Generating production-ready artifacts (PRDs, architecture, code, tests)
- Adapting from bug fixes to enterprise-scale systems

## Phase 0: Foundation Setup (Week 1)

### Goals
- Establish project structure
- Install BMAD v6 alpha
- Verify integration spec completeness

### Tasks

#### 0.1 Project Structure
```bash
bmad_mad_claude_code_plugin/
├── src/
│   ├── adapters/
│   │   └── bmad/
│   │       ├── index.ts          # Public API
│   │       ├── adapter.ts        # Main BMADAdapter class
│   │       ├── manifest.ts       # YAML parser
│   │       ├── execute.ts        # Workflow executor
│   │       ├── registry.ts       # Agent registry
│   │       ├── track-selector.ts # Track selection logic
│   │       └── types.ts          # TypeScript definitions
│   ├── sugar-integration/
│   │   ├── task-factory.ts       # Convert BMAD workflows → Sugar tasks
│   │   ├── agent-mapper.ts       # Map BMAD agents → Sugar personas
│   │   └── context-bridge.ts     # Context exchange layer
│   └── index.ts                  # Plugin entry point
├── tests/
│   ├── acceptance/               # From acceptance_tests spec
│   ├── unit/
│   └── fixtures/
├── bmad/                         # Installed by npx bmad-method@alpha
├── bmad_sugar_integration.yaml   # Integration spec (already created)
├── package.json
├── tsconfig.json
└── README.md
```

#### 0.2 Install BMAD
```bash
# Install BMAD v6 alpha to project
npx bmad-method@alpha install

# Select modules: BMM (required), BMB (builder), CIS (creative)
# Select IDE: Claude Code

# Verify installation
ls -la bmad/
ls -la bmad/_cfg/
```

#### 0.3 Verify Integration Spec
- [ ] Review bmad_sugar_integration.yaml completeness
- [ ] Validate all 12 documents present
- [ ] Check TypeScript stubs match project needs
- [ ] Identify any spec gaps or TODOs

### Deliverables
- ✅ Project structure created
- ✅ BMAD v6 alpha installed
- ✅ Integration spec validated
- ✅ Initial package.json and tsconfig.json

---

## Phase 1: Core Adapter (Week 2-3)

### Goals
- Implement BMAD manifest loading
- Parse agents and workflows from YAML
- Validate schemas strictly
- Build agent registry

### Tasks

#### 1.1 Manifest Loader (`src/adapters/bmad/manifest.ts`)

**Responsibilities:**
- Discover bmad/_cfg/manifest.yaml
- Scan for .agent.yaml and workflow.yaml files
- Parse YAML with js-yaml
- Validate against schemas (from integration spec)
- Apply customization layer merging

**Key Functions:**
```typescript
class ManifestLoader {
  async loadManifest(): Promise<Manifest>
  async loadAgents(): Promise<AgentDef[]>
  async loadWorkflows(): Promise<WorkflowDef[]>
  private async scanDirectory(dir: string, pattern: RegExp): Promise<string[]>
  private async parseAgentYaml(filePath: string): Promise<AgentDef>
  private async parseWorkflowYaml(filePath: string): Promise<WorkflowDef>
  private async applyCustomization(agent: AgentDef): Promise<AgentDef>
}
```

**Validation Rules:**
- Agent: require metadata.id, metadata.name, persona.role
- Workflow: require id, name, phase, instructions
- Triggers: must be kebab-case, no asterisks in storage
- Phase: enum [analysis, planning, solutioning, implementation, meta]

**Error Handling:**
- ParseError → log and skip invalid file
- SchemaError → log validation errors, exclude item
- Continue loading valid items

#### 1.2 Agent Registry (`src/adapters/bmad/registry.ts`)

**Responsibilities:**
- Store loaded agents in memory
- Index by ID and role
- Support querying by role for workflow routing

**Key Functions:**
```typescript
class AgentRegistry {
  register(agent: AgentDef): void
  getByRole(role: string): Agent | undefined
  getById(id: string): Agent | undefined
  list(): Agent[]
  findByCapability(capability: string): Agent[]
}
```

**Role Mapping:**
```typescript
const roleMap = {
  'pm': 'product_manager',
  'analyst': 'business_analyst',
  'architect': 'technical_architect',
  'dev': 'developer',
  'sm': 'scrum_master',
  'tea': 'test_architect',
  'tech-writer': 'technical_writer',
  'ux-designer': 'ux_designer'
};
```

#### 1.3 Type Definitions (`src/adapters/bmad/types.ts`)

**Core Types:**
```typescript
interface AgentDef {
  metadata: { id, name, title?, icon?, module? }
  persona: { role, identity?, communication_style?, principles? }
  menu: MenuEntry[]
  prompts?: Prompt[]
  critical_actions?: string[]
}

interface WorkflowDef {
  id: string
  name: string
  phase: 'analysis' | 'planning' | 'solutioning' | 'implementation' | 'meta'
  module?: string
  instructions: string | false
  checklist?: string
  template?: string
  artifacts?: Artifact[]
}

interface ExecutionPlan {
  workflow: WorkflowDef
  track: 'quick-flow' | 'method' | 'enterprise'
  phase: string
  steps: WorkflowStep[]
  agentTeam: Agent[]
  context: ExecutionContext
}

// ... see bmad_sugar_integration.yaml types section
```

#### 1.4 Main Adapter (`src/adapters/bmad/adapter.ts`)

**Responsibilities:**
- Coordinate manifest loading
- Provide public API for plugin sugar
- Build command registry

**Key Functions:**
```typescript
class BMADAdapter {
  constructor(bmadRoot: string)
  async load(): Promise<{ agents, workflows, commands }>
  async selectTrack(goal, repoContext): Promise<Track>
  async plan(task: SugarTask): Promise<ExecutionPlan>
  async execute(plan: ExecutionPlan): Promise<ExecutionResult>
}
```

### Testing (Phase 1)

**Unit Tests:**
- [ ] ManifestLoader correctly parses valid agent.yaml
- [ ] ManifestLoader rejects invalid schema
- [ ] ManifestLoader applies customization overrides
- [ ] AgentRegistry indexes agents by role
- [ ] AgentRegistry returns correct agent for role query

**Integration Tests:**
- [ ] Load real BMAD installation
- [ ] Parse all BMM agents successfully
- [ ] Build complete command registry

### Deliverables
- ✅ ManifestLoader with schema validation
- ✅ AgentRegistry with role-based lookup
- ✅ Type definitions matching integration spec
- ✅ BMADAdapter coordinator
- ✅ Unit tests passing (>90% coverage)

---

## Phase 2: Track Selection & Planning (Week 4)

### Goals
- Implement 3-track selection logic
- Create workflow routing system
- Build agent team assembly

### Tasks

#### 2.1 Track Selector (`src/adapters/bmad/track-selector.ts`)

**Selection Algorithm:**
```typescript
class TrackSelector {
  select(goal: string, repoContext: RepoContext): Track {
    // Quick Flow: small, clear, bug fix
    if (this.isQuickFlow(goal, repoContext)) {
      return {
        id: 'quick-flow',
        rationale: 'Small change with clear scope',
        workflows: ['create-story', 'dev-story'],
        skipWorkflows: ['prd', 'architecture']
      };
    }

    // Enterprise: compliance, security, mission-critical
    if (this.isEnterprise(goal, repoContext)) {
      return {
        id: 'enterprise',
        rationale: 'Mission-critical with compliance needs',
        workflows: ['prd', 'architecture', 'security-design', 'test-architecture'],
        agents: ['pm', 'architect', 'dev', 'tea', 'security']
      };
    }

    // Method: default for products/platforms
    return {
      id: 'method',
      rationale: 'Standard product development',
      workflows: ['prd', 'epic-breakdown', 'architecture', 'create-story'],
      agents: ['pm', 'analyst', 'architect', 'dev', 'sm', 'ux']
    };
  }

  private isQuickFlow(goal: string, repo: RepoContext): boolean {
    const keywords = ['fix', 'bug', 'hotfix', 'patch', 'small'];
    const hasKeyword = keywords.some(kw => goal.toLowerCase().includes(kw));
    const smallDiff = repo.gitDiffLines < 100;
    const fewFiles = repo.modifiedFiles?.length <= 3;

    return hasKeyword && smallDiff && fewFiles;
  }

  private isEnterprise(goal: string, repo: RepoContext): boolean {
    const keywords = ['compliance', 'hipaa', 'soc2', 'security', 'audit', 'enterprise'];
    const hasKeyword = keywords.some(kw => goal.toLowerCase().includes(kw));
    const hasComplianceMarkers = repo.files?.some(f =>
      f.includes('compliance') || f.includes('security')
    );

    return hasKeyword || hasComplianceMarkers || repo.missionCritical;
  }
}
```

#### 2.2 Workflow Router

**Responsibilities:**
- Map commands to workflows
- Resolve workflow paths
- Determine next workflow in phase sequence

**Key Logic:**
```typescript
class WorkflowRouter {
  resolveWorkflow(trigger: string): WorkflowDef | null
  getWorkflowsForPhase(phase: Phase, track: Track): WorkflowDef[]
  getNextWorkflow(currentWorkflow: WorkflowDef, track: Track): WorkflowDef | null
}
```

**Phase Sequences:**
```typescript
const phaseSequences = {
  'quick-flow': {
    implementation: ['create-story', 'dev-story', 'code-review']
  },
  'method': {
    analysis: ['brainstorm-project', 'domain-research'],
    planning: ['prd', 'epic-breakdown', 'user-stories'],
    solutioning: ['architecture', 'ux-design'],
    implementation: ['create-story', 'dev-story', 'sprint-planning']
  },
  'enterprise': {
    analysis: ['brainstorm-project', 'risk-assessment'],
    planning: ['prd', 'epic-breakdown', 'security-requirements'],
    solutioning: ['architecture', 'security-design', 'test-architecture'],
    implementation: ['create-story', 'dev-story', 'security-review']
  }
};
```

#### 2.3 Agent Team Assembly

**Responsibilities:**
- Select agents based on track and phase
- Support party-mode team assembly
- Handle agent capability matching

**Key Logic:**
```typescript
class TeamAssembler {
  assembleTeam(workflow: WorkflowDef, track: Track, phase: Phase): Agent[] {
    const baseTeam = this.getBaseTeam(track, phase);
    const workflowSpecific = this.getWorkflowAgents(workflow);

    return [...new Set([...baseTeam, ...workflowSpecific])];
  }

  private getBaseTeam(track: Track, phase: Phase): string[] {
    const teams = {
      'quick-flow': {
        implementation: ['dev', 'sm']
      },
      'method': {
        analysis: ['analyst', 'pm'],
        planning: ['pm', 'analyst', 'architect'],
        solutioning: ['architect', 'tea'],
        implementation: ['dev', 'sm', 'tech-writer']
      },
      'enterprise': {
        planning: ['pm', 'analyst', 'architect', 'tea'],
        solutioning: ['architect', 'tea', 'security'],
        implementation: ['dev', 'sm', 'tea', 'security']
      }
    };

    return teams[track]?.[phase] || [];
  }
}
```

### Testing (Phase 2)

**Acceptance Tests:**
- [ ] init-track-selection-quick-flow (bug fix → quick-flow)
- [ ] init-track-selection-method (new module → method)
- [ ] init-track-selection-enterprise (HIPAA → enterprise)
- [ ] Track selector accuracy >90%

**Unit Tests:**
- [ ] TrackSelector.isQuickFlow detects small changes
- [ ] TrackSelector.isEnterprise detects compliance keywords
- [ ] WorkflowRouter resolves correct workflow for trigger
- [ ] TeamAssembler returns correct agents for phase

### Deliverables
- ✅ TrackSelector with heuristics
- ✅ WorkflowRouter with phase sequences
- ✅ TeamAssembler with track-based logic
- ✅ Acceptance tests passing (init-track-selection-*)

---

## Phase 3: Workflow Execution (Week 5-6)

### Goals
- Implement workflow step execution
- Build context stitching system
- Create artifact generation
- Support party-mode orchestration

### Tasks

#### 3.1 Workflow Executor (`src/adapters/bmad/execute.ts`)

**Responsibilities:**
- Execute workflow steps sequentially
- Route steps to appropriate agents
- Capture and persist artifacts
- Handle errors and retries

**Key Implementation:**
```typescript
class WorkflowExecutor {
  async execute(plan: ExecutionPlan, registry: AgentRegistry): Promise<ExecutionResult> {
    const artifacts: Artifact[] = [];
    const logs: LogEntry[] = [];
    const context = { ...plan.context };

    for (const step of plan.steps) {
      try {
        // Select agent for step
        const agent = registry.getByRole(step.requiredRole);
        if (!agent) throw new AgentNotFoundError(step.requiredRole);

        // Load instructions
        const instructions = await this.loadInstructions(step, plan.workflow);

        // Build prompt with context
        const prompt = await this.buildPrompt(step, instructions, context);

        // Execute step (integrate with Sugar's agent system)
        const result = await this.executeStep(agent, prompt, step);

        // Capture artifacts
        artifacts.push(...result.artifacts);

        // Update context
        this.updateContext(context, result);

        // Log success
        logs.push({
          step: step.id,
          agent: agent.metadata.id,
          status: 'completed',
          duration_ms: result.duration,
          timestamp: Date.now()
        });

      } catch (error) {
        logs.push({
          step: step.id,
          status: 'failed',
          error: error.message,
          timestamp: Date.now()
        });

        if (!step.optional) {
          return { status: 'failed', artifacts, logs, error };
        }
      }
    }

    return { status: 'completed', artifacts, logs };
  }

  private async loadInstructions(step: WorkflowStep, workflow: WorkflowDef): Promise<string> {
    // Load from workflow.instructions path
    // Resolve {installed_path} variable
    // Return instructions content
  }

  private async buildPrompt(step: WorkflowStep, instructions: string, context: ExecutionContext): Promise<string> {
    // Replace variables in instructions
    // Inject context (repo_scan, previous artifacts, etc)
    // Format for agent consumption
  }

  private updateContext(context: ExecutionContext, result: StepResult): void {
    // Add new artifacts to context
    // Update workflow state
    // Persist to .bmad/state.yaml if needed
  }
}
```

#### 3.2 Context Stitching

**Context Bridge:**
```typescript
class ContextBridge {
  async gatherContext(task: SugarTask): Promise<ExecutionContext> {
    return {
      project_meta: await this.getProjectMeta(),
      repo_scan: await this.scanRepository(),
      current_story: await this.getCurrentStory(),
      tech_spec: await this.getTechSpec(),
      workflow_state: await this.getWorkflowState()
    };
  }

  private async scanRepository(): Promise<RepoContext> {
    // Use plugin sugar's repo scanning
    // Return: languages, frameworks, file count, git status
  }

  private async getWorkflowState(): Promise<WorkflowState> {
    // Load .bmad/state.yaml
    // Return: current_track, phase, completed_workflows
  }
}
```

**Artifact Templates:**
```typescript
class ArtifactGenerator {
  async generatePRD(inputs: PRDInputs, template: string): Promise<Artifact> {
    // Load template from workflow
    // Replace variables
    // Generate PRD.md
    // Return artifact metadata
  }

  async generateStoryContext(story: Story, repo: RepoContext): Promise<Artifact> {
    // Use story-context/context-template.xml
    // Inject story, repo, tech_spec
    // Generate story_context.xml
  }
}
```

#### 3.3 Party Mode Orchestration

**Multi-Agent Collaboration:**
```typescript
class PartyModeOrchestrator {
  async orchestrate(topic: string, agents: Agent[]): Promise<PartyModeResult> {
    const conversation: Message[] = [];
    let round = 0;
    const maxRounds = 10;

    while (round < maxRounds && !this.hasConsensus(conversation)) {
      for (const agent of agents) {
        const prompt = this.buildPartyPrompt(agent, topic, conversation);
        const response = await this.invokeAgent(agent, prompt);

        conversation.push({
          agent: agent.metadata.name,
          role: agent.persona.role,
          message: response,
          round
        });

        // Check for @mentions, route accordingly
        const mentions = this.extractMentions(response);
        if (mentions.length > 0) {
          await this.handleMentions(mentions, agents, conversation);
        }
      }
      round++;
    }

    // Synthesize consensus (PM or SM)
    const synthesizer = agents.find(a => a.persona.role === 'pm' || a.persona.role === 'sm');
    const consensus = await this.synthesizeConsensus(synthesizer, conversation);

    return {
      topic,
      rounds: round,
      participants: agents.map(a => a.metadata.name),
      conversation,
      consensus,
      actionItems: this.extractActionItems(conversation)
    };
  }
}
```

### Testing (Phase 3)

**Acceptance Tests:**
- [ ] full-method-prd-workflow (generates prd.md, requirements.yaml)
- [ ] party-mode-orchestration (multi-agent consensus)
- [ ] workflow-execution-with-artifacts (artifacts created)

**Integration Tests:**
- [ ] Execute create-story workflow end-to-end
- [ ] Generate story_context.xml with real data
- [ ] Party mode with 3+ agents produces consensus

### Deliverables
- ✅ WorkflowExecutor with step-by-step execution
- ✅ ContextBridge for gathering project context
- ✅ ArtifactGenerator for document templates
- ✅ PartyModeOrchestrator for multi-agent collaboration
- ✅ Acceptance tests passing (workflow execution)

---

## Phase 4: Plugin Sugar Integration (Week 7)

### Goals
- Integrate BMADAdapter with plugin sugar
- Convert BMAD workflows → Sugar tasks
- Map BMAD agents → Sugar personas
- Enable autonomous task creation

### Tasks

#### 4.1 Task Factory (`src/sugar-integration/task-factory.ts`)

**Responsibilities:**
- Convert WorkflowDef → SugarTask
- Extract inputs/outputs
- Map to Sugar task schema

```typescript
class SugarTaskFactory {
  createTask(workflow: WorkflowDef, track: Track, context: ExecutionContext): SugarTask {
    return {
      id: `bmad:${workflow.module}:${workflow.id}`,
      name: workflow.name,
      description: this.generateDescription(workflow, track),
      phase: workflow.phase,
      inputs: this.extractInputs(workflow),
      outputs: this.extractOutputs(workflow),
      agents: this.getRequiredAgents(workflow, track),
      priority: this.calculatePriority(workflow, track),
      metadata: {
        bmad_workflow: workflow.id,
        track,
        namespace: this.buildNamespace(workflow)
      }
    };
  }

  private extractInputs(workflow: WorkflowDef): TaskInput[] {
    // Parse workflow.yaml for required inputs
    // Map to Sugar's input schema
  }

  private extractOutputs(workflow: WorkflowDef): TaskOutput[] {
    // Parse workflow.artifacts
    // Map to Sugar's output schema
  }
}
```

#### 4.2 Agent Mapper (`src/sugar-integration/agent-mapper.ts`)

**Responsibilities:**
- Map BMAD agents → Sugar personas
- Translate capabilities
- Register in Sugar's agent system

```typescript
class SugarAgentMapper {
  mapAgent(bmadAgent: AgentDef): SugarPersona {
    return {
      id: bmadAgent.metadata.id,
      name: bmadAgent.metadata.name,
      role: this.mapRole(bmadAgent.persona.role),
      capabilities: this.extractCapabilities(bmadAgent),
      communicationStyle: bmadAgent.persona.communication_style,
      principles: bmadAgent.persona.principles,
      commands: this.mapCommands(bmadAgent.menu)
    };
  }

  private mapRole(bmadRole: string): string {
    const roleMap = {
      'pm': 'product_manager',
      'analyst': 'business_analyst',
      'architect': 'technical_architect',
      'dev': 'developer',
      // ... see ontology_map in integration spec
    };
    return roleMap[bmadRole] || bmadRole;
  }

  private extractCapabilities(agent: AgentDef): string[] {
    // Extract from agent.menu triggers
    // Map to Sugar capability taxonomy
  }
}
```

#### 4.3 Plugin Entry Point (`src/index.ts`)

**Plugin Registration:**
```typescript
import { BMADAdapter } from './adapters/bmad';
import { SugarTaskFactory } from './sugar-integration/task-factory';
import { SugarAgentMapper } from './sugar-integration/agent-mapper';

export default {
  name: 'bmad-sugar-integration',
  version: '1.0.0',

  async onLoad(sugar: SugarRuntime) {
    // Initialize BMAD adapter
    const bmadRoot = path.join(sugar.projectRoot, 'bmad');
    const adapter = new BMADAdapter(bmadRoot);

    // Load BMAD artifacts
    const { agents, workflows, commands } = await adapter.load();

    // Register agents with Sugar
    const agentMapper = new SugarAgentMapper();
    agents.forEach(agent => {
      const persona = agentMapper.mapAgent(agent);
      sugar.registerPersona(persona);
    });

    // Register workflows as task templates
    const taskFactory = new SugarTaskFactory();
    workflows.forEach(workflow => {
      const taskTemplate = taskFactory.createTaskTemplate(workflow);
      sugar.registerTaskTemplate(taskTemplate);
    });

    // Register commands
    commands.forEach(cmd => {
      sugar.registerCommand(cmd.trigger, async (args) => {
        const task = taskFactory.createTask(cmd.workflow, args);
        return await sugar.executeTask(task);
      });
    });

    console.log('✓ BMAD integration loaded:', {
      agents: agents.length,
      workflows: workflows.length,
      commands: commands.length
    });
  },

  async onTaskRequest(goal: string, sugar: SugarRuntime) {
    // Autonomous task creation from goal
    const adapter = sugar.getAdapter('bmad');
    const repoContext = await sugar.scanRepository();

    // Select track
    const track = await adapter.selectTrack(goal, repoContext);

    // Plan workflow sequence
    const plan = await adapter.plan({
      goal,
      track,
      context: await sugar.gatherContext()
    });

    // Create Sugar tasks from plan
    const tasks = plan.steps.map(step =>
      this.taskFactory.createTask(step, plan.track, plan.context)
    );

    // Submit to Sugar queue
    for (const task of tasks) {
      await sugar.submitTask(task);
    }

    return {
      track: track.id,
      tasksCreated: tasks.length,
      nextTask: tasks[0]
    };
  }
};
```

### Testing (Phase 4)

**Integration Tests:**
- [ ] Plugin loads successfully in Sugar runtime
- [ ] BMAD agents registered as Sugar personas
- [ ] Commands trigger workflow execution
- [ ] Tasks created autonomously from goal

### Deliverables
- ✅ SugarTaskFactory (BMAD → Sugar task conversion)
- ✅ SugarAgentMapper (BMAD → Sugar persona mapping)
- ✅ Plugin entry point with onLoad/onTaskRequest hooks
- ✅ Full integration working in Sugar environment

---

## Phase 5: Customization & Ops (Week 8)

### Goals
- Implement customization layer
- Add telemetry
- Enforce idempotency
- Security hardening

### Tasks

#### 5.1 Customization Layer

**Merge Logic:**
```typescript
class CustomizationMerger {
  async applyCustomization(agent: AgentDef): Promise<AgentDef> {
    const customizePath = this.getCustomizePath(agent);
    if (!fs.existsSync(customizePath)) return agent;

    const customize = await this.loadCustomization(customizePath);

    return {
      ...agent,
      persona: {
        ...agent.persona,
        ...customize.persona // Override persona fields
      },
      menu: this.mergeMenu(agent.menu, customize.menu)
    };
  }

  private mergeMenu(defaultMenu: MenuEntry[], customMenu?: MenuEntry[]): MenuEntry[] {
    if (!customMenu) return defaultMenu;

    const merged = [...defaultMenu];
    customMenu.forEach(custom => {
      const index = merged.findIndex(m => m.trigger === custom.trigger);
      if (index >= 0) {
        merged[index] = { ...merged[index], ...custom }; // Override
      } else {
        merged.push(custom); // Add new
      }
    });

    return merged;
  }
}
```

#### 5.2 Telemetry

**Event Emission:**
```typescript
class TelemetryEmitter {
  emit(event: string, data: any): void {
    const entry = {
      event,
      data,
      timestamp: Date.now(),
      session_id: this.sessionId
    };

    // Write as NDJSON
    fs.appendFileSync(
      path.join(this.telemetryDir, 'events.ndjson'),
      JSON.stringify(entry) + '\n'
    );

    // Also send to Sugar telemetry if available
    this.sugar?.emitTelemetry(entry);
  }
}

// Usage
telemetry.emit('workflow_selected', {
  workflow_id: 'prd',
  track: 'method',
  phase: 'planning'
});

telemetry.emit('agent_routed', {
  agent_id: 'bmad/bmm/agents/pm.md',
  role: 'pm',
  step_id: 'gather-requirements'
});
```

#### 5.3 Idempotency

**Cache Management:**
```typescript
class IdempotencyCache {
  private computeRunKey(workflow: WorkflowDef, inputs: any, repo: RepoContext): string {
    const inputHash = this.hash(JSON.stringify(inputs));
    const repoHash = this.hash(repo.gitCommit + JSON.stringify(repo.modifiedFiles));
    return `${workflow.id}:${inputHash}:${repoHash}`;
  }

  async shouldSkipExecution(runKey: string): Promise<boolean> {
    const cached = await this.loadCache(runKey);
    if (!cached) return false;

    // Verify artifacts still exist and unchanged
    return cached.artifacts.every(artifact => {
      const exists = fs.existsSync(artifact.path);
      const hash = exists ? this.hash(fs.readFileSync(artifact.path)) : null;
      return exists && hash === artifact.hash;
    });
  }

  async cacheResult(runKey: string, result: ExecutionResult): Promise<void> {
    const cacheEntry = {
      runKey,
      timestamp: Date.now(),
      artifacts: result.artifacts.map(a => ({
        path: a.path,
        hash: this.hash(fs.readFileSync(a.path)),
        size: fs.statSync(a.path).size
      })),
      status: result.status
    };

    await this.saveCache(runKey, cacheEntry);
  }
}
```

#### 5.4 Security

**Sandboxing:**
```typescript
class SecurityValidator {
  validateFilePath(path: string, projectRoot: string): boolean {
    const allowed = [
      `${projectRoot}/bmad`,
      `${projectRoot}/.bmad`,
      projectRoot
    ];

    const denied = [
      '/etc',
      '/usr',
      os.homedir() + '/.ssh',
      os.homedir() + '/.aws'
    ];

    const resolved = path.resolve(path);

    const isAllowed = allowed.some(a => resolved.startsWith(a));
    const isDenied = denied.some(d => resolved.startsWith(d));

    return isAllowed && !isDenied;
  }

  redactSecrets(text: string): string {
    return text
      .replace(/(?i)(api[_-]?key|secret|password|token)\s*[:=]\s*['"]?([^'"\s]+)/g, '$1=$REDACTED')
      .replace(/-----BEGIN (RSA )?PRIVATE KEY-----[\s\S]+?-----END (RSA )?PRIVATE KEY-----/g, '[PRIVATE_KEY_REDACTED]');
  }
}
```

### Testing (Phase 5)

**Acceptance Tests:**
- [ ] customization-layer-override (persona override works)
- [ ] error-handling-missing-workflow (graceful error)
- [ ] Idempotency skips re-execution correctly
- [ ] Security validator blocks unauthorized paths

### Deliverables
- ✅ CustomizationMerger with update-safe merging
- ✅ TelemetryEmitter with NDJSON format
- ✅ IdempotencyCache with hash-based checking
- ✅ SecurityValidator with sandboxing
- ✅ All ops contracts implemented

---

## Phase 6: Testing & Documentation (Week 9-10)

### Goals
- Complete test suite (unit + integration + acceptance)
- Write comprehensive documentation
- Create usage examples
- Prepare for production

### Tasks

#### 6.1 Test Suite Completion

**Test Coverage Goals:**
- Unit tests: >90% coverage
- Integration tests: All major flows
- Acceptance tests: All 10 from spec
- E2E tests: Full workflows

**Test Structure:**
```
tests/
├── acceptance/
│   ├── track-selection.test.ts
│   ├── workflow-execution.test.ts
│   ├── party-mode.test.ts
│   └── customization.test.ts
├── integration/
│   ├── manifest-loading.test.ts
│   ├── workflow-routing.test.ts
│   └── sugar-integration.test.ts
├── unit/
│   ├── track-selector.test.ts
│   ├── agent-registry.test.ts
│   ├── team-assembler.test.ts
│   └── artifact-generator.test.ts
└── fixtures/
    ├── sample-agents/
    ├── sample-workflows/
    └── mock-repo-contexts/
```

#### 6.2 Documentation

**Files to Create:**

1. **README.md** - Project overview, quick start
2. **USAGE.md** - How to use BMAD with Sugar
3. **ARCHITECTURE.md** - System architecture, design decisions
4. **API.md** - BMADAdapter API reference
5. **CONFIGURATION.md** - Customization layer guide
6. **TROUBLESHOOTING.md** - Common issues and solutions

**Example Usage Documentation:**
```markdown
# Using BMAD with Plugin Sugar

## Quick Start

1. Install BMAD to your project:
   ```bash
   npx bmad-method@alpha install
   ```

2. Enable plugin in Sugar

3. Let Sugar analyze your goal and create tasks:
   ```typescript
   // Sugar automatically:
   // - Analyzes goal: "Create HIPAA-compliant patient portal"
   // - Selects track: Enterprise (compliance detected)
   // - Assembles team: PM, Architect, Dev, Security, TEA
   // - Creates tasks: PRD → Security Design → Architecture → Implementation
   ```

## Track Selection

Sugar automatically selects the optimal track:

- **Quick Flow**: Bug fixes, small changes
  - Example: "Fix login button alignment"
  - Workflows: create-story → dev-story → code-review

- **Method**: Products, platforms
  - Example: "Build analytics dashboard"
  - Workflows: PRD → Architecture → UX → Implementation

- **Enterprise**: Compliance, security
  - Example: "SOC2-compliant audit logging"
  - Workflows: PRD → Security Design → Test Architecture → Implementation

## Customization

Override agent behavior in `bmad/_cfg/agents/`:

```yaml
# bmad/_cfg/agents/bmm-pm.customize.yaml
agent:
  persona:
    communication_style: "Extremely concise, bullet points only"
```

## Party Mode

Enable multi-agent collaboration:

```typescript
await sugar.invoke('/bmad:core:workflows:party-mode', {
  topic: 'Should we use microservices or monolith?'
});

// PM, Architect, Dev, TEA deliberate → consensus
```
```

### Deliverables
- ✅ Complete test suite (>90% coverage)
- ✅ All acceptance tests passing
- ✅ Comprehensive documentation (6 docs)
- ✅ Usage examples and tutorials

---

## Success Metrics

### Functional Metrics
- ✅ All 10 acceptance tests passing
- ✅ Track selection accuracy >90%
- ✅ Workflow execution success rate >95%
- ✅ Zero module source file mutations

### Performance Metrics
- ⚡ Manifest load time <500ms
- ⚡ Track selection <100ms
- ⚡ Workflow execution start <1s
- ⚡ Cache hit rate >80% for repeated runs

### Quality Metrics
- 📊 Test coverage >90%
- 📊 Zero critical security issues
- 📊 <5% error rate in production
- 📊 Customization layer 100% preserved across updates

---

## Risk Mitigation

### Risk 1: BMAD Schema Changes
**Mitigation:**
- Pin to specific BMAD version
- Add schema version checking
- Create adapter compatibility matrix

### Risk 2: Performance Degradation
**Mitigation:**
- Implement caching aggressively
- Profile manifest loading
- Lazy-load workflow instructions

### Risk 3: Integration Complexity
**Mitigation:**
- Start with minimal Sugar integration
- Incremental feature rollout
- Extensive integration testing

### Risk 4: User Customization Conflicts
**Mitigation:**
- Validate customization files before merge
- Provide conflict resolution UI
- Detailed error messages with remediation

---

## Post-Launch (Week 11+)

### Monitoring
- Track telemetry events
- Monitor error rates
- Analyze track selection accuracy
- Measure workflow execution times

### Iteration
- Gather user feedback
- Refine track selection heuristics
- Optimize performance bottlenecks
- Enhance customization capabilities

### Future Enhancements
- GUI for customization layer
- Workflow visualization
- Advanced party-mode features
- Cross-project BMAD context sharing

---

## Next Steps

1. **Review this plan** - Validate phases and timeline
2. **Setup Phase 0** - Create project structure, install BMAD
3. **Begin Phase 1** - Implement core adapter (manifest loading)
4. **Daily standups** - Track progress, adjust plan as needed

Ready to begin implementation? Let me know which phase to start with!
