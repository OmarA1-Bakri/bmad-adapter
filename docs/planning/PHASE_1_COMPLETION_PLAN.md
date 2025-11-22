# Phase 1 Completion Plan - From 60% to 100%

**Current Status**: 60% Complete (Work Critic Assessment)
**Target**: 100% Phase 1 Complete + Production Ready
**Estimated Time**: 4 weeks (80 hours)
**Start Date**: 2025-11-10

---

## Executive Summary

This plan addresses the 6 CRITICAL issues, 3 MAJOR issues, and completes the missing 40% of Phase 1 implementation identified by the work-critic review.

### Success Criteria

- ✅ All 6 CRITICAL issues fixed
- ✅ All stub methods either implemented or properly throw errors
- ✅ 90% test coverage achieved
- ✅ Works with real BMAD installation
- ✅ Type safety maintained at 9.6/10
- ✅ Ready for Phase 2 (Track Selection & Planning)

---

## Week 1: Fix Critical Blockers (Days 1-5)

**Goal**: Fix all 6 CRITICAL issues + dangerous stubs
**Outcome**: Code is honest about what it can/can't do

### Day 1: CRITICAL #1 - Fix AgentDef Type Conflict (8 hours)

**Issue**: Two incompatible AgentDef definitions

**Tasks**:

1. **Choose canonical definition** (1 hour)
   - Use types.ts definition as source of truth
   - Document decision in types.ts

2. **Update types.ts AgentDef** (2 hours)
   ```typescript
   export interface AgentDef extends Agent {
     sourcePath: string;
     compiledPath?: string;
     customized: boolean;
     customizePath?: string;
     loadedAt: Date;  // Add from agent-registry
   }
   ```

3. **Remove duplicate from agent-registry.ts** (1 hour)
   - Delete lines 23-43
   - Import AgentDef from types.ts
   - Update all usages

4. **Update createAgentDef method** (2 hours)
   ```typescript
   private createAgentDef(
     result: ManifestLoadResult<AgentYAML>,
     sourcePath: string
   ): AgentDef {
     return {
       ...result.data.agent,  // Spread Agent fields
       sourcePath,
       compiledPath: sourcePath.replace('.agent.yaml', '.md'),
       customized: false,
       customizePath: undefined,
       loadedAt: result.loadedAt,
     };
   }
   ```

5. **Verify compilation** (1 hour)
   - `npm run build` - must succeed
   - Check no type errors in index.ts exports

6. **Write test** (1 hour)
   ```typescript
   test('AgentDef has all required fields', () => {
     const agentDef = createTestAgentDef();
     expect(agentDef).toHaveProperty('metadata');
     expect(agentDef).toHaveProperty('persona');
     expect(agentDef).toHaveProperty('sourcePath');
     expect(agentDef).toHaveProperty('loadedAt');
   });
   ```

**Deliverable**: ✅ Single AgentDef definition used consistently

---

### Day 2: CRITICAL #2 - Fix MenuItem YAML Parsing (8 hours)

**Issue**: TypeScript expects `kind` field but BMAD YAML doesn't have it

**Tasks**:

1. **Create MenuItem parser function** (3 hours)
   ```typescript
   /**
    * Parse YAML menu item and infer kind
    */
   export function parseMenuItem(raw: unknown): MenuItem {
     if (typeof raw !== 'object' || raw === null) {
       throw new SchemaError('Invalid menu item', 'menu');
     }

     const item = raw as Record<string, unknown>;

     // Validate required fields
     if (!item.trigger || typeof item.trigger !== 'string') {
       throw new SchemaError('Menu item missing trigger', 'trigger');
     }
     if (!item.description || typeof item.description !== 'string') {
       throw new SchemaError('Menu item missing description', 'description');
     }

     // Base fields
     const base = {
       trigger: item.trigger as string,
       description: item.description as string,
       data: item.data as string | undefined,
     };

     // Infer kind from which handler exists
     if (item.workflow) {
       return {
         ...base,
         kind: 'workflow',
         workflow: item.workflow as string,
       };
     }
     if (item.exec) {
       return {
         ...base,
         kind: 'exec',
         exec: item.exec as string,
       };
     }
     if (item.action) {
       return {
         ...base,
         kind: 'action',
         action: item.action as string,
       };
     }
     if (item['validate-workflow']) {
       return {
         ...base,
         kind: 'validate-workflow',
         validateWorkflow: item['validate-workflow'] as string,
         workflow: item.workflow as string | undefined,
       };
     }

     throw new SchemaError(
       'Menu item must have one of: workflow, exec, action, validate-workflow',
       'menu'
     );
   }
   ```

2. **Add to types.ts exports** (1 hour)
   - Export parseMenuItem
   - Add comprehensive JSDoc

3. **Update isAgentYAML type guard** (2 hours)
   ```typescript
   // Validate menu items if present
   if ('menu' in agent && agent.menu !== null) {
     if (!Array.isArray(agent.menu)) return false;

     // Validate each menu item can be parsed
     for (const item of agent.menu) {
       try {
         parseMenuItem(item);
       } catch {
         return false;
       }
     }
   }
   ```

