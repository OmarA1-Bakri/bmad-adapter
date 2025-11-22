/**
 * Metrics Collection Infrastructure
 *
 * Provides Prometheus-compatible metrics for production observability.
 * Supports counters, gauges, histograms, and summaries.
 *
 * @module Metrics
 */

import { Registry, Counter, Gauge, Histogram, Summary, collectDefaultMetrics } from 'prom-client';

/**
 * Label object for metrics
 */
export type Labels = Record<string, string | number>;

/**
 * Histogram bucket configuration
 */
export interface HistogramBuckets {
  buckets?: number[];
  percentiles?: number[];
}

/**
 * MetricsCollector interface - abstraction for metrics collection
 *
 * Provides methods for recording different metric types.
 * Can be implemented with actual Prometheus client or as NoOp for testing.
 */
export interface MetricsCollector {
  /**
   * Increment a counter by 1 or specified value
   *
   * Counters only go up and are used for counting events (requests, errors, cache hits, etc.)
   *
   * @param name - Metric name (e.g., 'agent_cache_lookups_total')
   * @param labels - Optional label values
   * @param value - Value to increment by (default: 1)
   */
  incrementCounter(name: string, labels?: Labels, value?: number): void;

  /**
   * Set a gauge to a specific value
   *
   * Gauges can go up and down and represent current state (cache size, queue depth, etc.)
   *
   * @param name - Metric name (e.g., 'agent_cache_size')
   * @param value - Current value
   * @param labels - Optional label values
   */
  setGauge(name: string, value: number, labels?: Labels): void;

  /**
   * Increment a gauge by specified value
   *
   * @param name - Metric name
   * @param value - Value to increment by (can be negative for decrement)
   * @param labels - Optional label values
   */
  incrementGauge(name: string, value: number, labels?: Labels): void;

  /**
   * Decrement a gauge by specified value
   *
   * @param name - Metric name
   * @param value - Value to decrement by
   * @param labels - Optional label values
   */
  decrementGauge(name: string, value: number, labels?: Labels): void;

  /**
   * Record a value in a histogram
   *
   * Histograms track distributions of values (latencies, sizes, etc.)
   *
   * @param name - Metric name (e.g., 'agent_lookup_duration_ms')
   * @param value - Value to record
   * @param labels - Optional label values
   */
  recordHistogram(name: string, value: number, labels?: Labels): void;

  /**
   * Record a value in a summary
   *
   * Summaries are similar to histograms but calculate quantiles on the client side
   *
   * @param name - Metric name
   * @param value - Value to record
   * @param labels - Optional label values
   */
  recordSummary(name: string, value: number, labels?: Labels): void;

  /**
   * Create a timer for measuring durations
   *
   * Returns a function that when called, records the elapsed time.
   *
   * @param name - Metric name
   * @param labels - Optional label values
   * @returns Function to call when measurement is complete
   *
   * @example
   * ```typescript
   * const endTimer = metrics.startTimer('operation_duration_ms');
   * // ... do work ...
   * endTimer(); // Records duration in milliseconds
   * ```
   */
  startTimer(name: string, labels?: Labels): () => void;

  /**
   * Export metrics in Prometheus text format
   *
   * @returns Promise resolving to metrics string
   */
  getMetrics(): Promise<string>;

  /**
   * Get metrics registry (for advanced use cases)
   *
   * @returns Prometheus registry instance
   */
  getRegistry(): Registry;

  /**
   * Clear all metrics (useful for testing)
   */
  clear(): void;
}

/**
 * Prometheus-based metrics collector
 *
 * Production implementation using prom-client.
 * Automatically registers default Node.js metrics (memory, CPU, event loop, etc.)
 */
export class PrometheusMetrics implements MetricsCollector {
  private readonly registry: Registry;
  private readonly counters: Map<string, Counter<string>>;
  private readonly gauges: Map<string, Gauge<string>>;
  private readonly histograms: Map<string, Histogram<string>>;
  private readonly summaries: Map<string, Summary<string>>;
  private readonly prefix: string;

  /**
   * Default histogram buckets for latency measurements (in milliseconds)
   * Covers: 1ms, 5ms, 10ms, 25ms, 50ms, 100ms, 250ms, 500ms, 1s, 2.5s, 5s, 10s
   */
  private static readonly DEFAULT_LATENCY_BUCKETS = [
    0.001, 0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10,
  ];

  /**
   * Default histogram buckets for size measurements (in bytes)
   * Covers: 100B, 1KB, 10KB, 100KB, 1MB, 10MB, 100MB
   */
  private static readonly DEFAULT_SIZE_BUCKETS = [
    100, 1000, 10000, 100000, 1000000, 10000000, 100000000,
  ];

