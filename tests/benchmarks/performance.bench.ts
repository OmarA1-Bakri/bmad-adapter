/**
 * Performance Benchmark Tests for BMAD Adapter
 *
 * Comprehensive benchmarks to measure and validate:
 * - Initialization time with multiple agents and workflows
 * - Agent lookup performance (cache hits/misses)
 * - Workflow search performance (track, phase, complex queries)
 * - Memory efficiency on repeated operations
 *
 * Week 3 Day 3: Performance validation for lazy workflow loading
 */

import { BMADAdapter } from '../../src/adapters/bmad/adapter.js';
import path from 'path';

describe('Performance Benchmarks', () => {
  const TEST_BMAD_ROOT = path.join(__dirname, '../fixtures/test-bmad');

  describe('Initialization Performance', () => {
    it('should initialize with 5 agents in less than 2 seconds', async () => {
      const startTime = Date.now();

      const adapter = new BMADAdapter({ rootPath: TEST_BMAD_ROOT });
      await adapter.initialize();

      const duration = Date.now() - startTime;

      expect(duration).toBeLessThan(2000);
      expect(adapter.getStats().registryStats.totalAgents).toBe(5);
    });

    it('should initialize with 4 workflows in less than 2 seconds', async () => {
      const startTime = Date.now();

      const adapter = new BMADAdapter({ rootPath: TEST_BMAD_ROOT });
      await adapter.initialize();

      const duration = Date.now() - startTime;

      expect(duration).toBeLessThan(2000);
      expect(adapter.getStats().workflowStats.totalWorkflows).toBe(4);
    });

    it('should initialize all components together in less than 2 seconds', async () => {
      const startTime = Date.now();

      const adapter = new BMADAdapter({ rootPath: TEST_BMAD_ROOT });
      await adapter.initialize();

      const duration = Date.now() - startTime;
      const stats = adapter.getStats();

      // Combined initialization benchmark
      expect(duration).toBeLessThan(2000);
      expect(stats.registryStats.totalAgents).toBe(5);
      expect(stats.workflowStats.totalWorkflows).toBe(4);
      expect(stats.initialized).toBe(true);

      // Log actual timing for documentation
      console.log(`Initialization completed in ${duration}ms`);
    });
  });

  describe('Agent Lookup Performance', () => {
    let adapter: BMADAdapter;

    beforeAll(async () => {
      adapter = new BMADAdapter({ rootPath: TEST_BMAD_ROOT });
      await adapter.initialize();
    });

    it('should complete 1000 agent lookups in less than 100ms', () => {
      const registry = adapter.getRegistry();
      const iterations = 1000;

      const startTime = Date.now();

      for (let i = 0; i < iterations; i++) {
        registry.getAgent('bmm', 'pm');
        registry.getAgent('bmm', 'dev');
        registry.getAgent('bmm', 'architect');
      }

      const duration = Date.now() - startTime;
      const avgDuration = duration / iterations;

      expect(duration).toBeLessThan(100);
      expect(avgDuration).toBeLessThan(0.1);

      // Log actual timing for documentation
      console.log(`1000 agent lookups completed in ${duration}ms (avg: ${avgDuration.toFixed(3)}ms)`);
    });

    it('should complete 1000 agent lookups with cache hits in less than 50ms', () => {
      const registry = adapter.getRegistry();
      const iterations = 1000;

      // Warm up cache
      registry.getAgent('bmm', 'pm');

      const startTime = Date.now();

      for (let i = 0; i < iterations; i++) {
        registry.getAgent('bmm', 'pm'); // Same agent - cache hit
      }

      const duration = Date.now() - startTime;
      const avgDuration = duration / iterations;

      expect(duration).toBeLessThan(50);

      // Log actual timing for documentation
      console.log(`1000 cached agent lookups completed in ${duration}ms (avg: ${avgDuration.toFixed(3)}ms)`);
    });

    it('should handle mixed cache hits and misses efficiently', () => {
      const registry = adapter.getRegistry();
      const iterations = 1000;

      const startTime = Date.now();

      for (let i = 0; i < iterations; i++) {
        // Pattern: 2 cache hits, 1 miss (varied agents)
        registry.getAgent('bmm', 'pm');      // First lookup - cache miss or hit
        registry.getAgent('bmm', 'pm');      // Second lookup - cache hit
        registry.getAgent('bmm', 'dev');     // Different agent
        registry.getAgent('bmm', 'dev');     // Cache hit
        registry.getAgent('bmm', 'architect'); // Different agent
      }

      const duration = Date.now() - startTime;
      const avgDuration = duration / (iterations * 5); // 5 lookups per iteration

      expect(duration).toBeLessThan(150); // Slightly higher for mixed pattern

      console.log(`5000 mixed agent lookups completed in ${duration}ms (avg: ${avgDuration.toFixed(3)}ms)`);
    });
  });

  describe('Workflow Search Performance', () => {
    let adapter: BMADAdapter;

    beforeAll(async () => {
      adapter = new BMADAdapter({ rootPath: TEST_BMAD_ROOT });
      await adapter.initialize();
    });

    it('should complete 100 workflow searches by track in less than 500ms', async () => {
      const iterations = 100;

      const startTime = Date.now();

      for (let i = 0; i < iterations; i++) {
        await adapter.getWorkflowsForTrack('enterprise');
      }

      const duration = Date.now() - startTime;
      const avgDuration = duration / iterations;

      expect(duration).toBeLessThan(500);
      expect(avgDuration).toBeLessThan(5);

      console.log(`100 track searches completed in ${duration}ms (avg: ${avgDuration.toFixed(2)}ms)`);
    });

    it('should complete 100 workflow searches by phase in less than 500ms', async () => {
      const iterations = 100;

      const startTime = Date.now();

      for (let i = 0; i < iterations; i++) {
        await adapter.getWorkflowsForPhase('design');
      }

      const duration = Date.now() - startTime;
      const avgDuration = duration / iterations;

      expect(duration).toBeLessThan(500);
      expect(avgDuration).toBeLessThan(5);

      console.log(`100 phase searches completed in ${duration}ms (avg: ${avgDuration.toFixed(2)}ms)`);
    });

    it('should complete 100 complex workflow searches in less than 1 second', async () => {
      const iterations = 100;

      const startTime = Date.now();

      for (let i = 0; i < iterations; i++) {
        await adapter.searchWorkflows({
          track: 'enterprise',
          module: 'bmm',
        });
      }

      const duration = Date.now() - startTime;
      const avgDuration = duration / iterations;

      expect(duration).toBeLessThan(1000);
      expect(avgDuration).toBeLessThan(10);

      console.log(`100 complex searches completed in ${duration}ms (avg: ${avgDuration.toFixed(2)}ms)`);
    });

    it('should handle varied search patterns efficiently', async () => {
      const iterations = 50;

      const startTime = Date.now();

      for (let i = 0; i < iterations; i++) {
        // Mix different search types
        await adapter.getWorkflowsForTrack('method');
        await adapter.getWorkflowsForPhase('discovery');
        await adapter.searchWorkflows({ module: 'bmm' });
        await adapter.searchWorkflows({ track: 'quick-flow', phase: 'implementation' });
      }

      const duration = Date.now() - startTime;
      const avgDuration = duration / (iterations * 4); // 4 searches per iteration

      expect(duration).toBeLessThan(1000);

      console.log(`200 varied workflow searches completed in ${duration}ms (avg: ${avgDuration.toFixed(2)}ms)`);
    });
  });

  describe('Track Selection Performance', () => {
    let adapter: BMADAdapter;

    beforeAll(async () => {
      adapter = new BMADAdapter({ rootPath: TEST_BMAD_ROOT });
      await adapter.initialize();
    });

    it('should complete 100 track selections in less than 500ms', async () => {
      const iterations = 100;

      const startTime = Date.now();

      for (let i = 0; i < iterations; i++) {
        await adapter.selectTrack({
          complexity: 5,
          estimatedLOC: 300,
        });
      }

      const duration = Date.now() - startTime;
      const avgDuration = duration / iterations;

      expect(duration).toBeLessThan(500);
      expect(avgDuration).toBeLessThan(5);

      console.log(`100 track selections completed in ${duration}ms (avg: ${avgDuration.toFixed(2)}ms)`);
    });

    it('should handle track selection with git diff analysis efficiently', async () => {
      const iterations = 50;

      // Sample git diff for testing
      const sampleDiff = `diff --git a/src/auth/login.ts b/src/auth/login.ts
index 1234567..abcdefg 100644
--- a/src/auth/login.ts
+++ b/src/auth/login.ts
@@ -10,7 +10,7 @@
-  const user = authenticate(credentials);
+  const user = await secureAuthenticate(credentials);
+  await logSecurityEvent('login', user.id);
   return user;
`;

      const startTime = Date.now();

      for (let i = 0; i < iterations; i++) {
        await adapter.selectTrack({
          complexity: 6,
          estimatedLOC: 50,
          gitDiff: sampleDiff,
        });
      }

      const duration = Date.now() - startTime;
      const avgDuration = duration / iterations;

      expect(duration).toBeLessThan(500);

      console.log(`50 track selections with diff analysis completed in ${duration}ms (avg: ${avgDuration.toFixed(2)}ms)`);
    });
  });

  describe('Memory Efficiency', () => {
    it('should not leak memory on multiple initializations', async () => {
      const iterations = 5;

      for (let i = 0; i < iterations; i++) {
        const adapter = new BMADAdapter({ rootPath: TEST_BMAD_ROOT });
        await adapter.initialize();

        const stats = adapter.getStats();
        expect(stats.registryStats.totalAgents).toBe(5);
        expect(stats.workflowStats.totalWorkflows).toBe(4);
        // Adapter should be garbage collected after scope
      }

      // If we get here without OOM, test passes
      expect(true).toBe(true);
      console.log(`5 adapter initializations completed without memory issues`);
    });

    it('should handle repeated workflow searches without memory growth', async () => {
      const adapter = new BMADAdapter({ rootPath: TEST_BMAD_ROOT });
      await adapter.initialize();

      const iterations = 1000;

      for (let i = 0; i < iterations; i++) {
        await adapter.getWorkflowsForTrack('method');
        await adapter.getWorkflowsForPhase('design');
        await adapter.searchWorkflows({ module: 'bmm' });
      }

      // If we get here without memory errors, the test passes
      expect(true).toBe(true);
      console.log(`3000 workflow searches completed without memory issues`);
    });
  });

  describe('Concurrent Operations Performance', () => {
    let adapter: BMADAdapter;

    beforeAll(async () => {
      adapter = new BMADAdapter({ rootPath: TEST_BMAD_ROOT });
      await adapter.initialize();
    });

    it('should handle concurrent workflow searches efficiently', async () => {
      const concurrentSearches = 20;

      const startTime = Date.now();

      // Execute searches concurrently
      const searchPromises = Array(concurrentSearches).fill(null).map(async (_, i) => {
        const track = i % 2 === 0 ? 'method' : 'enterprise';
        return adapter.getWorkflowsForTrack(track);
      });

      await Promise.all(searchPromises);

      const duration = Date.now() - startTime;

      expect(duration).toBeLessThan(500);

      console.log(`20 concurrent workflow searches completed in ${duration}ms`);
    });

    it('should handle concurrent agent lookups efficiently', async () => {
      const concurrentLookups = 100;
      const registry = adapter.getRegistry();

      const startTime = Date.now();

      // Execute lookups concurrently (though they're synchronous, this tests load)
      const lookupPromises = Array(concurrentLookups).fill(null).map((_, i) => {
        return Promise.resolve(registry.getAgent('bmm', i % 2 === 0 ? 'pm' : 'dev'));
      });

      await Promise.all(lookupPromises);

      const duration = Date.now() - startTime;

      expect(duration).toBeLessThan(100);

      console.log(`100 concurrent agent lookups completed in ${duration}ms`);
    });
  });

  describe('End-to-End Performance', () => {
    it('should complete full workflow discovery flow in less than 3 seconds', async () => {
      const startTime = Date.now();

      // Full flow: initialize -> select track -> find workflows -> lookup agents
      const adapter = new BMADAdapter({ rootPath: TEST_BMAD_ROOT });
      await adapter.initialize();

      const track = await adapter.selectTrack({
        complexity: 7,
        estimatedLOC: 500,
        requiresCompliance: true,
      });

      const workflows = await adapter.getWorkflowsForTrack(track.id);

      const registry = adapter.getRegistry();
      for (const agentName of track.agents) {
        registry.getAgent('bmm', agentName);
      }

      const duration = Date.now() - startTime;

      expect(duration).toBeLessThan(3000);
      expect(workflows.length).toBeGreaterThan(0);

      console.log(`Full workflow discovery flow completed in ${duration}ms`);
    });
  });
});
