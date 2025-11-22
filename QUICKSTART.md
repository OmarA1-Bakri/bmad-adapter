# Quick Start Guide

Get up and running with the BMAD/MAD Claude Code Plugin in 5 minutes.

## Prerequisites

- Node.js 20.x or higher
- npm 10.x or higher
- BMAD v6 Alpha installation (optional for testing)

## Installation

```bash
# 1. Install dependencies
npm install

# 2. Verify installation
npm test
```

Expected output:
```
✓ 393 tests passing
✓ 0 failures
✓ ~2 seconds
```

## Basic Usage

### 1. Initialize the Adapter

```typescript
import { BMADAdapter } from './src/adapters/bmad/adapter';

const adapter = new BMADAdapter({
  rootPath: './bmad',  // Path to your BMAD installation
});

await adapter.initialize();
```

### 2. Get an Agent

```typescript
// Get a specific agent
const pm = adapter.getAgent('bmm', 'pm');

console.log(pm.metadata.title);        // "Product Manager"
console.log(pm.metadata.role);         // "pm"
console.log(pm.persona.expertise);     // ["product strategy", ...]
```

### 3. Search for Agents

```typescript
// Fuzzy search
const results = adapter.getRegistry().search('product', 5);

results.forEach(result => {
  console.log(`${result.agent.metadata.title} (${result.confidence})`);
});
```

### 4. Select a Track

```typescript
// Intelligent track selection based on task complexity
const selection = adapter.selectTrack({
  filesChanged: 15,
  linesChanged: 500,
  taskType: 'new-feature',
  hasTests: true,
});

console.log(selection.track);      // "quick_flow" | "method" | "enterprise"
console.log(selection.confidence); // 0.85
console.log(selection.reasoning);  // "Medium complexity change..."
```

### 5. Find Workflows

```typescript
// Get workflows for a specific track
const workflows = await adapter.getWorkflowsForTrack('enterprise');

workflows.forEach(workflow => {
  console.log(workflow.metadata.name);
  console.log(workflow.metadata.phases);
});
```

### 6. Search Workflows

```typescript
// Multi-criteria search
const results = await adapter.searchWorkflows({
  track: 'method',
  phase: 'build',
  keywords: ['testing', 'quality'],
});

console.log(`Found ${results.length} workflows`);
```

## Configuration

### Environment Variables

```bash
# Optional configuration
export BMAD_ROOT_PATH=/path/to/bmad
export LOG_LEVEL=info              # error|warn|info|debug
export METRICS_ENABLED=true
```

### Programmatic Configuration

```typescript
import { createLogger } from './src/utils/logger';
import { createMetrics } from './src/utils/metrics';

const adapter = new BMADAdapter({
  rootPath: './bmad',
  debug: true,                    // Enable debug logging
  logger: createLogger('MyApp'),  // Custom logger
  metrics: createMetrics(),       // Enable metrics
  lruCacheMaxSize: 100,          // Increase cache size
});
```

## Common Patterns

### Pattern 1: Find Agent by Role

```typescript
const architect = adapter.getRegistry().findByRole('architect');
console.log(architect.metadata.title); // "Software Architect"
```

### Pattern 2: List All Agents in Module

```typescript
const bmmAgents = adapter.getRegistry().getAgentsByModule('bmm');
console.log(`Found ${bmmAgents.length} agents in BMM module`);
```

### Pattern 3: Get Workflows by Phase

```typescript
const buildWorkflows = await adapter.getWorkflowsForPhase('build');
console.log(`${buildWorkflows.length} workflows in build phase`);
```

### Pattern 4: Check Adapter Status

```typescript
const stats = adapter.getStats();
console.log(`Agents: ${stats.registryStats.totalAgents}`);
console.log(`Workflows: ${stats.workflowStats?.totalWorkflows}`);
console.log(`Cache size: ${stats.registryStats.cacheSize}`);
```

## Error Handling

```typescript
import { 
  BMADError, 
  AgentNotFoundError, 
  SchemaError 
} from './src/adapters/bmad/types';

try {
  await adapter.initialize();
  const agent = adapter.getAgent('invalid', 'module');
} catch (error) {
  if (error instanceof AgentNotFoundError) {
    console.error('Agent not found:', error.message);
  } else if (error instanceof SchemaError) {
    console.error('Invalid schema:', error.message);
  } else if (error instanceof BMADError) {
    console.error('BMAD error:', error.code, error.message);
  }
}
```

