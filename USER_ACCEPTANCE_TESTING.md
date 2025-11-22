# User Acceptance Testing (UAT) Guide

**Version**: 1.0.0  
**Purpose**: Validate BMAD/MAD integration meets user requirements  
**Duration**: 1-2 days recommended

---

## Overview

This guide provides a structured approach to user acceptance testing for the BMAD/MAD Claude Code Plugin. Follow these test scenarios to validate the system meets your requirements before production deployment.

## Prerequisites

- BMAD v6 Alpha installed (or test fixtures will be used)
- Node.js 20.x or higher
- npm 10.x or higher
- Basic TypeScript/JavaScript knowledge

## Setup

```bash
# 1. Install dependencies
npm install

# 2. Verify installation
npm test

# Expected: 393 tests passing

# 3. Build the project
npm run build

# Expected: Clean build, 0 errors
```

---

## Test Scenarios

### Scenario 1: Basic Initialization ✅

**Purpose**: Verify adapter initializes successfully

**Steps**:
1. Create a test file: `test-init.ts`
2. Add the following code:

```typescript
import { BMADAdapter } from './src/adapters/bmad/adapter';

async function testInitialization() {
  const adapter = new BMADAdapter({
    rootPath: './tests/fixtures/test-bmad',
  });

  console.time('initialization');
  await adapter.initialize();
  console.timeEnd('initialization');

  const stats = adapter.getStats();
  console.log('Initialization successful!');
  console.log(`Loaded ${stats.registryStats.totalAgents} agents`);
  console.log(`Loaded ${stats.workflowStats?.totalWorkflows} workflows`);
}

testInitialization().catch(console.error);
```

3. Run: `npx ts-node test-init.ts`

**Expected Results**:
- Initialization completes in <2 seconds (typically ~30ms)
- No errors
- Shows number of loaded agents and workflows

**Acceptance Criteria**:
- ✅ Initialization successful
- ✅ Time < 2 seconds
- ✅ No errors logged

---

### Scenario 2: Agent Retrieval ✅

**Purpose**: Verify agent lookup functionality

**Steps**:
1. Create test file: `test-agents.ts`

```typescript
import { BMADAdapter } from './src/adapters/bmad/adapter';

async function testAgents() {
  const adapter = new BMADAdapter({
    rootPath: './tests/fixtures/test-bmad',
  });
  await adapter.initialize();

  // Test 1: Get specific agent
  const pm = adapter.getAgent('bmm', 'pm');
  console.log('Found agent:', pm?.metadata.title);
  console.log('Role:', pm?.metadata.role);

  // Test 2: Search for agents
  const results = adapter.getRegistry().search('product', 5);
  console.log(`Found ${results.length} agents matching 'product'`);
  results.forEach(r => {
    console.log(`- ${r.agent.metadata.title} (confidence: ${r.confidence})`);
  });

  // Test 3: List all agents in module
  const bmmAgents = adapter.getRegistry().getAgentsByModule('bmm');
  console.log(`Total BMM agents: ${bmmAgents.length}`);
}

testAgents().catch(console.error);
```

2. Run: `npx ts-node test-agents.ts`

**Expected Results**:
- Finds "Product Manager" agent
- Search returns relevant results
- Lists all agents in module

**Acceptance Criteria**:
- ✅ Agent lookup successful
- ✅ Search returns correct results
- ✅ Module listing works
- ✅ Response time <100ms

---

### Scenario 3: Track Selection ✅

**Purpose**: Verify intelligent track selection

**Steps**:
1. Create test file: `test-track-selection.ts`

```typescript
import { BMADAdapter } from './src/adapters/bmad/adapter';

async function testTrackSelection() {
  const adapter = new BMADAdapter({
    rootPath: './tests/fixtures/test-bmad',
  });
  await adapter.initialize();

  // Test 1: Small change (Quick Flow)
  const quickFlow = adapter.selectTrack({
    filesChanged: 2,
    linesChanged: 50,
    taskType: 'bug-fix',
  });
  console.log('Small change → Track:', quickFlow.track);
  console.log('Confidence:', quickFlow.confidence);
  console.log('Reasoning:', quickFlow.reasoning);

  // Test 2: Medium change (Method)
  const method = adapter.selectTrack({
    filesChanged: 15,
    linesChanged: 500,
    taskType: 'new-feature',
    hasTests: true,
  });
  console.log('\nMedium change → Track:', method.track);

  // Test 3: Large change (Enterprise)
  const enterprise = adapter.selectTrack({
    filesChanged: 50,
    linesChanged: 2000,
    taskType: 'new-feature',
    hasTests: false,
    hasDocs: false,
  });
  console.log('\nLarge change → Track:', enterprise.track);
}

testTrackSelection().catch(console.error);
```

