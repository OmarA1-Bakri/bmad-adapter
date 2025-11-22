/**
 * Circuit Breaker Pattern Implementation
 *
 * Provides fault tolerance and graceful degradation by:
 * - Tracking failure rates
 * - Opening circuit after threshold reached
 * - Auto-recovery mechanism with half-open state
 * - Configurable failure threshold and timeout
 *
 * States:
 * - CLOSED: Normal operation (failures < threshold)
 * - OPEN: Circuit tripped (all calls fail fast)
 * - HALF_OPEN: Testing recovery (single call allowed)
 *
 * @module CircuitBreaker
 */

import { Logger, createLogger } from './logger.js';

/**
 * Circuit breaker states
 */
export type CircuitState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';

/**
 * Circuit breaker options
 */
export interface CircuitBreakerOptions {
  /** Name of the circuit breaker (for logging) */
  name: string;

  /** Number of failures before opening circuit (default: 5) */
  failureThreshold?: number;

  /** Time in milliseconds to wait before attempting recovery (default: 60000) */
  resetTimeout?: number;

  /** Time window in milliseconds for counting failures (default: 60000) */
  timeWindow?: number;

  /** Success threshold in HALF_OPEN state before closing (default: 2) */
  successThreshold?: number;

  /** Logger instance */
  logger?: Logger;

  /** Callback when state changes */
  onStateChange?: (state: CircuitState) => void;
}

/**
 * Failure record for tracking
 */
interface FailureRecord {
  timestamp: number;
  error: Error;
}

/**
 * Circuit breaker statistics
 */
export interface CircuitBreakerStats {
  state: CircuitState;
  failures: number;
  successes: number;
  consecutiveFailures: number;
  consecutiveSuccesses: number;
  lastFailureTime?: number;
  lastSuccessTime?: number;
  lastStateChange?: number;
  totalCalls: number;
  failedCalls: number;
  successfulCalls: number;
  rejectedCalls: number;
}

/**
 * Circuit Breaker Implementation
 *
 * Prevents cascading failures by failing fast when a service is degraded.
 * Automatically attempts recovery after a timeout period.
 *
 * @example
 * ```typescript
 * const breaker = new CircuitBreaker({
 *   name: 'AgentLoader',
 *   failureThreshold: 3,
 *   resetTimeout: 30000
 * });
 *
 * try {
 *   const result = await breaker.execute(async () => {
 *     return await loadAgent(agentPath);
 *   });
 * } catch (error) {
 *   // Handle failure or circuit open
 * }
 * ```
 */
export class CircuitBreaker {
  private state: CircuitState = 'CLOSED';
  private failures: FailureRecord[] = [];
  private consecutiveFailures = 0;
  private consecutiveSuccesses = 0;
  private lastFailureTime?: number;
  private lastSuccessTime?: number;
  private lastStateChange?: number;
  private nextAttemptTime?: number;

  // Statistics
  private totalCalls = 0;
  private failedCalls = 0;
  private successfulCalls = 0;
  private rejectedCalls = 0;

  private readonly name: string;
  private readonly failureThreshold: number;
  private readonly resetTimeout: number;
  private readonly timeWindow: number;
  private readonly successThreshold: number;
  private readonly logger: Logger;
  private readonly onStateChange?: (state: CircuitState) => void;

  constructor(options: CircuitBreakerOptions) {
    this.name = options.name;
    this.failureThreshold = options.failureThreshold || 5;
    this.resetTimeout = options.resetTimeout || 60000;
    this.timeWindow = options.timeWindow || 60000;
    this.successThreshold = options.successThreshold || 2;
    this.logger = options.logger || createLogger({ name: `CircuitBreaker:${this.name}` });
    this.onStateChange = options.onStateChange;
  }

  /**
   * Execute a function with circuit breaker protection
   *
   * @param fn - Async function to execute
   * @returns Result of the function
   * @throws {CircuitBreakerOpenError} If circuit is open
   */
  async execute<T>(fn: () => Promise<T>): Promise<T> {
    this.totalCalls++;

    // Check if we should attempt the call
    if (!this.canAttempt()) {
      this.rejectedCalls++;
      throw new CircuitBreakerOpenError(
        this.name,
        this.nextAttemptTime ? this.nextAttemptTime - Date.now() : 0
      );
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure(error as Error);
      throw error;
    }
  }

  /**
   * Check if call can be attempted based on circuit state
   *
   * @returns True if call can be attempted
   * @private
   */
  private canAttempt(): boolean {
    const now = Date.now();

    switch (this.state) {
      case 'CLOSED':
        return true;

      case 'OPEN':
        // Check if we should try recovery
        if (this.nextAttemptTime && now >= this.nextAttemptTime) {
          this.transitionTo('HALF_OPEN');
          return true;
        }
        return false;

      case 'HALF_OPEN':
        // Only allow one call at a time in HALF_OPEN
        return true;
    }
  }