## Testing Your Integration

```typescript
// Run the test suite
import { BMADAdapter } from './src/adapters/bmad/adapter';

describe('My BMAD Integration', () => {
  let adapter: BMADAdapter;

  beforeEach(async () => {
    adapter = new BMADAdapter({ rootPath: './bmad' });
    await adapter.initialize();
  });

  it('should load agents successfully', () => {
    const stats = adapter.getStats();
    expect(stats.registryStats.totalAgents).toBeGreaterThan(0);
  });

  it('should find product manager agent', () => {
    const pm = adapter.getAgent('bmm', 'pm');
    expect(pm).toBeDefined();
    expect(pm?.metadata.role).toBe('pm');
  });
});
```

## Performance Tips

1. **Use LRU Cache**: Agents are automatically cached (default: 50 entries)
2. **Lazy Loading**: Workflows load on-demand for faster initialization
3. **Batch Operations**: Load multiple agents/workflows together
4. **Cache Sizing**: Increase `lruCacheMaxSize` for large deployments

```typescript
// Optimal configuration for large deployments
const adapter = new BMADAdapter({
  rootPath: './bmad',
  lruCacheMaxSize: 200,        // More cache for 200+ agents
  initializationTimeout: 60000, // 60s timeout for large installs
});
```

## Monitoring

### Enable Metrics

```typescript
import { createMetrics } from './src/utils/metrics';

const metrics = createMetrics({ enabled: true });
const adapter = new BMADAdapter({ 
  rootPath: './bmad',
  metrics 
});

// View metrics in Prometheus format
console.log(await metrics.getMetrics());
```

### View Logs

```typescript
import { createLogger } from './src/utils/logger';

const logger = createLogger('MyApp');
logger.info('Starting BMAD adapter');

const adapter = new BMADAdapter({ 
  rootPath: './bmad',
  logger,
  debug: true 
});
```

## Troubleshooting

### Issue: "BMAD installation not found"

```bash
# Check BMAD is installed
ls -la bmad/

# Install BMAD
npx bmad-method@alpha install

# Or set custom path
export BMAD_ROOT_PATH=/custom/path
```

### Issue: Slow initialization

```typescript
// Enable lazy loading (default, but explicit):
const adapter = new BMADAdapter({
  rootPath: './bmad',
  // Lazy loading is automatic for workflows
});

// Check initialization time
console.time('init');
await adapter.initialize();
console.timeEnd('init'); // Should be ~30ms
```

### Issue: Cache not hitting

```typescript
// Check cache stats
const stats = adapter.getStats();
console.log('Cache size:', stats.registryStats.cacheSize);
console.log('LRU size:', stats.registryStats.lruCacheSize);

// Increase cache size if needed
const adapter = new BMADAdapter({
  rootPath: './bmad',
  lruCacheMaxSize: 100, // Increase from default 50
});
```

## Next Steps

- Read [API.md](./docs/API.md) for complete API reference
- Review [ARCHITECTURE.md](./docs/ARCHITECTURE.md) for system design
- Check [OPERATIONS.md](./docs/OPERATIONS.md) for production deployment
- See [examples/](./examples/) for more code samples

## Getting Help

- Check [docs/OPERATIONS.md](./docs/OPERATIONS.md) troubleshooting section
- Review test files for usage examples
- File an issue on GitHub

## Quick Reference

```typescript
// Initialize
const adapter = new BMADAdapter({ rootPath: './bmad' });
await adapter.initialize();

// Get agent
const agent = adapter.getAgent('module', 'agentName');

// Search agents
const results = adapter.getRegistry().search('query', 5);

// Select track
const track = adapter.selectTrack({ filesChanged: 10, ... });

// Get workflows
const workflows = await adapter.getWorkflowsForTrack('enterprise');

// Search workflows
const results = await adapter.searchWorkflows({ track: 'method', ... });

// Check status
const stats = adapter.getStats();
```

That's it! You're ready to start using the BMAD/MAD integration. 🚀