2. Run: `npx ts-node test-track-selection.ts`

**Expected Results**:
- Small change → "quick_flow"
- Medium change → "method"
- Large change → "enterprise"
- Each with confidence score and reasoning

**Acceptance Criteria**:
- ✅ Correct track selected for each scenario
- ✅ Confidence scores reasonable (>0.7)
- ✅ Reasoning explains selection
- ✅ Response time <10ms

---

### Scenario 4: Workflow Discovery ✅

**Purpose**: Verify workflow search and filtering

**Steps**:
1. Create test file: `test-workflows.ts`

```typescript
import { BMADAdapter } from './src/adapters/bmad/adapter';

async function testWorkflows() {
  const adapter = new BMADAdapter({
    rootPath: './tests/fixtures/test-bmad',
  });
  await adapter.initialize();

  // Test 1: Get workflows by track
  const enterpriseWorkflows = await adapter.getWorkflowsForTrack('enterprise');
  console.log(`Enterprise workflows: ${enterpriseWorkflows.length}`);
  enterpriseWorkflows.forEach(w => {
    console.log(`- ${w.metadata.name}`);
  });

  // Test 2: Get workflows by phase
  const buildWorkflows = await adapter.getWorkflowsForPhase('build');
  console.log(`\nBuild phase workflows: ${buildWorkflows.length}`);

  // Test 3: Multi-criteria search
  const results = await adapter.searchWorkflows({
    track: 'method',
    phase: 'build',
    keywords: ['testing'],
  });
  console.log(`\nMatching workflows: ${results.length}`);
}

testWorkflows().catch(console.error);
```

2. Run: `npx ts-node test-workflows.ts`

**Expected Results**:
- Lists workflows by track
- Lists workflows by phase
- Search finds matching workflows

**Acceptance Criteria**:
- ✅ Workflow retrieval successful
- ✅ Filtering works correctly
- ✅ Search returns relevant results
- ✅ Response time <100ms

---

### Scenario 5: Error Handling ✅

**Purpose**: Verify graceful error handling

**Steps**:
1. Create test file: `test-errors.ts`

```typescript
import { BMADAdapter } from './src/adapters/bmad/adapter';
import { AgentNotFoundError, BMADError } from './src/adapters/bmad/types';

async function testErrors() {
  const adapter = new BMADAdapter({
    rootPath: './tests/fixtures/test-bmad',
  });
  await adapter.initialize();

  // Test 1: Non-existent agent
  try {
    const agent = adapter.getAgent('invalid', 'module');
    console.log('ERROR: Should have thrown');
  } catch (error) {
    console.log('✓ Correctly throws for invalid agent');
    console.log('Error type:', error instanceof AgentNotFoundError);
  }

  // Test 2: Invalid initialization
  try {
    const badAdapter = new BMADAdapter({
      rootPath: '/nonexistent/path',
    });
    await badAdapter.initialize();
    console.log('ERROR: Should have thrown');
  } catch (error) {
    console.log('✓ Correctly throws for invalid path');
    console.log('Error type:', error instanceof BMADError);
  }
}

testErrors().catch(console.error);
```

2. Run: `npx ts-node test-errors.ts`

**Expected Results**:
- Appropriate errors thrown
- Error messages are clear
- Error types are correct

**Acceptance Criteria**:
- ✅ Errors thrown for invalid inputs
- ✅ Error messages are descriptive
- ✅ Proper error types used

---

### Scenario 6: Performance Under Load ✅

**Purpose**: Verify performance with many operations

**Steps**:
1. Create test file: `test-performance.ts`