4. **Write comprehensive tests** (2 hours)
   ```typescript
   describe('parseMenuItem', () => {
     test('parses workflow item', () => {
       const yaml = {
         trigger: 'create-prd',
         description: 'Create PRD',
         workflow: 'path/to/workflow.yaml'
       };
       const result = parseMenuItem(yaml);
       expect(result.kind).toBe('workflow');
       expect(result.workflow).toBe('path/to/workflow.yaml');
     });

     test('throws on multiple handlers', () => {
       const yaml = {
         trigger: 'test',
         description: 'Test',
         workflow: 'a.yaml',
         exec: 'b.xml'
       };
       expect(() => parseMenuItem(yaml)).toThrow(SchemaError);
     });

     test('throws on no handlers', () => {
       const yaml = {
         trigger: 'test',
         description: 'Test'
       };
       expect(() => parseMenuItem(yaml)).toThrow(SchemaError);
     });
   });
   ```

**Deliverable**: ✅ MenuItem parsing works with real BMAD YAML

---

### Day 3: CRITICAL #3-5 - Fix Dangerous Stubs (8 hours)

**Issue**: Stub methods return fake success instead of throwing errors

**Tasks**:

1. **Create NotImplementedError class** (1 hour)
   ```typescript
   // Add to types.ts
   export class NotImplementedError extends BMADError {
     constructor(
       public readonly method: string,
       public readonly reason?: string
     ) {
       super(
         `Method '${method}' is not yet implemented${reason ? ': ' + reason : ''}`,
         'NOT_IMPLEMENTED'
       );
       this.name = 'NotImplementedError';

       if (Error.captureStackTrace) {
         Error.captureStackTrace(this, this.constructor);
       }
       Object.setPrototypeOf(this, new.target.prototype);
     }
   }
   ```

2. **Fix initialize() stub** (2 hours)
   ```typescript
   async initialize(): Promise<void> {
     if (this.initialized) {
       this.log('Already initialized, skipping');
       return;
     }

     this.log('Initializing BMAD adapter...');

     try {
       throw new NotImplementedError(
         'initialize',
         'Full initialization requires: manifest loading, agent discovery, workflow indexing. See PHASE_1_COMPLETION_PLAN.md for implementation details.'
       );
     } catch (error) {
       if (error instanceof NotImplementedError) {
         throw error;
       }
       throw new BMADError(
         `Failed to initialize BMAD adapter: ${(error as Error).message}`,
         'INIT_ERROR'
       );
     }
   }
   ```

3. **Fix planExecution() stub** (2 hours)
   ```typescript
   async planExecution(options: {
     track: Track;
     phase: Phase;
     context: ExecutionContext;
   }): Promise<ExecutionPlan> {
     this.ensureInitialized();

     const { track, phase } = options;

     // Validate inputs
     if (!isValidTrack(track)) {
       throw new SchemaError(
         `Invalid track: ${track}. Must be one of: ${TRACKS.join(', ')}`,
         'track'
       );
     }
     if (!isValidPhase(phase)) {
       throw new SchemaError(
         `Invalid phase: ${phase}. Must be one of: ${PHASES.join(', ')}`,
         'phase'
       );
     }

     this.log(`Planning execution for track=${track}, phase=${phase}`);

     throw new NotImplementedError(
       'planExecution',
       'Execution planning requires: workflow discovery, agent team assembly, step generation. See Week 2-3 tasks.'
     );
   }
   ```

4. **Fix executeWorkflow() stub** (2 hours)
   ```typescript
   async executeWorkflow(options: WorkflowExecutionOptions): Promise<ExecutionResult> {
     this.ensureInitialized();

     const { workflow, phase } = options;

     this.log(`Executing workflow: ${workflow.name} (phase: ${phase})`);

     throw new NotImplementedError(
       'executeWorkflow',
       'Workflow execution requires: step executor, context bridge, artifact generator. See Phase 3 plan.'
     );
   }
   ```

5. **Write tests for error throwing** (1 hour)
   ```typescript
   describe('BMADAdapter stubs', () => {
     test('initialize throws NotImplementedError', async () => {
       const adapter = new BMADAdapter({ rootPath: '/test' });
       await expect(adapter.initialize()).rejects.toThrow(NotImplementedError);
     });

     test('planExecution throws NotImplementedError', async () => {
       const adapter = new BMADAdapter({ rootPath: '/test' });
       const context = createTestContext();
       await expect(
         adapter.planExecution({ track: 'method', phase: 'analysis', context })
       ).rejects.toThrow('ensureInitialized');
     });
   });
   ```

**Deliverable**: ✅ Stubs fail loudly and honestly

---

### Day 4: CRITICAL #6 - Document Sugar Integration Scope (4 hours) + MAJOR #1 - Fix Customization Merge (4 hours)

#### Part 1: Sugar Integration Scope (4 hours)

**Issue**: No Plugin Sugar integration exists

**Tasks**:

