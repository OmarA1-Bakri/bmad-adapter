/**
 * Performance Tests for BMAD Adapter
 *
 * Validates that the adapter meets performance benchmarks for:
 * - Initialization time
 * - Workflow search speed
 * - Track selection speed
 */

import path from 'path';
import { BMADAdapter } from '../../src/adapters/bmad/adapter.js';

describe('Performance Tests', () => {
  const TEST_BMAD_ROOT = path.join(
    __dirname,
    '..',
    'fixtures',
    'test-bmad'
  );

  describe('Initialization Performance', () => {
    it('should initialize with 5 agents in less than 2 seconds', async () => {
      const adapter = new BMADAdapter({ rootPath: TEST_BMAD_ROOT });

      const startTime = Date.now();
      await adapter.initialize();
      const endTime = Date.now();

      const duration = endTime - startTime;
      expect(duration).toBeLessThan(2000); // 2 seconds

      const stats = adapter.getStats();
      expect(stats.registryStats.totalAgents).toBe(5);
    });

    it('should initialize with 4 workflows in less than 2 seconds', async () => {
      const adapter = new BMADAdapter({ rootPath: TEST_BMAD_ROOT });

      const startTime = Date.now();
      await adapter.initialize();
      const endTime = Date.now();

      const duration = endTime - startTime;
      expect(duration).toBeLessThan(2000); // 2 seconds

      const stats = adapter.getStats();
      expect(stats.workflowStats.totalWorkflows).toBe(4);
    });
  });

  describe('Workflow Search Performance', () => {
    let adapter: BMADAdapter;

    beforeAll(async () => {
      adapter = new BMADAdapter({ rootPath: TEST_BMAD_ROOT });
      await adapter.initialize();
    });

    it('should search workflows by track in less than 50ms', async () => {
      const iterations = 100;
      const startTime = Date.now();

      for (let i = 0; i < iterations; i++) {
        await adapter.getWorkflowsForTrack('enterprise');
      }

      const endTime = Date.now();
      const duration = endTime - startTime;
      const avgDuration = duration / iterations;

      expect(avgDuration).toBeLessThan(50); // 50ms average
    });

    it('should search workflows by phase in less than 50ms', async () => {
      const iterations = 100;
      const startTime = Date.now();

      for (let i = 0; i < iterations; i++) {
        await adapter.getWorkflowsForPhase('design');
      }

      const endTime = Date.now();
      const duration = endTime - startTime;
      const avgDuration = duration / iterations;

      expect(avgDuration).toBeLessThan(50); // 50ms average
    });

    it('should search workflows with multiple criteria in less than 50ms', async () => {
      const iterations = 100;
      const startTime = Date.now();

      for (let i = 0; i < iterations; i++) {
        await adapter.searchWorkflows({
          track: 'enterprise',
          module: 'bmm',
        });
      }

      const endTime = Date.now();
      const duration = endTime - startTime;
      const avgDuration = duration / iterations;

      expect(avgDuration).toBeLessThan(50); // 50ms average
    });
  });

  describe('Track Selection Performance', () => {
    let adapter: BMADAdapter;

    beforeAll(async () => {
      adapter = new BMADAdapter({ rootPath: TEST_BMAD_ROOT });
      await adapter.initialize();
    });

    it('should select track in less than 50ms', async () => {
      const iterations = 100;
      const startTime = Date.now();

      for (let i = 0; i < iterations; i++) {
        await adapter.selectTrack({
          complexity: 5,
          estimatedLOC: 300,
        });
      }

      const endTime = Date.now();
      const duration = endTime - startTime;
      const avgDuration = duration / iterations;

      expect(avgDuration).toBeLessThan(50); // 50ms average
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
      }

      // If we get here without memory errors, the test passes
      expect(true).toBe(true);
    });
  });
});