  constructor(options?: {
    /** Metric name prefix (default: 'bmad_') */
    prefix?: string;
    /** Enable default Node.js metrics (default: true) */
    collectDefaultMetrics?: boolean;
    /** Custom registry (default: new Registry()) */
    registry?: Registry;
  }) {
    this.prefix = options?.prefix || 'bmad_';
    this.registry = options?.registry || new Registry();
    this.counters = new Map();
    this.gauges = new Map();
    this.histograms = new Map();
    this.summaries = new Map();

    // Collect default Node.js metrics (memory, CPU, etc.)
    if (options?.collectDefaultMetrics !== false) {
      collectDefaultMetrics({ register: this.registry });
    }
  }

  incrementCounter(name: string, labels?: Labels, value: number = 1): void {
    const counter = this.getOrCreateCounter(name, labels);
    counter.inc(labels || {}, value);
  }

  setGauge(name: string, value: number, labels?: Labels): void {
    const gauge = this.getOrCreateGauge(name, labels);
    gauge.set(labels || {}, value);
  }

  incrementGauge(name: string, value: number, labels?: Labels): void {
    const gauge = this.getOrCreateGauge(name, labels);
    gauge.inc(labels || {}, value);
  }

  decrementGauge(name: string, value: number, labels?: Labels): void {
    const gauge = this.getOrCreateGauge(name, labels);
    gauge.dec(labels || {}, value);
  }

  recordHistogram(name: string, value: number, labels?: Labels): void {
    const histogram = this.getOrCreateHistogram(name, labels);
    histogram.observe(labels || {}, value);
  }

  recordSummary(name: string, value: number, labels?: Labels): void {
    const summary = this.getOrCreateSummary(name, labels);
    summary.observe(labels || {}, value);
  }

  startTimer(name: string, labels?: Labels): () => void {
    const start = performance.now();
    return () => {
      const duration = performance.now() - start;
      this.recordHistogram(name, duration, labels);
    };
  }

  async getMetrics(): Promise<string> {
    return this.registry.metrics();
  }

  getRegistry(): Registry {
    return this.registry;
  }

  clear(): void {
    this.registry.clear();
    this.counters.clear();
    this.gauges.clear();
    this.histograms.clear();
    this.summaries.clear();
  }

  /**
   * Get or create a counter metric
   */
  private getOrCreateCounter(name: string, labels?: Labels): Counter<string> {
    const fullName = this.prefix + name;
    let counter = this.counters.get(fullName);

    if (!counter) {
      counter = new Counter({
        name: fullName,
        help: `Counter for ${name}`,
        labelNames: labels ? Object.keys(labels) : [],
        registers: [this.registry],
      });
      this.counters.set(fullName, counter);
    }

    return counter;
  }

  /**
   * Get or create a gauge metric
   */
  private getOrCreateGauge(name: string, labels?: Labels): Gauge<string> {
    const fullName = this.prefix + name;
    let gauge = this.gauges.get(fullName);

    if (!gauge) {
      gauge = new Gauge({
        name: fullName,
        help: `Gauge for ${name}`,
        labelNames: labels ? Object.keys(labels) : [],
        registers: [this.registry],
      });
      this.gauges.set(fullName, gauge);
    }

    return gauge;
  }

  /**
   * Get or create a histogram metric
   */
  private getOrCreateHistogram(name: string, labels?: Labels): Histogram<string> {
    const fullName = this.prefix + name;
    let histogram = this.histograms.get(fullName);

    if (!histogram) {
      // Use latency buckets for duration metrics, size buckets for size metrics
      const buckets = name.includes('duration') || name.includes('latency')
        ? PrometheusMetrics.DEFAULT_LATENCY_BUCKETS
        : PrometheusMetrics.DEFAULT_SIZE_BUCKETS;

      histogram = new Histogram({
        name: fullName,
        help: `Histogram for ${name}`,
        labelNames: labels ? Object.keys(labels) : [],
        buckets,
        registers: [this.registry],
      });
      this.histograms.set(fullName, histogram);
    }

    return histogram;
  }

  /**
   * Get or create a summary metric
   */
  private getOrCreateSummary(name: string, labels?: Labels): Summary<string> {
    const fullName = this.prefix + name;
    let summary = this.summaries.get(fullName);

    if (!summary) {
      summary = new Summary({
        name: fullName,
        help: `Summary for ${name}`,
        labelNames: labels ? Object.keys(labels) : [],
        percentiles: [0.5, 0.9, 0.95, 0.99],
        registers: [this.registry],
      });
      this.summaries.set(fullName, summary);
    }

    return summary;
  }
}

/**
 * No-op metrics collector for testing and disabled metrics
 *
 * All methods are no-ops, safe to use in tests without performance impact.
 */
export class NoOpMetrics implements MetricsCollector {
  incrementCounter(_name: string, _labels?: Labels, _value?: number): void {
    // No-op
  }

  setGauge(_name: string, _value: number, _labels?: Labels): void {
    // No-op
  }