1. **Create Phase 4 scope document** (2 hours)
   ```markdown
   # Phase 4: Plugin Sugar Integration (NOT in Phase 1)

   ## Out of Scope for Phase 1

   Phase 1 is the BMAD adapter only. Sugar integration is Phase 4.

   ## Phase 4 Components (Future)

   1. SugarTaskFactory - Convert BMAD workflows to Sugar tasks
   2. SugarAgentMapper - Map BMAD agents to Sugar personas
   3. ContextBridge - Gather execution context
   4. Plugin entry point

   ## Phase 1 Provides

   - Type-safe YAML loading
   - Agent registry with customization
   - Track selection logic
   - Foundation for Phase 4 integration
   ```

2. **Update PROGRESS_SUMMARY.md** (1 hour)
   - Clarify Phase 1 scope
   - Mark Sugar integration as Phase 4
   - Set realistic expectations

3. **Update package.json with clear description** (1 hour)
   ```json
   {
     "name": "bmad-adapter",
     "description": "Phase 1: BMAD YAML adapter (Sugar integration in Phase 4)",
     "version": "0.6.0"  // Honest version number
   }
   ```

#### Part 2: Fix Customization Merge (4 hours)

**Issue**: Merge creates duplicates and doesn't deep merge persona

**Tasks**:

1. **Fix menu duplicate handling** (2 hours)
   ```typescript
   private mergeCustomization(base: Agent, customize: CustomizeYAML): Agent {
     const merged: Agent = { ...base };

     // ... other fields ...

     // Merge menu - replace on duplicate trigger, append new
     if (customize.menu) {
       const baseTriggers = new Map(
         (merged.menu || []).map(item => [item.trigger, item])
       );

       // Add/replace from customize
       for (const customItem of customize.menu) {
         baseTriggers.set(customItem.trigger, customItem);
       }

       merged.menu = Array.from(baseTriggers.values());
     }

     return merged;
   }
   ```

2. **Fix persona deep merge** (1 hour)
   ```typescript
   // Deep merge persona instead of replace
   if (customize.persona) {
     merged.persona = {
       role: customize.persona.role || base.persona.role,
       identity: customize.persona.identity || base.persona.identity,
       communication_style: customize.persona.communication_style || base.persona.communication_style,
       principles: customize.persona.principles || base.persona.principles,
     };
   }
   ```

3. **Write merge tests** (1 hour)
   ```typescript
   describe('Customization merge', () => {
     test('replaces duplicate menu triggers', () => {
       const base = createAgentWithMenu([
         { trigger: 'test', description: 'Base', workflow: 'base.yaml' }
       ]);
       const customize = {
         menu: [
           { trigger: 'test', description: 'Custom', workflow: 'custom.yaml' }
         ]
       };

       const merged = mergeCustomization(base, customize);
       expect(merged.menu).toHaveLength(1);
       expect(merged.menu[0].workflow).toBe('custom.yaml');
     });

     test('deep merges persona', () => {
       const base = createAgentWithPersona({
         role: 'Base Role',
         identity: 'Base Identity',
         communication_style: 'Base Style',
         principles: ['Base 1']
       });
       const customize = {
         persona: { communication_style: 'Custom Style' }
       };

       const merged = mergeCustomization(base, customize);
       expect(merged.persona.role).toBe('Base Role');
       expect(merged.persona.communication_style).toBe('Custom Style');
     });
   });
   ```

**Deliverable**: ✅ Customization merge follows BMAD spec

---

### Day 5: Write Critical Test Suite (8 hours)

**Goal**: 30% test coverage on critical paths

**Tasks**:

1. **Setup test infrastructure** (1 hour)
   - Create `tests/adapters/bmad/` directory
   - Create test fixtures in `tests/fixtures/`
   - Add test YAML files

2. **Type guard tests** (2 hours)
   ```typescript
   // tests/adapters/bmad/type-guards.test.ts
   describe('Type Guards', () => {
     describe('isAgentYAML', () => {
       test('accepts valid agent YAML', () => {
         const valid = {
           agent: {
             metadata: {
               id: 'bmad/bmm/agents/pm.md',
               name: 'John',
               title: 'PM',
               icon: '📋',
               module: 'bmm'
             },
             persona: {
               role: 'Product Manager',
               identity: 'Senior PM',
               communication_style: 'Professional',
               principles: ['User-centric', 'Data-driven', 'Collaborative']
             }
           }
         };
         expect(isAgentYAML(valid)).toBe(true);
       });

       test('rejects missing metadata fields', () => {
         const invalid = {
           agent: {
             metadata: { id: 'test' },  // Missing other fields
             persona: { /* ... */ }
           }
         };
         expect(isAgentYAML(invalid)).toBe(false);
       });
     });
   });
   ```

3. **ManifestLoader tests** (2 hours)
   ```typescript
   // tests/adapters/bmad/manifest-loader.test.ts
   describe('ManifestLoader', () => {
     test('loads valid agent YAML', async () => {
       const loader = new ManifestLoader({ rootPath: '/test' });
       // Mock file read
       const result = await loader.loadAgent('agents/test.agent.yaml');
       expect(result.data).toHaveProperty('agent');
     });

     test('throws FileNotFoundError for missing file', async () => {
       const loader = new ManifestLoader({ rootPath: '/test' });
       await expect(
         loader.loadAgent('nonexistent.yaml')
       ).rejects.toThrow(FileNotFoundError);
     });
   });
   ```

