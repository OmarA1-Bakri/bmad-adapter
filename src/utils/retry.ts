/**
 * Retry Logic with Exponential Backoff
 *
 * Provides configurable retry strategies for transient failures:
 * - Exponential backoff with jitter
 * - Configurable max retries
 * - Retry on specific error types
 * - Metrics tracking
 *
 * @module Retry
 */

import { Logger, createLogger } from './logger.js';

/**
 * Retry strategy options
 */
export interface RetryOptions {
  /** Maximum number of retry attempts (default: 3) */
  maxRetries?: number;

  /** Initial delay in milliseconds (default: 1000) */
  initialDelay?: number;

  /** Maximum delay in milliseconds (default: 30000) */
  maxDelay?: number;

  /** Backoff multiplier (default: 2) */
  backoffMultiplier?: number;

  /** Add random jitter to prevent thundering herd (default: true) */
  jitter?: boolean;

  /** Function to determine if error is retryable (default: all errors retryable) */
  shouldRetry?: (error: Error, attempt: number) => boolean;

  /** Callback before each retry */
  onRetry?: (error: Error, attempt: number, delay: number) => void;

  /** Logger instance */
  logger?: Logger;

  /** Operation name for logging */
  operationName?: string;
}

/**
 * Retry statistics
 */
export interface RetryStats {
  totalAttempts: number;
  successOnAttempt?: number;
  totalDelay: number;
  errors: Error[];
}

/**
 * Default function to determine if error is retryable
 * By default, retry all errors
 */
const defaultShouldRetry = (_error: Error, _attempt: number): boolean => true;

/**
 * Calculate delay with exponential backoff and optional jitter
 *
 * @param attempt - Current attempt number (0-based)
 * @param initialDelay - Initial delay in milliseconds
 * @param maxDelay - Maximum delay in milliseconds
 * @param multiplier - Backoff multiplier
 * @param jitter - Add random jitter
 * @returns Delay in milliseconds
 */
function calculateDelay(
  attempt: number,
  initialDelay: number,
  maxDelay: number,
  multiplier: number,
  jitter: boolean
): number {
  // Exponential backoff: initialDelay * (multiplier ^ attempt)
  let delay = initialDelay * Math.pow(multiplier, attempt);

  // Cap at maxDelay
  delay = Math.min(delay, maxDelay);

  // Add jitter: random value between 0 and calculated delay
  if (jitter) {
    delay = Math.random() * delay;
  }

  return Math.floor(delay);
}

/**
 * Execute a function with retry logic
 *
 * @param fn - Async function to execute
 * @param options - Retry options
 * @returns Result of the function
 * @throws Last error if all retries exhausted
 *
 * @example
 * ```typescript
 * const result = await retry(
 *   async () => await loadAgent(agentPath),
 *   {
 *     maxRetries: 3,
 *     initialDelay: 1000,
 *     operationName: 'LoadAgent',
 *     shouldRetry: (error) => error.code === 'ENOENT'
 *   }
 * );
 * ```
 */
export async function retry<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const {
    maxRetries = 3,
    initialDelay = 1000,
    maxDelay = 30000,
    backoffMultiplier = 2,
    jitter = true,
    shouldRetry = defaultShouldRetry,
    onRetry,
    logger,
    operationName = 'Operation',
  } = options;

  const log = logger || createLogger({ name: 'Retry' });
  const errors: Error[] = [];
  let totalDelay = 0;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const result = await fn();

      // Success!
      if (attempt > 0) {
        log.info('Operation succeeded after retries', {
          operationName,
          attempt: attempt + 1,
          totalAttempts: attempt + 1,
          totalDelay,
        });
      }

      return result;
    } catch (error) {
      const err = error as Error;
      errors.push(err);

      // Check if we should retry
      const isLastAttempt = attempt === maxRetries;
      const canRetry = !isLastAttempt && shouldRetry(err, attempt);

      if (!canRetry) {
        if (isLastAttempt) {
          log.error('Operation failed after all retries exhausted', {
            operationName,
            totalAttempts: attempt + 1,
            totalDelay,
            lastError: err.message,
          });
        } else {
          log.error('Operation failed with non-retryable error', {
            operationName,
            attempt: attempt + 1,
            error: err.message,
          });
        }

        // Throw original error with context
        throw new RetryExhaustedError(operationName, attempt + 1, errors, err);
      }

      // Calculate delay
      const delay = calculateDelay(attempt, initialDelay, maxDelay, backoffMultiplier, jitter);
      totalDelay += delay;

      log.warn('Operation failed, retrying', {
        operationName,
        attempt: attempt + 1,
        maxRetries: maxRetries + 1,
        delay,
        error: err.message,
      });

      // Call onRetry callback
      if (onRetry) {
        onRetry(err, attempt, delay);
      }

      // Wait before retry
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }

  // This should never be reached, but TypeScript needs it
  throw new Error('Unexpected retry loop exit');
}