  /**
   * Handle successful execution
   * @private
   */
  private onSuccess(): void {
    this.successfulCalls++;
    this.consecutiveFailures = 0;
    this.consecutiveSuccesses++;
    this.lastSuccessTime = Date.now();

    if (this.state === 'HALF_OPEN') {
      // Check if we've had enough successes to close the circuit
      if (this.consecutiveSuccesses >= this.successThreshold) {
        this.transitionTo('CLOSED');
        this.logger.info('Circuit breaker closed after successful recovery', {
          name: this.name,
          consecutiveSuccesses: this.consecutiveSuccesses,
        });
      }
    }
  }

  /**
   * Handle failed execution
   * @private
   */
  private onFailure(error: Error): void {
    this.failedCalls++;
    this.consecutiveSuccesses = 0;
    this.consecutiveFailures++;
    this.lastFailureTime = Date.now();

    // Record failure
    this.failures.push({
      timestamp: this.lastFailureTime,
      error,
    });

    // Clean up old failures outside time window
    this.cleanupOldFailures();

    if (this.state === 'HALF_OPEN') {
      // Failed during recovery attempt - go back to OPEN
      this.transitionTo('OPEN');
      this.logger.warn('Circuit breaker opened after failed recovery attempt', {
        name: this.name,
        error: error.message,
      });
    } else if (this.state === 'CLOSED') {
      // Check if we should open the circuit
      if (this.shouldOpen()) {
        this.transitionTo('OPEN');
        this.logger.error('Circuit breaker opened due to failure threshold', {
          name: this.name,
          failureThreshold: this.failureThreshold,
          failures: this.failures.length,
          consecutiveFailures: this.consecutiveFailures,
        });
      }
    }
  }

  /**
   * Check if circuit should open based on failures
   * @private
   */
  private shouldOpen(): boolean {
    // Two conditions to open:
    // 1. Consecutive failures reached threshold
    // 2. Failures within time window reached threshold
    return (
      this.consecutiveFailures >= this.failureThreshold ||
      this.failures.length >= this.failureThreshold
    );
  }

  /**
   * Transition to a new state
   * @private
   */
  private transitionTo(newState: CircuitState): void {
    const oldState = this.state;
    this.state = newState;
    this.lastStateChange = Date.now();

    if (newState === 'OPEN') {
      this.nextAttemptTime = this.lastStateChange + this.resetTimeout;
      this.consecutiveSuccesses = 0;
    } else if (newState === 'CLOSED') {
      this.failures = [];
      this.consecutiveFailures = 0;
      this.consecutiveSuccesses = 0;
      this.nextAttemptTime = undefined;
    } else if (newState === 'HALF_OPEN') {
      this.consecutiveSuccesses = 0;
    }

    if (this.onStateChange) {
      this.onStateChange(newState);
    }

    this.logger.info('Circuit breaker state changed', {
      name: this.name,
      oldState,
      newState,
      nextAttemptTime: this.nextAttemptTime,
    });
  }

  /**
   * Remove failures outside the time window
   * @private
   */
  private cleanupOldFailures(): void {
    const now = Date.now();
    const cutoff = now - this.timeWindow;
    this.failures = this.failures.filter((f) => f.timestamp > cutoff);
  }

  /**
   * Get current circuit state
   */
  getState(): CircuitState {
    return this.state;
  }

  /**
   * Get circuit breaker statistics
   */
  getStats(): CircuitBreakerStats {
    return {
      state: this.state,
      failures: this.failures.length,
      successes: this.consecutiveSuccesses,
      consecutiveFailures: this.consecutiveFailures,
      consecutiveSuccesses: this.consecutiveSuccesses,
      lastFailureTime: this.lastFailureTime,
      lastSuccessTime: this.lastSuccessTime,
      lastStateChange: this.lastStateChange,
      totalCalls: this.totalCalls,
      failedCalls: this.failedCalls,
      successfulCalls: this.successfulCalls,
      rejectedCalls: this.rejectedCalls,
    };
  }

  /**
   * Manually reset the circuit breaker (force close)
   */
  reset(): void {
    this.logger.info('Circuit breaker manually reset', {
      name: this.name,
      previousState: this.state,
    });
    this.transitionTo('CLOSED');
  }

  /**
   * Check if circuit is open
   */
  isOpen(): boolean {
    return this.state === 'OPEN';
  }

  /**
   * Check if circuit is closed
   */
  isClosed(): boolean {
    return this.state === 'CLOSED';
  }

  /**
   * Check if circuit is half-open
   */
  isHalfOpen(): boolean {
    return this.state === 'HALF_OPEN';
  }
}

/**
 * Error thrown when circuit breaker is open
 */
export class CircuitBreakerOpenError extends Error {
  constructor(
    public readonly circuitName: string,
    public readonly retryAfter: number
  ) {
    super(
      `Circuit breaker '${circuitName}' is OPEN. Retry after ${Math.ceil(retryAfter / 1000)}s`
    );
    this.name = 'CircuitBreakerOpenError';

    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    }
    Object.setPrototypeOf(this, new.target.prototype);
  }
}