```typescript
import { BMADAdapter } from './src/adapters/bmad/adapter';

async function testPerformance() {
  const adapter = new BMADAdapter({
    rootPath: './tests/fixtures/test-bmad',
  });
  await adapter.initialize();

  // Test 1: Rapid agent lookups
  console.time('1000 agent lookups');
  for (let i = 0; i < 1000; i++) {
    adapter.getAgent('bmm', 'pm');
  }
  console.timeEnd('1000 agent lookups');

  // Test 2: Rapid workflow searches
  console.time('100 workflow searches');
  for (let i = 0; i < 100; i++) {
    await adapter.getWorkflowsForTrack('enterprise');
  }
  console.timeEnd('100 workflow searches');

  // Test 3: Cache efficiency
  const stats = adapter.getStats();
  console.log('\nCache stats:');
  console.log('- Cache size:', stats.registryStats.cacheSize);
  console.log('- LRU size:', stats.registryStats.lruCacheSize);
}

testPerformance().catch(console.error);
```

2. Run: `npx ts-node test-performance.ts`

**Expected Results**:
- 1000 agent lookups < 100ms
- 100 workflow searches < 500ms
- Cache populated efficiently

**Acceptance Criteria**:
- ✅ Agent lookups < 100ms total
- ✅ Workflow searches < 500ms total
- ✅ Cache working correctly

---

## Integration Testing

### Test with Real BMAD Installation

If you have a real BMAD installation:

```typescript
import { BMADAdapter } from './src/adapters/bmad/adapter';

async function testRealBMAD() {
  const adapter = new BMADAdapter({
    rootPath: './bmad',  // Your real BMAD path
    debug: true,
  });

  try {
    await adapter.initialize();
    const stats = adapter.getStats();
    
    console.log('Real BMAD Integration Test');
    console.log('===========================');
    console.log(`Agents loaded: ${stats.registryStats.totalAgents}`);
    console.log(`Workflows loaded: ${stats.workflowStats?.totalWorkflows}`);
    console.log(`Modules: ${stats.registryStats.totalModules}`);
    
    // List all agents
    const allAgents = adapter.getRegistry().listAgents();
    console.log('\nAvailable Agents:');
    allAgents.forEach(agent => {
      console.log(`- ${agent.metadata.title} (${agent.metadata.role})`);
    });

    console.log('\n✓ Real BMAD integration successful');
  } catch (error) {
    console.error('✗ Real BMAD integration failed:', error);
  }
}

testRealBMAD().catch(console.error);
```

---

## Acceptance Checklist

Use this checklist to track UAT progress:

### Functional Requirements
- [ ] Adapter initializes successfully
- [ ] Agents can be retrieved by module/name
- [ ] Agent search works with fuzzy matching
- [ ] Track selection chooses correct track
- [ ] Workflows can be filtered by track/phase
- [ ] Multi-criteria workflow search works
- [ ] Error handling is graceful and informative

### Performance Requirements
- [ ] Initialization completes in <2 seconds
- [ ] Agent lookups complete in <100ms (1000 operations)
- [ ] Workflow searches complete in <500ms (100 operations)
- [ ] Track selection completes in <10ms
- [ ] Memory usage is stable (no leaks)

### Quality Requirements
- [ ] No errors during normal operation
- [ ] Clear error messages for invalid inputs
- [ ] All 393 tests passing
- [ ] Clean build (0 TypeScript errors)
- [ ] Documentation is clear and accurate

### Production Readiness
- [ ] Logging infrastructure works
- [ ] Metrics can be collected
- [ ] Health checks functional
- [ ] Operations guide reviewed
- [ ] Deployment plan understood

---

## Sign-Off

**Tested By**: _________________  
**Date**: _________________  
**Environment**: _________________  
**Status**: ☐ PASSED  ☐ FAILED  ☐ PASSED WITH ISSUES

**Notes**:
```
[Add any observations, issues, or recommendations]
```

**Recommendation**:
☐ Approved for production deployment  
☐ Requires fixes before deployment  
☐ Requires additional testing

---

## Support

If you encounter issues during UAT:
1. Check [docs/OPERATIONS.md](./docs/OPERATIONS.md) troubleshooting section
2. Review [QUICKSTART.md](./QUICKSTART.md) for usage examples
3. Check test files in `tests/` for reference implementations
4. File an issue with UAT scenario details

---

**UAT Version**: 1.0.0  
**Last Updated**: 2025-11-17