/**
 * Execute function with retry and return stats
 *
 * @param fn - Async function to execute
 * @param options - Retry options
 * @returns Result and statistics
 */
export async function retryWithStats<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<{ result: T; stats: RetryStats }> {
  const errors: Error[] = [];
  let totalDelay = 0;
  let successOnAttempt: number | undefined;

  const {
    maxRetries = 3,
    initialDelay = 1000,
    maxDelay = 30000,
    backoffMultiplier = 2,
    jitter = true,
    shouldRetry = defaultShouldRetry,
    onRetry,
    logger,
    operationName = 'Operation',
  } = options;

  const log = logger || createLogger({ name: 'Retry' });

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const result = await fn();
      successOnAttempt = attempt + 1;

      return {
        result,
        stats: {
          totalAttempts: attempt + 1,
          successOnAttempt,
          totalDelay,
          errors,
        },
      };
    } catch (error) {
      const err = error as Error;
      errors.push(err);

      const isLastAttempt = attempt === maxRetries;
      const canRetry = !isLastAttempt && shouldRetry(err, attempt);

      if (!canRetry) {
        throw new RetryExhaustedError(operationName, attempt + 1, errors, err);
      }

      const delay = calculateDelay(attempt, initialDelay, maxDelay, backoffMultiplier, jitter);
      totalDelay += delay;

      if (onRetry) {
        onRetry(err, attempt, delay);
      }

      log.warn('Operation failed, retrying', {
        operationName,
        attempt: attempt + 1,
        delay,
        error: err.message,
      });

      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }

  throw new Error('Unexpected retry loop exit');
}

/**
 * Error thrown when all retry attempts are exhausted
 */
export class RetryExhaustedError extends Error {
  constructor(
    public readonly operationName: string,
    public readonly attempts: number,
    public readonly errors: Error[],
    public readonly lastError: Error
  ) {
    super(
      `${operationName} failed after ${attempts} attempts. Last error: ${lastError.message}`
    );
    this.name = 'RetryExhaustedError';

    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    }
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

/**
 * Helper to check if error should not be retried (terminal errors)
 *
 * @param error - Error to check
 * @returns True if error is terminal and should not be retried
 */
export function isTerminalError(error: Error): boolean {
  const terminalCodes = [
    'EACCES', // Permission denied
    'EPERM', // Operation not permitted
    'INVALID_ARGUMENT',
    'SCHEMA_ERROR',
    'PARSE_ERROR',
    'SECURITY_ERROR',
  ];

  // Check error code
  if ('code' in error && typeof error.code === 'string') {
    return terminalCodes.includes(error.code);
  }

  // Check error message for specific patterns
  const message = error.message.toLowerCase();
  return (
    message.includes('permission denied') ||
    message.includes('invalid') ||
    message.includes('schema error') ||
    message.includes('security')
  );
}

/**
 * Retry only on transient errors (network, timeout, temporary failures)
 *
 * @param error - Error to check
 * @returns True if error is retryable
 */
export function shouldRetryTransientErrors(error: Error): boolean {
  // Don't retry terminal errors
  if (isTerminalError(error)) {
    return false;
  }

  // Retry these common transient error codes
  const retryableCodes = [
    'ECONNRESET', // Connection reset
    'ETIMEDOUT', // Connection timeout
    'ECONNREFUSED', // Connection refused
    'ENOTFOUND', // DNS lookup failed
    'EAGAIN', // Resource temporarily unavailable
    'EMFILE', // Too many open files
    'ENFILE', // File table overflow
  ];

  if ('code' in error && typeof error.code === 'string') {
    return retryableCodes.includes(error.code);
  }

  // Retry on timeout messages
  const message = error.message.toLowerCase();
  return message.includes('timeout') || message.includes('temporary');
}