4. **AgentRegistry tests** (2 hours)
   ```typescript
   // tests/adapters/bmad/agent-registry.test.ts
   describe('AgentRegistry', () => {
     test('registers agent and indexes by role', async () => {
       const registry = new AgentRegistry({ rootPath: '/test' });
       // Mock registration
       const agent = await registry.registerAgent('bmm', 'pm');

       const found = registry.findByRole('Product Manager');
       expect(found).toEqual(agent);
     });

     test('applies customization correctly', async () => {
       // Test customization merge
     });
   });
   ```

5. **BMADAdapter tests** (1 hour)
   ```typescript
   // tests/adapters/bmad/adapter.test.ts
   describe('BMADAdapter', () => {
     test('throws on uninitialized access', async () => {
       const adapter = new BMADAdapter({ rootPath: '/test' });
       const context = createTestContext();

       await expect(
         adapter.planExecution({ track: 'method', phase: 'analysis', context })
       ).rejects.toThrow('not initialized');
     });

     test('track selection uses criteria correctly', async () => {
       const adapter = new BMADAdapter({ rootPath: '/test' });

       const track = await adapter.selectTrack({
         repoContext: {},
         estimatedLOC: 50,
         complexity: 2
       });

       expect(track.id).toBe('quick-flow');
     });
   });
   ```

**Deliverable**: ✅ 30% test coverage, critical paths tested

---

## Week 2: Complete Core Implementation (Days 6-10)

**Goal**: Implement initialize(), workflow discovery, agent discovery
**Outcome**: Adapter actually loads and indexes BMAD artifacts

### Day 6: Implement Agent Discovery (8 hours)

**Tasks**:

1. **Create AgentDiscovery class** (4 hours)
   ```typescript
   // src/adapters/bmad/agent-discovery.ts

   export class AgentDiscovery {
     constructor(private rootPath: string) {}

     /**
      * Scan for all agent YAML files in a module
      */
     async discoverAgents(module: string): Promise<string[]> {
       const agentDir = `${this.rootPath}/src/modules/${module}/agents`;

       try {
         const files = await fs.readdir(agentDir);
         return files
           .filter(f => f.endsWith('.agent.yaml'))
           .map(f => `${agentDir}/${f}`);
       } catch (error) {
         if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
           return [];
         }
         throw error;
       }
     }

     /**
      * Discover all modules
      */
     async discoverModules(): Promise<string[]> {
       const modulesDir = `${this.rootPath}/src/modules`;

       try {
         const entries = await fs.readdir(modulesDir, { withFileTypes: true });
         return entries
           .filter(e => e.isDirectory())
           .map(e => e.name);
       } catch (error) {
         return [];
       }
     }

     /**
      * Discover all agents across all modules
      */
     async discoverAllAgents(): Promise<Map<string, string[]>> {
       const modules = await this.discoverModules();
       const result = new Map<string, string[]>();

       for (const module of modules) {
         const agents = await this.discoverAgents(module);
         if (agents.length > 0) {
           result.set(module, agents);
         }
       }

       return result;
     }
   }
   ```

2. **Add to exports** (1 hour)
   - Export from index.ts
   - Add JSDoc

3. **Write tests** (3 hours)
   ```typescript
   describe('AgentDiscovery', () => {
     test('discovers agents in module', async () => {
       const discovery = new AgentDiscovery('/test');
       // Mock fs.readdir
       const agents = await discovery.discoverAgents('bmm');
       expect(agents).toContain('pm.agent.yaml');
     });
   });
   ```

**Deliverable**: ✅ Agent discovery working

---

### Day 7: Implement Workflow Discovery (8 hours)

**Tasks**:

1. **Create WorkflowDiscovery class** (4 hours)
   ```typescript
   // src/adapters/bmad/workflow-discovery.ts

   export class WorkflowDiscovery {
     constructor(private rootPath: string) {}

     /**
      * Scan for workflow.yaml files in a module
      */
     async discoverWorkflows(module: string): Promise<string[]> {
       const workflowsDir = `${this.rootPath}/bmad/${module}/workflows`;

       try {
         const entries = await fs.readdir(workflowsDir, { withFileTypes: true });
         const workflows: string[] = [];

         for (const entry of entries) {
           if (entry.isDirectory()) {
             const workflowFile = `${workflowsDir}/${entry.name}/workflow.yaml`;
             try {
               await fs.access(workflowFile);
               workflows.push(workflowFile);
             } catch {
               // Skip directories without workflow.yaml
             }
           }
         }

         return workflows;
       } catch (error) {
         if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
           return [];
         }
         throw error;
       }
     }

     /**
      * Discover all workflows
      */
     async discoverAllWorkflows(): Promise<Map<string, string[]>> {
       const modules = await this.discoverModules();
       const result = new Map<string, string[]>();

       for (const module of modules) {
         const workflows = await this.discoverWorkflows(module);
         if (workflows.length > 0) {
           result.set(module, workflows);
         }
       }

       return result;
     }

     private async discoverModules(): Promise<string[]> {
       const bmadDir = `${this.rootPath}/bmad`;
       try {
         const entries = await fs.readdir(bmadDir, { withFileTypes: true });
         return entries
           .filter(e => e.isDirectory() && !e.name.startsWith('_'))
           .map(e => e.name);
       } catch {
         return [];
       }
     }
   }
   ```

