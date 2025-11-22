# Logging Architecture

This document describes the structured logging infrastructure for the BMAD Sugar Integration project.

## Overview

The project uses **[Pino](https://getpino.io/)** for high-performance structured logging. All production code uses the centralized logger instead of `console.*` statements to enable:

- **Log aggregation** - Structured JSON logs can be ingested by log management systems
- **Filtering and search** - Query logs by level, component, or custom fields
- **Production monitoring** - Track errors, warnings, and performance metrics
- **Environment-based configuration** - Different log behavior in dev, test, and production

## Architecture

### Logger Interface

All components use the `Logger` interface defined in `/home/omar/bmad_mad_claude_code_plugin/src/utils/logger.ts`:

```typescript
interface Logger {
  error(msg: string, context?: Record<string, unknown>): void;
  warn(msg: string, context?: Record<string, unknown>): void;
  info(msg: string, context?: Record<string, unknown>): void;
  debug(msg: string, context?: Record<string, unknown>): void;
  child(bindings: Record<string, unknown>): Logger;
}
```

### Component Loggers

Each major component has its own named logger:

- **AgentRegistry** - Agent discovery, loading, and customization
- **WorkflowDiscovery** - Workflow file scanning
- **BMADAdapter** - Main coordinator and initialization
- **ManifestLoader** - YAML file loading and validation (future)

## Log Levels

### error

Critical failures that require immediate attention.

**When to use:**
- Unrecoverable errors that prevent core functionality
- Data corruption or loss
- Security violations

**Example:**
```typescript
logger.error('Agent registration failed', {
  agentId: 'bmad/bmm/agents/pm.md',
  error: error.message,
  stack: error.stack,
});
```

### warn

Non-critical issues that should be investigated.

**When to use:**
- Degraded functionality (fallback behavior)
- Customization failures (non-fatal)
- Validation warnings
- Deprecated feature usage

**Example:**
```typescript
logger.warn('Failed to apply customization', {
  agentName: 'pm',
  module: 'bmm',
  customizePath: '/path/to/customize.yaml',
  error: error.message,
});
```

### info

Significant operational events.

**When to use:**
- Service lifecycle (startup, shutdown)
- Major state transitions
- Successful completion of important operations
- Performance metrics

**Example:**
```typescript
logger.info('Adapter initialized', {
  totalAgents: 42,
  totalWorkflows: 15,
  durationMs: 234,
});
```

### debug

Detailed diagnostic information.

**When to use:**
- Trace execution flow
- Log intermediate values
- Development debugging
- Performance profiling

**Example:**
```typescript
logger.debug('Discovered workflow', {
  module: 'bmm',
  workflowName: 'prd',
  filePath: '/path/to/workflow.yaml',
});
```

## Structured Field Conventions

### Standard Fields

All logs automatically include:
- `name` - Component name (e.g., "AgentRegistry")
- `level` - Log level (error, warn, info, debug)
- `time` - ISO 8601 timestamp
- `msg` - Human-readable message

### Custom Context Fields

Use consistent field names across the codebase:

| Field | Type | Description | Example |
|-------|------|-------------|---------|
| `agentName` | string | Agent file name | `"pm"` |
| `agentId` | string | Full agent ID | `"bmad/bmm/agents/pm.md"` |
| `module` | string | Module name | `"bmm"` |
| `workflowName` | string | Workflow file name | `"prd"` |
| `filePath` | string | Absolute file path | `"/path/to/file"` |
| `error` | string | Error message | `"File not found"` |
| `stack` | string | Error stack trace | Full stack |
| `durationMs` | number | Operation duration | `234` |
| `totalAgents` | number | Agent count | `42` |
| `totalWorkflows` | number | Workflow count | `15` |

## Environment Configuration

### LOG_LEVEL

Set the minimum log level to output:

```bash
# Production (default: info)
LOG_LEVEL=info npm start

# Development (verbose)
LOG_LEVEL=debug npm start

# Quiet (errors only)
LOG_LEVEL=error npm start
```

### NODE_ENV

Controls log formatting and output:

- **development** - Pretty-printed logs with colors (requires `pino-pretty`)
- **production** - Newline-delimited JSON (NDJSON) for log aggregation
- **test** - Logging disabled by default (prevents noise in test output)

### LOGGING_ENABLED

Override automatic environment detection:

```bash
# Force logging in tests
LOGGING_ENABLED=true npm test

# Disable logging in development
LOGGING_ENABLED=false npm start
```

## Usage Examples

### Basic Logging

```typescript
import { createLogger } from '../utils/logger.js';

const logger = createLogger({ name: 'MyComponent' });

logger.info('Operation started', { operationId: '123' });
logger.debug('Processing item', { itemId: 'abc', index: 0 });
logger.error('Operation failed', { error: error.message });
```

### Dependency Injection

Components accept optional logger instances for testing:

```typescript
export interface ComponentOptions {
  logger?: Logger;
}

export class MyComponent {
  private readonly logger: Logger;

  constructor(options: ComponentOptions) {
    this.logger = options.logger || createLogger({ name: 'MyComponent' });
  }

  doSomething(): void {
    this.logger.debug('Doing something');
  }
}
```

### Testing with Mock Logger

```typescript
const mockLogger = {
  debug: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
  child: jest.fn().mockReturnThis(),
};

const component = new MyComponent({ logger: mockLogger as any });

component.doSomething();

expect(mockLogger.debug).toHaveBeenCalledWith('Doing something');
```

### Child Loggers

Add persistent context to all logs:

```typescript
const logger = createLogger({ name: 'WorkflowRegistry' });

const workflowLogger = logger.child({
  module: 'bmm',
  workflowName: 'prd',
});

workflowLogger.info('Loading workflow'); // Includes module and workflowName
workflowLogger.debug('Validating schema');
```

## Query Examples

These examples assume logs are aggregated in a log management system (e.g., Elasticsearch, CloudWatch, Datadog).

### Find All Customization Failures

```json
{
  "msg": "Failed to apply customization",
  "level": "warn"
}
```

### Find Slow Initializations

```json
{
  "msg": "Adapter initialized",
  "durationMs": { "$gte": 1000 }
}
```

### Find Agent-Specific Errors

```json
{
  "agentName": "pm",
  "level": "error"
}
```

### Track Workflow Discovery

```json
{
  "name": "WorkflowDiscovery",
  "level": "debug"
}
```

## Migration from console.*

The following mappings were applied:

| Old | New |
|-----|-----|
| `console.log()` | `logger.debug()` (if debug logging) |
| `console.warn()` | `logger.warn()` |
| `console.error()` | `logger.error()` |
| `console.info()` | `logger.info()` |

All `console.*` statements are now **prohibited** by ESLint (`no-console: error`).

## Performance Considerations

### Pino Performance

Pino is chosen for its exceptional performance:
- ~30x faster than Winston
- ~10x faster than Bunyan
- Minimal overhead in production

### Lazy Evaluation

Only create expensive context objects when needed:

```typescript
// Good: Only evaluates if debug enabled
if (this.debug) {
  logger.debug('Complex operation', {
    expensiveData: computeExpensiveData()
  });
}

// Better: Logger handles enablement internally
logger.debug('Complex operation', {
  expensiveData: computeExpensiveData()
});
```

### Avoid String Concatenation

Let the logger handle formatting:

```typescript
// Bad
logger.info(`Agent ${agentName} loaded`);

// Good
logger.info('Agent loaded', { agentName });
```

## Best Practices

1. **Use structured fields** - Always prefer context objects over string interpolation
2. **Be consistent** - Use the same field names across components
3. **Log context, not values** - Include IDs and metadata, not sensitive data
4. **Choose appropriate levels** - Reserve error for critical failures
5. **Include correlation IDs** - Add request/session IDs for tracing
6. **Test logging behavior** - Verify critical logs are emitted
7. **Avoid logging secrets** - Never log passwords, tokens, or API keys
8. **Use child loggers** - Add persistent context instead of repeating fields

## Troubleshooting

### Logs not appearing in tests

Tests disable logging by default. Enable with:

```typescript
const logger = createLogger({
  name: 'Test',
  enabled: true
});
```

### Logs in wrong format

Check `NODE_ENV`:
- `development` - Pretty-printed (requires pino-pretty)
- `production` - NDJSON

### Log level not respected

Verify `LOG_LEVEL` environment variable:

```bash
LOG_LEVEL=debug npm start
```

### Pretty printing not working

Install pino-pretty:

```bash
npm install --save-dev pino-pretty
```

## References

- [Pino Documentation](https://getpino.io/)
- [Structured Logging Best Practices](https://www.loggly.com/ultimate-guide/node-logging-basics/)
- [ESLint no-console Rule](https://eslint.org/docs/latest/rules/no-console)