  incrementGauge(_name: string, _value: number, _labels?: Labels): void {
    // No-op
  }

  decrementGauge(_name: string, _value: number, _labels?: Labels): void {
    // No-op
  }

  recordHistogram(_name: string, _value: number, _labels?: Labels): void {
    // No-op
  }

  recordSummary(_name: string, _value: number, _labels?: Labels): void {
    // No-op
  }

  startTimer(_name: string, _labels?: Labels): () => void {
    return () => {
      // No-op
    };
  }

  async getMetrics(): Promise<string> {
    return '';
  }

  getRegistry(): Registry {
    return new Registry();
  }

  clear(): void {
    // No-op
  }
}

/**
 * Create a metrics collector based on environment
 *
 * - Production: PrometheusMetrics
 * - Test: NoOpMetrics (unless ENABLE_METRICS_IN_TESTS=true)
 * - Development: PrometheusMetrics
 *
 * @param options - Metrics options
 * @returns MetricsCollector instance
 */
export function createMetrics(options?: {
  enabled?: boolean;
  prefix?: string;
  collectDefaultMetrics?: boolean;
}): MetricsCollector {
  const isTest = process.env.NODE_ENV === 'test';
  const enableInTests = process.env.ENABLE_METRICS_IN_TESTS === 'true';
  const enabled = options?.enabled !== false;

  // Disable metrics in tests unless explicitly enabled
  if (isTest && !enableInTests) {
    return new NoOpMetrics();
  }

  // Return NoOpMetrics if explicitly disabled
  if (!enabled) {
    return new NoOpMetrics();
  }

  return new PrometheusMetrics(options);
}

/**
 * Metric name constants
 *
 * Centralized metric names to avoid typos and ensure consistency.
 */
export const METRIC_NAMES = {
  // Agent Registry metrics
  AGENT_CACHE_LOOKUPS: 'agent_cache_lookups_total',
  AGENT_CACHE_HITS: 'agent_cache_hits_total',
  AGENT_CACHE_MISSES: 'agent_cache_misses_total',
  AGENT_CACHE_SIZE: 'agent_cache_size',
  AGENT_LRU_CACHE_SIZE: 'agent_lru_cache_size',
  AGENT_LOOKUP_DURATION: 'agent_lookup_duration_ms',
  AGENT_REGISTRATION_DURATION: 'agent_registration_duration_ms',
  AGENT_CUSTOMIZATION_SUCCESS: 'agent_customization_success_total',
  AGENT_CUSTOMIZATION_FAILURE: 'agent_customization_failure_total',
  AGENT_SEARCH_DURATION: 'agent_search_duration_ms',
  AGENT_SEARCH_RESULTS: 'agent_search_results_total',

  // Workflow Registry metrics
  WORKFLOW_LOOKUPS: 'workflow_lookups_total',
  WORKFLOW_LOOKUP_DURATION: 'workflow_lookup_duration_ms',
  WORKFLOW_LAZY_LOAD_DURATION: 'workflow_lazy_load_duration_ms',
  WORKFLOW_INDEX_SIZE: 'workflow_index_size',
  WORKFLOW_PHASE_INDEX_SIZE: 'workflow_phase_index_size',
  WORKFLOW_TRACK_INDEX_SIZE: 'workflow_track_index_size',
  WORKFLOW_SEARCH_DURATION: 'workflow_search_duration_ms',
  WORKFLOW_SEARCH_RESULTS: 'workflow_search_results_total',

  // BMAD Adapter metrics
  ADAPTER_INITIALIZATION_DURATION: 'adapter_initialization_duration_ms',
  ADAPTER_INITIALIZATION_SUCCESS: 'adapter_initialization_success_total',
  ADAPTER_INITIALIZATION_FAILURE: 'adapter_initialization_failure_total',
  ADAPTER_TRACK_SELECTION_DURATION: 'adapter_track_selection_duration_ms',
  ADAPTER_AGENTS_LOADED: 'adapter_agents_loaded_total',
  ADAPTER_WORKFLOWS_LOADED: 'adapter_workflows_loaded_total',
  ADAPTER_ERRORS: 'adapter_errors_total',

  // Manifest Loader metrics
  MANIFEST_LOAD_DURATION: 'manifest_load_duration_ms',
  MANIFEST_LOAD_SUCCESS: 'manifest_load_success_total',
  MANIFEST_LOAD_FAILURE: 'manifest_load_failure_total',
  MANIFEST_PARSE_DURATION: 'manifest_parse_duration_ms',
  MANIFEST_YAML_SIZE_BYTES: 'manifest_yaml_size_bytes',

  // General performance metrics
  OPERATION_DURATION: 'operation_duration_ms',
  OPERATION_SUCCESS: 'operation_success_total',
  OPERATION_FAILURE: 'operation_failure_total',
} as const;