2. **Create WorkflowRegistry** (3 hours)
   ```typescript
   // src/adapters/bmad/workflow-registry.ts

   export class WorkflowRegistry {
     private workflows = new Map<string, WorkflowDef>();
     private moduleIndex = new Map<string, string[]>();
     private phaseIndex = new Map<Phase, string[]>();

     register(workflow: WorkflowDef): void {
       this.workflows.set(workflow.id, workflow);

       // Index by module
       if (!this.moduleIndex.has(workflow.module)) {
         this.moduleIndex.set(workflow.module, []);
       }
       this.moduleIndex.get(workflow.module)!.push(workflow.id);

       // Index by phase
       if (!this.phaseIndex.has(workflow.phase)) {
         this.phaseIndex.set(workflow.phase, []);
       }
       this.phaseIndex.get(workflow.phase)!.push(workflow.id);
     }

     findById(id: string): WorkflowDef | undefined {
       return this.workflows.get(id);
     }

     findByModule(module: string): WorkflowDef[] {
       const ids = this.moduleIndex.get(module) || [];
       return ids.map(id => this.workflows.get(id)!);
     }

     findByPhase(phase: Phase): WorkflowDef[] {
       const ids = this.phaseIndex.get(phase) || [];
       return ids.map(id => this.workflows.get(id)!);
     }

     listAll(): WorkflowDef[] {
       return Array.from(this.workflows.values());
     }
   }
   ```

3. **Write tests** (1 hour)

**Deliverable**: ✅ Workflow discovery and registry

---

### Day 8: Implement Full initialize() (8 hours)

**Tasks**:

1. **Update BMADAdapter with discovery** (4 hours)
   ```typescript
   export class BMADAdapter {
     private readonly agentDiscovery: AgentDiscovery;
     private readonly workflowDiscovery: WorkflowDiscovery;
     private readonly workflowRegistry: WorkflowRegistry;

     constructor(options: BMADAdapterOptions) {
       // ... existing code ...
       this.agentDiscovery = new AgentDiscovery(this.rootPath);
       this.workflowDiscovery = new WorkflowDiscovery(this.rootPath);
       this.workflowRegistry = new WorkflowRegistry();
     }

     async initialize(): Promise<void> {
       if (this.initialized) {
         this.log('Already initialized, skipping');
         return;
       }

       this.log('Initializing BMAD adapter...');

       try {
         // Discover and load agents
         this.log('Discovering agents...');
         const agentMap = await this.agentDiscovery.discoverAllAgents();

         for (const [module, agentPaths] of agentMap) {
           this.log(`Loading ${agentPaths.length} agents from ${module}...`);

           for (const agentPath of agentPaths) {
             try {
               const agentName = path.basename(agentPath, '.agent.yaml');
               await this.registry.registerAgent(module, agentName);
               this.log(`  ✓ Registered ${module}/${agentName}`);
             } catch (error) {
               this.log(`  ✗ Failed to load ${agentPath}: ${error}`);
               // Continue with other agents
             }
           }
         }

         // Discover and load workflows
         this.log('Discovering workflows...');
         const workflowMap = await this.workflowDiscovery.discoverAllWorkflows();

         for (const [module, workflowPaths] of workflowMap) {
           this.log(`Loading ${workflowPaths.length} workflows from ${module}...`);

           for (const workflowPath of workflowPaths) {
             try {
               const result = await this.loader.loadWorkflow(workflowPath);
               const workflowDef: WorkflowDef = {
                 ...result.data,
                 id: result.data.name,
                 module,
                 phase: this.inferPhaseFromPath(workflowPath),
                 sourcePath: workflowPath,
               };
               this.workflowRegistry.register(workflowDef);
               this.log(`  ✓ Registered ${module}/${result.data.name}`);
             } catch (error) {
               this.log(`  ✗ Failed to load ${workflowPath}: ${error}`);
             }
           }
         }

         this.initialized = true;

         const stats = this.getStats();
         this.log(`Initialization complete: ${stats.registryStats.totalAgents} agents, ${this.workflowRegistry.listAll().length} workflows`);

       } catch (error) {
         throw new BMADError(
           `Failed to initialize BMAD adapter: ${(error as Error).message}`,
           'INIT_ERROR'
         );
       }
     }

     private inferPhaseFromPath(workflowPath: string): Phase {
       const name = workflowPath.toLowerCase();
       if (name.includes('analysis')) return 'analysis';
       if (name.includes('planning') || name.includes('prd')) return 'planning';
       if (name.includes('solution') || name.includes('arch')) return 'solutioning';
       return 'implementation';
     }
   }
   ```

2. **Add workflow access methods** (2 hours)
   ```typescript
   getWorkflowRegistry(): WorkflowRegistry {
     this.ensureInitialized();
     return this.workflowRegistry;
   }

   findWorkflow(id: string): WorkflowDef | undefined {
     this.ensureInitialized();
     return this.workflowRegistry.findById(id);
   }

   listWorkflows(): WorkflowDef[] {
     this.ensureInitialized();
     return this.workflowRegistry.listAll();
   }
   ```

