/**
 * Structured Logging Infrastructure
 *
 * Provides centralized logging with:
 * - Structured field support for log aggregation
 * - Environment-based configuration
 * - Correlation ID support
 * - Performance optimization
 *
 * @module Logger
 */

import pino from 'pino';

/**
 * Logger interface - abstraction over pino for dependency injection and testing
 */
export interface Logger {
  /**
   * Log error-level message
   * @param msg - Error message
   * @param context - Structured context fields
   */
  error(msg: string, context?: Record<string, unknown>): void;

  /**
   * Log warning-level message
   * @param msg - Warning message
   * @param context - Structured context fields
   */
  warn(msg: string, context?: Record<string, unknown>): void;

  /**
   * Log info-level message
   * @param msg - Info message
   * @param context - Structured context fields
   */
  info(msg: string, context?: Record<string, unknown>): void;

  /**
   * Log debug-level message
   * @param msg - Debug message
   * @param context - Structured context fields
   */
  debug(msg: string, context?: Record<string, unknown>): void;

  /**
   * Create child logger with additional context
   * @param bindings - Additional context to add to all logs
   */
  child(bindings: Record<string, unknown>): Logger;
}

/**
 * Logger options for customization
 */
export interface LoggerOptions {
  /** Logger name (component identifier) */
  name: string;

  /** Log level override (defaults to LOG_LEVEL env or 'info') */
  level?: string;

  /** Enable/disable logging (defaults to enabled except in test) */
  enabled?: boolean;

  /** Additional bindings to include in all logs */
  bindings?: Record<string, unknown>;
}

/**
 * Pino logger wrapper implementing Logger interface
 */
class PinoLogger implements Logger {
  constructor(private readonly logger: pino.Logger) {}

  error(msg: string, context?: Record<string, unknown>): void {
    if (context) {
      this.logger.error(context, msg);
    } else {
      this.logger.error(msg);
    }
  }

  warn(msg: string, context?: Record<string, unknown>): void {
    if (context) {
      this.logger.warn(context, msg);
    } else {
      this.logger.warn(msg);
    }
  }

  info(msg: string, context?: Record<string, unknown>): void {
    if (context) {
      this.logger.info(context, msg);
    } else {
      this.logger.info(msg);
    }
  }

  debug(msg: string, context?: Record<string, unknown>): void {
    if (context) {
      this.logger.debug(context, msg);
    } else {
      this.logger.debug(msg);
    }
  }

  child(bindings: Record<string, unknown>): Logger {
    return new PinoLogger(this.logger.child(bindings));
  }
}

/**
 * No-op logger for testing and disabled environments
 */
class NoOpLogger implements Logger {
  error(_msg: string, _context?: Record<string, unknown>): void {
    // No-op
  }

  warn(_msg: string, _context?: Record<string, unknown>): void {
    // No-op
  }

  info(_msg: string, _context?: Record<string, unknown>): void {
    // No-op
  }

  debug(_msg: string, _context?: Record<string, unknown>): void {
    // No-op
  }

  child(_bindings: Record<string, unknown>): Logger {
    return this;
  }
}

/**
 * Get log level from environment or default to 'info'
 */
function getLogLevel(): string {
  return process.env.LOG_LEVEL || 'info';
}

/**
 * Check if logging should be enabled
 * Disabled by default in test environment
 */
function isLoggingEnabled(): boolean {
  // Explicit override
  if (process.env.LOGGING_ENABLED !== undefined) {
    return process.env.LOGGING_ENABLED === 'true';
  }

  // Disable in test environment by default
  return process.env.NODE_ENV !== 'test';
}

/**
 * Create a logger instance
 *
 * @param options - Logger configuration options
 * @returns Logger instance
 *
 * @example
 * ```typescript
 * const logger = createLogger({ name: 'AgentRegistry' });
 * logger.info('Agent registered', { agentId: 'bmad/bmm/agents/pm.md' });
 * logger.warn('Customization failed', {
 *   agentName: 'pm',
 *   module: 'bmm',
 *   error: error.message
 * });
 * ```
 */
export function createLogger(options: LoggerOptions): Logger {
  const enabled = options.enabled !== undefined ? options.enabled : isLoggingEnabled();

  // Return no-op logger if disabled
  if (!enabled) {
    return new NoOpLogger();
  }

  // Create pino logger
  const pinoLogger = pino({
    name: options.name,
    level: options.level || getLogLevel(),
    base: options.bindings || {},
    // Pretty print in development for readability
    transport:
      process.env.NODE_ENV === 'development'
        ? {
            target: 'pino-pretty',
            options: {
              colorize: true,
              translateTime: 'HH:MM:ss',
              ignore: 'pid,hostname',
            },
          }
        : undefined,
  });

  return new PinoLogger(pinoLogger);
}

/**
 * Create a logger with minimal configuration (just name)
 *
 * @param name - Logger name
 * @returns Logger instance
 */
export function getLogger(name: string): Logger {
  return createLogger({ name });
}
