/**
 * BMAD Adapter Integration Tests
 *
 * Tests the adapter against a real BMAD fixture with actual YAML files.
 * Validates end-to-end functionality including discovery, loading, and search.
 */

import path from 'path';
import { BMADAdapter } from '../../src/adapters/bmad/adapter.js';

describe('BMADAdapter Integration Tests', () => {
  const TEST_BMAD_ROOT = path.join(
    __dirname,
    '..',
    'fixtures',
    'test-bmad'
  );
  let adapter: BMADAdapter;

  beforeEach(() => {
    adapter = new BMADAdapter({ rootPath: TEST_BMAD_ROOT });
  });

  describe('Initialization with Real BMAD Fixture', () => {
    it('should initialize with real BMAD fixture', async () => {
      await adapter.initialize();

      const stats = adapter.getStats();
      expect(stats.initialized).toBe(true);
      expect(stats.registryStats.totalAgents).toBeGreaterThan(0);
      expect(stats.workflowStats.totalWorkflows).toBeGreaterThan(0);
    });

    it('should discover all 5 agents from fixture', async () => {
      await adapter.initialize();

      const stats = adapter.getStats();
      expect(stats.registryStats.totalAgents).toBe(5);
    });

    it('should discover all 4 workflows from fixture', async () => {
      await adapter.initialize();

      const stats = adapter.getStats();
      expect(stats.workflowStats.totalWorkflows).toBe(4);
    });

    it('should have agents from bmm module', async () => {
      await adapter.initialize();

      const registry = adapter.getRegistry();
      const agents = registry.listAgents();
      const bmmAgents = agents.filter((a) => a.metadata.module === 'bmm');

      expect(bmmAgents.length).toBe(4);
    });

    it('should have agents from compliance module', async () => {
      await adapter.initialize();

      const registry = adapter.getRegistry();
      const agents = registry.listAgents();
      const complianceAgents = agents.filter((a) => a.metadata.module === 'cmpl');

      expect(complianceAgents.length).toBe(1);
    });
  });

  describe('Workflow Registry with Real Data', () => {
    beforeEach(async () => {
      await adapter.initialize();
    });

    it('should load workflow from bmm module', async () => {
      const registry = adapter.getWorkflowRegistry();
      const workflow = await registry.get('bmm', 'prd');

      expect(workflow).toBeDefined();
      expect(workflow?.name).toBe('prd');
      expect(workflow?.module).toBe('bmm');
    });

    it('should load workflow from compliance module', async () => {
      const registry = adapter.getWorkflowRegistry();
      const workflow = await registry.get('cmpl', 'compliance-check');

      expect(workflow).toBeDefined();
      expect(workflow?.name).toBe('compliance-check');
    });

    it('should get workflows for enterprise track', async () => {
      const workflows = await adapter.getWorkflowsForTrack('enterprise');

      expect(workflows.length).toBe(3); // prd, arch, compliance-check
    });

    it('should get workflows for method track', async () => {
      const workflows = await adapter.getWorkflowsForTrack('method');

      expect(workflows.length).toBe(2); // prd, tech-spec
    });

    it('should get workflows by phase', async () => {
      const workflows = await adapter.getWorkflowsForPhase('design');

      expect(workflows.length).toBeGreaterThanOrEqual(2);
    });

    it('should search workflows by multiple criteria', async () => {
      const workflows = await adapter.searchWorkflows({
        track: 'enterprise',
        module: 'bmm',
      });

      expect(workflows.length).toBe(2); // prd, arch
    });
  });

  describe('Track Selection with Real Context', () => {
    beforeEach(async () => {
      await adapter.initialize();
    });

    it('should select Quick Flow for simple changes', async () => {
      const result = await adapter.selectTrack({
        complexity: 2,
        estimatedLOC: 50,
        repoContext: {
          projectRoot: '/test',
          languages: ['typescript'],
          frameworks: [],
          fileCount: 1,
        },
      });

      expect(result.id).toBe('quick-flow');
    });

    it('should select Method for moderate complexity', async () => {
      const result = await adapter.selectTrack({
        complexity: 5,
        estimatedLOC: 300,
      });

      expect(result.id).toBe('method');
    });

    it('should select Enterprise for high complexity', async () => {
      const result = await adapter.selectTrack({
        complexity: 8,
      });

      expect(result.id).toBe('enterprise');
    });

    it('should select Enterprise for compliance requirements', async () => {
      const result = await adapter.selectTrack({
        complexity: 5,
        requiresCompliance: true,
      });

      expect(result.id).toBe('enterprise');
    });
  });

  describe('Statistics and Metadata', () => {
    beforeEach(async () => {
      await adapter.initialize();
    });

    it('should provide workflow statistics', () => {
      const stats = adapter.getStats();

      expect(stats.workflowStats.moduleCount).toBe(2);
      expect(stats.workflowStats.workflowsByModule.bmm).toBe(3);
      expect(stats.workflowStats.workflowsByModule.cmpl).toBe(1);
    });

    it('should provide agent statistics', () => {
      const stats = adapter.getStats();

      expect(stats.registryStats.totalModules).toBeGreaterThanOrEqual(2);
    });
  });
});