3. **Update exports** (1 hour)
   - Export WorkflowRegistry
   - Export discovery classes
   - Update JSDoc

4. **Write integration tests** (1 hour)
   ```typescript
   describe('BMADAdapter initialization', () => {
     test('loads agents and workflows', async () => {
       const adapter = new BMADAdapter({ rootPath: '/path/to/real/bmad' });
       await adapter.initialize();

       const stats = adapter.getStats();
       expect(stats.registryStats.totalAgents).toBeGreaterThan(0);

       const workflows = adapter.listWorkflows();
       expect(workflows.length).toBeGreaterThan(0);
     });
   });
   ```

**Deliverable**: ✅ Full initialize() implementation

---

### Day 9-10: Improve Track Selection (16 hours)

**Tasks**:

1. **Add keyword detection** (4 hours)
   ```typescript
   private detectKeywords(context: ExecutionContext): {
     bugFix: boolean;
     compliance: boolean;
     security: boolean;
     architecture: boolean;
   } {
     const goal = context.project_meta.goal.toLowerCase();

     return {
       bugFix: /\b(fix|bug|hotfix|patch)\b/.test(goal),
       compliance: /\b(compliance|hipaa|gdpr|sox|pci)\b/.test(goal),
       security: /\b(security|secure|auth|encrypt|vulnerability)\b/.test(goal),
       architecture: /\b(architecture|arch|redesign|refactor|scale)\b/.test(goal),
     };
   }
   ```

2. **Enhance track selection** (6 hours)
   ```typescript
   async selectTrack(criteria: TrackCriteria): Promise<TrackSelection> {
     this.ensureInitialized();

     const {
       repoContext,
       estimatedLOC = 0,
       requiresCompliance = false,
       complexity = 5,
       hasArchitectureChanges = false
     } = criteria;

     // Detect keywords from context
     const keywords = criteria.context
       ? this.detectKeywords(criteria.context)
       : { bugFix: false, compliance: false, security: false, architecture: false };

     // Enterprise track triggers
     if (
       requiresCompliance ||
       keywords.compliance ||
       keywords.security ||
       complexity >= 8 ||
       repoContext.hasMissionCriticalMarkers
     ) {
       const workflows = this.workflowRegistry
         .findByModule('bmm')
         .filter(w => ['prd', 'arch', 'security'].some(t => w.name.includes(t)))
         .map(w => w.id);

       const agents = this.registry
         .search('Product Manager', 1)
         .concat(this.registry.search('Architect', 1))
         .concat(this.registry.search('Security', 1))
         .map(r => r.agent.metadata.id);

       return {
         id: 'enterprise',
         rationale: this.buildRationale('enterprise', {
           requiresCompliance,
           keywords,
           complexity,
         }),
         recommendedWorkflows: workflows,
         agents,
       };
     }

     // Quick Flow triggers
     if (
       estimatedLOC < 100 &&
       complexity <= 3 &&
       keywords.bugFix &&
       !hasArchitectureChanges
     ) {
       const workflows = this.workflowRegistry
         .findByModule('bmm')
         .filter(w => w.name.includes('tech-spec'))
         .map(w => w.id);

       const agents = this.registry
         .search('Developer', 1)
         .map(r => r.agent.metadata.id);

       return {
         id: 'quick-flow',
         rationale: this.buildRationale('quick-flow', {
           estimatedLOC,
           complexity,
           bugFix: keywords.bugFix,
         }),
         recommendedWorkflows: workflows,
         agents,
       };
     }

     // Default to Method track
     const workflows = this.workflowRegistry
       .findByModule('bmm')
       .filter(w => ['prd', 'tech-spec'].some(t => w.name.includes(t)))
       .map(w => w.id);

     const agents = this.registry
       .search('Product Manager', 1)
       .concat(this.registry.search('Architect', 1))
       .map(r => r.agent.metadata.id);

     return {
       id: 'method',
       rationale: this.buildRationale('method', {
         estimatedLOC,
         complexity,
       }),
       recommendedWorkflows: workflows,
       agents,
     };
   }

   private buildRationale(track: Track, factors: Record<string, unknown>): string {
     const reasons: string[] = [];

     if (track === 'enterprise') {
       if (factors.requiresCompliance) reasons.push('compliance required');
       if (factors.keywords?.compliance) reasons.push('compliance keywords detected');
       if (factors.keywords?.security) reasons.push('security requirements');
       if (factors.complexity >= 8) reasons.push('high complexity');
     } else if (track === 'quick-flow') {
       if (factors.estimatedLOC < 100) reasons.push('small scope');
       if (factors.complexity <= 3) reasons.push('low complexity');
       if (factors.bugFix) reasons.push('bug fix');
     } else {
       reasons.push('standard product development');
       if (factors.estimatedLOC) reasons.push(`~${factors.estimatedLOC} LOC`);
     }

     return reasons.join(', ');
   }
   ```

3. **Add repository analysis** (4 hours)
   ```typescript
   interface RepoAnalysis {
     hasMissionCriticalMarkers: boolean;
     hasComplianceFiles: boolean;
     hasSecurityConfig: boolean;
     estimatedLOC: number;
     modifiedFiles: number;
   }

   async analyzeRepository(repoContext: RepoContext): Promise<RepoAnalysis> {
     return {
       hasMissionCriticalMarkers:
         repoContext.compliance?.includes('mission-critical') || false,
       hasComplianceFiles:
         repoContext.compliance && repoContext.compliance.length > 0 || false,
       hasSecurityConfig:
         repoContext.hasSecurity || false,
       estimatedLOC: repoContext.gitDiffLines || 0,
       modifiedFiles: repoContext.modifiedFiles?.length || 0,
     };
   }
   ```

4. **Write comprehensive tests** (2 hours)
   ```typescript
   describe('Track Selection', () => {
     test('selects enterprise for compliance', async () => {
       const adapter = await createInitializedAdapter();
       const track = await adapter.selectTrack({
         repoContext: {},
         requiresCompliance: true,
       });
       expect(track.id).toBe('enterprise');
       expect(track.rationale).toContain('compliance');
     });

     test('selects quick-flow for bug fix', async () => {
       const adapter = await createInitializedAdapter();
       const track = await adapter.selectTrack({
         repoContext: {},
         estimatedLOC: 50,
         complexity: 2,
         context: createContextWithGoal('Fix login bug'),
       });
       expect(track.id).toBe('quick-flow');
     });

     test('returns real agent IDs', async () => {
       const adapter = await createInitializedAdapter();
       const track = await adapter.selectTrack({
         repoContext: {},
         estimatedLOC: 500,
       });

       expect(track.agents.length).toBeGreaterThan(0);
       expect(track.agents[0]).toMatch(/^bmad\/.+\/agents\/.+\.md$/);
     });
   });
   ```

**Deliverable**: ✅ Smart track selection with real data

---

## Week 3: Testing & Polish (Days 11-15)

**Goal**: 90% test coverage + cross-platform support
**Outcome**: Production-ready Phase 1

### Day 11: Expand Test Coverage (8 hours)

**Tasks**:

1. **Test all type guards** (2 hours)
2. **Test all path helpers** (2 hours)
3. **Test error classes** (1 hour)
4. **Test discovery classes** (2 hours)
5. **Test workflow registry** (1 hour)

**Target**: 70% coverage

---

### Day 12: Integration Tests (8 hours)

**Tasks**:

1. **Test with real BMAD installation** (4 hours)
   - Point adapter at actual BMAD repo
   - Verify all BMM agents load
   - Verify all BMM workflows load

2. **Test customization end-to-end** (2 hours)
   - Create test customize.yaml
   - Verify merge behavior
   - Test menu replacement

3. **Test track selection scenarios** (2 hours)
   - 10 different scenarios
   - Verify correct track selected
   - Verify real agents/workflows returned

**Target**: 80% coverage

---

### Day 13: Cross-Platform Support (8 hours)

**Tasks**:

1. **Replace path string concatenation** (4 hours)
   ```typescript
   import * as path from 'path';

   // Before
   return `${root}/bmad/${module}/agents/${agentName}.md`;

   // After
   return path.join(root, 'bmad', module, 'agents', `${agentName}.md`);
   ```

2. **Test on Windows** (2 hours)
   - Run in WSL2
   - Run in native Windows Node.js
   - Fix path separator issues

3. **Add path normalization** (2 hours)
   ```typescript
   private normalizePath(filePath: string): string {
     return path.normalize(filePath).replace(/\\/g, '/');
   }
   ```

**Deliverable**: ✅ Works on Windows and Unix

---

### Day 14: Final Testing Push (8 hours)

**Tasks**:

1. **Write edge case tests** (3 hours)
   - Empty YAML files
   - Malformed YAML
   - Missing required fields
   - Invalid file paths

2. **Write error handling tests** (2 hours)
   - All error classes
   - Error propagation
   - Stack traces

3. **Achieve 90% coverage** (3 hours)
   - Fill coverage gaps
   - Document untestable code

**Target**: 90% coverage ✅

---

### Day 15: Documentation & Polish (8 hours)

**Tasks**:

1. **Write comprehensive README.md** (3 hours)
   ```markdown
   # BMAD Adapter

   Phase 1: Type-safe YAML loading, agent registry, track selection

   ## Installation
   ## Quick Start
   ## API Reference
   ## Examples
   ## Testing
   ## Contributing
   ```

2. **Write API documentation** (2 hours)
   - Generate TypeDoc
   - Add usage examples
   - Document all public methods

3. **Write troubleshooting guide** (1 hour)
   - Common errors
   - Solutions
   - FAQ

4. **Update all existing docs** (2 hours)
   - PROGRESS_SUMMARY.md
   - IMPLEMENTATION_PLAN.md
   - Mark Phase 1 as 100% complete

**Deliverable**: ✅ Complete documentation

---

## Week 4: Validation & Acceptance (Days 16-20)

**Goal**: Verify all acceptance criteria met
**Outcome**: Phase 1 certified complete

### Day 16-18: Run Acceptance Tests (24 hours)

**Run all 10 acceptance tests from bmad_sugar_integration.yaml**:

1. **AC-001**: Track selection (quick-flow) ✅
2. **AC-002**: Track selection (method) ✅
3. **AC-003**: Track selection (enterprise) ✅
4. **AC-004**: Agent lookup by role ✅
5. **AC-005**: Workflow discovery ✅
6. **AC-006**: Customization merge ✅
7. **AC-007**: YAML validation ✅
8. **AC-008**: Error handling ✅
9. **AC-009**: Initialization ✅
10. **AC-010**: Registry statistics ✅

**Each test**: Document results, fix issues, re-test

---

### Day 19: Final Kieran Review (8 hours)

**Tasks**:

1. **Request final Kieran review** (1 hour)
2. **Fix any issues found** (4 hours)
3. **Re-verify type safety score** (1 hour)
4. **Final compilation check** (2 hours)

**Target**: Maintain 9.6/10 type safety

---

### Day 20: Phase 1 Certification (8 hours)

**Tasks**:

1. **Create Phase 1 Completion Certificate** (2 hours)
   ```markdown
   # Phase 1 Completion Certificate

   Date: 2025-12-08
   Status: ✅ CERTIFIED COMPLETE

   ## Completion Checklist
   - [x] All 6 CRITICAL issues fixed
   - [x] All stub methods implemented or throw NotImplementedError
   - [x] 90% test coverage achieved
   - [x] Works with real BMAD installation
   - [x] Type safety maintained at 9.6/10
   - [x] All 10 acceptance tests passing
   - [x] Documentation complete
   - [x] Cross-platform support verified

   ## Metrics
   - Test Coverage: 91%
   - Type Safety: 9.6/10
   - Agents Loaded: 15
   - Workflows Loaded: 12
   - Build Status: ✅ PASS

   Certified by: Work Critic v2
   ```

2. **Tag release v1.0.0** (1 hour)
   ```bash
   git tag -a v1.0.0-phase1 -m "Phase 1 Complete: BMAD Adapter Foundation"
   git push origin v1.0.0-phase1
   ```

3. **Create handoff document for Phase 2** (3 hours)
   ```markdown
   # Phase 2 Handoff

   ## Phase 1 Deliverables
   - [x] Type-safe YAML loading
   - [x] Agent registry with customization
   - [x] Workflow registry with discovery
   - [x] Track selection logic
   - [x] 90% test coverage

   ## Ready for Phase 2
   - Track selection works
   - Real agents/workflows loaded
   - Foundation is solid

   ## Phase 2 Requirements
   - Implement planExecution() fully
   - Build WorkflowExecutor
   - Create TeamAssembler
   - Implement Party Mode
   ```

4. **Final build and publish** (2 hours)
   ```bash
   npm run build
   npm run test
   npm publish --tag phase1
   ```

**Deliverable**: ✅ Phase 1 100% Complete & Certified

---

## Success Metrics

### Week 1 Targets
- ✅ All 6 CRITICAL issues fixed
- ✅ Stubs throw NotImplementedError
- ✅ 30% test coverage

### Week 2 Targets
- ✅ initialize() fully implemented
- ✅ Agent/workflow discovery working
- ✅ Track selection uses real data
- ✅ 60% test coverage

### Week 3 Targets
- ✅ 90% test coverage achieved
- ✅ Cross-platform support
- ✅ Documentation complete

### Week 4 Targets
- ✅ All 10 acceptance tests passing
- ✅ Kieran review maintains 9.6/10
- ✅ Phase 1 certified complete

---

## Risk Mitigation

### Risk: Can't achieve 90% coverage

**Mitigation**:
- Focus on critical paths first
- Document untestable code
- Adjust to 85% if needed (with justification)

### Risk: Real BMAD files don't match types

**Mitigation**:
- Test with actual BMAD early (Day 12)
- Fix type mismatches immediately
- Update schema documentation

### Risk: Performance issues with discovery

**Mitigation**:
- Add caching
- Implement lazy loading
- Profile and optimize

### Risk: Cross-platform issues

**Mitigation**:
- Test on Windows early (Day 13)
- Use path.join() everywhere
- Add platform-specific tests

---

## Definition of Done

Phase 1 is complete when:

- [x] All 6 CRITICAL issues fixed
- [x] All MAJOR issues addressed
- [x] 90% test coverage
- [x] All 10 acceptance tests passing
- [x] Works with real BMAD installation
- [x] Type safety at 9.6/10
- [x] Documentation complete
- [x] Cross-platform support
- [x] No known bugs
- [x] Ready for Phase 2

---

## Resources Required

- Time: 80 hours (4 weeks @ 20 hours/week)
- Access to real BMAD installation for testing
- Windows environment for cross-platform testing
- Code review from Kieran (2 sessions)

---

## Appendix: Test Plan

### Unit Tests (50% of coverage)
- Type guards: 15 tests
- Path helpers: 12 tests
- Error classes: 8 tests
- Customization merge: 10 tests
- Discovery classes: 10 tests

### Integration Tests (30% of coverage)
- ManifestLoader: 8 tests
- AgentRegistry: 12 tests
- WorkflowRegistry: 8 tests
- BMADAdapter: 15 tests

### Acceptance Tests (10% of coverage)
- 10 tests from integration spec

### Edge Case Tests (10% of coverage)
- Error conditions: 20 tests
- Invalid inputs: 15 tests
- Boundary conditions: 10 tests

**Total**: ~150 tests
