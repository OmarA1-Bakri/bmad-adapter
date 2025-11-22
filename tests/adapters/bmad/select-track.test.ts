/**
 * Tests for BMADAdapter.selectTrack() method
 *
 * Verifies track selection logic based on:
 * - Estimated lines of change (LOC)
 * - Complexity level (1-10)
 * - Compliance requirements
 * - Architecture changes
 */

import { BMADAdapter } from '../../../src/adapters/bmad/index.js';
import type { TrackCriteria } from '../../../src/adapters/bmad/adapter.js';
import type { RepoContext } from '../../../src/adapters/bmad/types.js';

// Mock filesystem for initialize()
jest.mock('fs', () => ({
  promises: {
    access: jest.fn(),
    readdir: jest.fn(),
  },
}));

// Standard mock repo context for tests
const mockRepoContext: RepoContext = {
  projectRoot: '/mock/project',
  languages: ['typescript'],
  frameworks: ['jest'],
  fileCount: 100,
};

describe('BMADAdapter.selectTrack()', () => {
  let adapter: BMADAdapter;

  beforeEach(async () => {
    // Create adapter
    adapter = new BMADAdapter({ rootPath: '/mock/path' });

    // Mock successful initialization (no agents needed for selectTrack tests)
    const fs = await import('fs');

    (fs.promises.access as jest.Mock).mockResolvedValue(undefined);
    (fs.promises.readdir as jest.Mock).mockResolvedValue([]);

    await adapter.initialize();
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('Enterprise track selection', () => {
    it('should select enterprise track when requiresCompliance=true', async () => {
      const criteria: TrackCriteria = {
        repoContext: mockRepoContext,
        requiresCompliance: true,
        estimatedLOC: 50,
        complexity: 2,
      };

      const result = await adapter.selectTrack(criteria);

      expect(result.id).toBe('enterprise');
      expect(result.rationale).toContain('Compliance');
      expect(result.recommendedWorkflows).toContain('prd');
      expect(result.recommendedWorkflows).toContain('arch');
      expect(result.recommendedWorkflows).toContain('security-review');
      expect(result.agents).toContain('pm');
      expect(result.agents).toContain('architect');
      expect(result.agents).toContain('security-engineer');
    });

    it('should select enterprise track when complexity = 8 (boundary)', async () => {
      const criteria: TrackCriteria = {
        repoContext: mockRepoContext,
        complexity: 8,
      };

      const result = await adapter.selectTrack(criteria);

      expect(result.id).toBe('enterprise');
      expect(result.rationale).toContain('High complexity');
    });

    it('should select enterprise track when complexity = 9', async () => {
      const criteria: TrackCriteria = {
        repoContext: mockRepoContext,
        complexity: 9,
      };

      const result = await adapter.selectTrack(criteria);

      expect(result.id).toBe('enterprise');
    });

    it('should select enterprise track when complexity = 10 (max)', async () => {
      const criteria: TrackCriteria = {
        repoContext: mockRepoContext,
        complexity: 10,
      };

      const result = await adapter.selectTrack(criteria);

      expect(result.id).toBe('enterprise');
    });

    it('should select enterprise when both requiresCompliance=true AND high complexity', async () => {
      const criteria: TrackCriteria = {
        repoContext: mockRepoContext,
        requiresCompliance: true,
        complexity: 9,
      };

      const result = await adapter.selectTrack(criteria);

      expect(result.id).toBe('enterprise');
      // Should use compliance rationale (first condition)
      expect(result.rationale).toContain('Compliance');
    });

    it('should select enterprise even with low LOC if requiresCompliance=true', async () => {
      const criteria: TrackCriteria = {
        repoContext: mockRepoContext,
        requiresCompliance: true,
        estimatedLOC: 10, // Very small change
        complexity: 1, // Very simple
      };

      const result = await adapter.selectTrack(criteria);

      expect(result.id).toBe('enterprise');
      expect(result.rationale).toContain('Compliance');
    });
  });

  describe('Quick Flow track selection', () => {
    it('should select quick-flow when LOC < 100 and complexity <= 3', async () => {
      const criteria: TrackCriteria = {
        repoContext: mockRepoContext,
        estimatedLOC: 50,
        complexity: 2,
      };

      const result = await adapter.selectTrack(criteria);

      expect(result.id).toBe('quick-flow');
      expect(result.rationale).toContain('Small change');
      expect(result.rationale).toContain('low complexity');
      expect(result.recommendedWorkflows).toContain('tech-spec');
      expect(result.agents).toContain('dev');
    });

    it('should select quick-flow when LOC = 99 (boundary)', async () => {
      const criteria: TrackCriteria = {
        repoContext: mockRepoContext,
        estimatedLOC: 99,
        complexity: 3,
      };

      const result = await adapter.selectTrack(criteria);

      expect(result.id).toBe('quick-flow');
    });

    it('should select quick-flow when complexity = 3 (boundary)', async () => {
      const criteria: TrackCriteria = {
        repoContext: mockRepoContext,
        estimatedLOC: 50,
        complexity: 3,
      };

      const result = await adapter.selectTrack(criteria);

      expect(result.id).toBe('quick-flow');
    });

    it('should select quick-flow when LOC = 1 (minimal change)', async () => {
      const criteria: TrackCriteria = {
        repoContext: mockRepoContext,
        estimatedLOC: 1,
        complexity: 1,
      };

      const result = await adapter.selectTrack(criteria);

      expect(result.id).toBe('quick-flow');
    });

    it('should NOT select quick-flow when LOC = 100 (boundary)', async () => {
      const criteria: TrackCriteria = {
        repoContext: mockRepoContext,
        estimatedLOC: 100,
        complexity: 2,
      };

      const result = await adapter.selectTrack(criteria);

      expect(result.id).toBe('method'); // Should default to method
    });

    it('should NOT select quick-flow when complexity = 4 (boundary)', async () => {
      const criteria: TrackCriteria = {
        repoContext: mockRepoContext,
        estimatedLOC: 50,
        complexity: 4,
      };

      const result = await adapter.selectTrack(criteria);

      expect(result.id).toBe('method');
    });

    it('should NOT select quick-flow when LOC = 150 (too large)', async () => {
      const criteria: TrackCriteria = {
        repoContext: mockRepoContext,
        estimatedLOC: 150,
        complexity: 2,
      };

      const result = await adapter.selectTrack(criteria);

      expect(result.id).toBe('method');
    });

    it('should NOT select quick-flow when complexity = 5 (too complex)', async () => {
      const criteria: TrackCriteria = {
        repoContext: mockRepoContext,
        estimatedLOC: 50,
        complexity: 5,
      };

      const result = await adapter.selectTrack(criteria);

      expect(result.id).toBe('method');
    });
  });

  describe('Method track (default)', () => {
    it('should select method track for medium complexity', async () => {
      const criteria: TrackCriteria = {
        repoContext: mockRepoContext,
        estimatedLOC: 200,
        complexity: 5,
      };

      const result = await adapter.selectTrack(criteria);

      expect(result.id).toBe('method');
      expect(result.rationale).toContain('Standard product development');
      expect(result.recommendedWorkflows).toContain('prd');
      expect(result.recommendedWorkflows).toContain('tech-spec');
      expect(result.agents).toContain('pm');
      expect(result.agents).toContain('architect');
    });

    it('should select method track when LOC = 500, complexity = 6', async () => {
      const criteria: TrackCriteria = {
        repoContext: mockRepoContext,
        estimatedLOC: 500,
        complexity: 6,
      };

      const result = await adapter.selectTrack(criteria);

      expect(result.id).toBe('method');
    });

    it('should select method when LOC = 100, complexity = 4 (just above quick-flow)', async () => {
      const criteria: TrackCriteria = {
        repoContext: mockRepoContext,
        estimatedLOC: 100,
        complexity: 4,
      };

      const result = await adapter.selectTrack(criteria);

      expect(result.id).toBe('method');
    });

    it('should select method when LOC = 150, complexity = 7 (below enterprise)', async () => {
      const criteria: TrackCriteria = {
        repoContext: mockRepoContext,
        estimatedLOC: 150,
        complexity: 7,
      };

      const result = await adapter.selectTrack(criteria);

      expect(result.id).toBe('method');
    });

    it('should select method when LOC = 1000, complexity = 5', async () => {
      const criteria: TrackCriteria = {
        repoContext: mockRepoContext,
        estimatedLOC: 1000,
        complexity: 5,
      };

      const result = await adapter.selectTrack(criteria);

      expect(result.id).toBe('method');
    });
  });

  describe('Default values handling', () => {
    it('should use default estimatedLOC = 0 when not provided', async () => {
      const criteria: TrackCriteria = {
        repoContext: mockRepoContext,
        complexity: 2,
      };

      const result = await adapter.selectTrack(criteria);

      // With LOC=0 (default) and complexity=2, should select quick-flow
      expect(result.id).toBe('quick-flow');
    });

    it('should use default complexity = 5 when not provided', async () => {
      const criteria: TrackCriteria = {
        repoContext: mockRepoContext,
        estimatedLOC: 150,
      };

      const result = await adapter.selectTrack(criteria);

      // With LOC=150 and complexity=5 (default), should select method
      expect(result.id).toBe('method');
    });

    it('should use default requiresCompliance = false when not provided', async () => {
      const criteria: TrackCriteria = {
        repoContext: mockRepoContext,
        estimatedLOC: 50,
        complexity: 2,
      };

      const result = await adapter.selectTrack(criteria);

      // Should not select enterprise (compliance is false)
      expect(result.id).toBe('quick-flow');
    });

    it('should handle all defaults (minimal criteria)', async () => {
      const criteria: TrackCriteria = {
        repoContext: mockRepoContext,
      };

      const result = await adapter.selectTrack(criteria);

      // estimatedLOC=0, complexity=5, requiresCompliance=false
      // LOC < 100 is true, but complexity <= 3 is false
      // So should select method (default)
      expect(result.id).toBe('method');
    });
  });

  describe('Priority of conditions', () => {
    it('should prioritize compliance over complexity', async () => {
      const criteria: TrackCriteria = {
        repoContext: mockRepoContext,
        requiresCompliance: true,
        complexity: 2, // Low complexity, but compliance overrides
      };

      const result = await adapter.selectTrack(criteria);

      expect(result.id).toBe('enterprise');
      expect(result.rationale).toContain('Compliance');
    });

    it('should prioritize enterprise over quick-flow when complexity >= 8', async () => {
      const criteria: TrackCriteria = {
        repoContext: mockRepoContext,
        estimatedLOC: 50, // Small change
        complexity: 8, // But high complexity
      };

      const result = await adapter.selectTrack(criteria);

      expect(result.id).toBe('enterprise');
      expect(result.rationale).toContain('High complexity');
    });

    it('should select quick-flow over method when both LOC and complexity are low', async () => {
      const criteria: TrackCriteria = {
        repoContext: mockRepoContext,
        estimatedLOC: 99,
        complexity: 3,
      };

      const result = await adapter.selectTrack(criteria);

      expect(result.id).toBe('quick-flow');
    });
  });

  describe('Error conditions', () => {
    it('should throw when adapter not initialized', async () => {
      const uninitializedAdapter = new BMADAdapter({ rootPath: '/mock/path' });

      const criteria: TrackCriteria = {
        repoContext: mockRepoContext,
        estimatedLOC: 100,
        complexity: 5,
      };

      await expect(uninitializedAdapter.selectTrack(criteria)).rejects.toThrow(
        'not initialized'
      );
    });

    it('should call ensureInitialized before processing', async () => {
      const criteria: TrackCriteria = {
        repoContext: mockRepoContext,
      };

      // This should not throw because we initialized in beforeEach
      await expect(adapter.selectTrack(criteria)).resolves.toBeDefined();
    });
  });

  describe('Return value structure', () => {
    it('should return object with id, rationale, recommendedWorkflows, and agents', async () => {
      const criteria: TrackCriteria = {
        repoContext: mockRepoContext,
        estimatedLOC: 200,
        complexity: 5,
      };

      const result = await adapter.selectTrack(criteria);

      expect(result).toHaveProperty('id');
      expect(result).toHaveProperty('rationale');
      expect(result).toHaveProperty('recommendedWorkflows');
      expect(result).toHaveProperty('agents');

      expect(typeof result.id).toBe('string');
      expect(typeof result.rationale).toBe('string');
      expect(Array.isArray(result.recommendedWorkflows)).toBe(true);
      expect(Array.isArray(result.agents)).toBe(true);
    });

    it('should have non-empty rationale for all tracks', async () => {
      const testCases: TrackCriteria[] = [
        { repoContext: mockRepoContext, requiresCompliance: true }, // Enterprise
        { repoContext: mockRepoContext, estimatedLOC: 50, complexity: 2 }, // Quick-flow
        { repoContext: mockRepoContext, estimatedLOC: 200, complexity: 5 }, // Method
      ];

      for (const criteria of testCases) {
        const result = await adapter.selectTrack(criteria);
        expect(result.rationale.length).toBeGreaterThan(0);
      }
    });

    it('should have at least one recommended workflow for all tracks', async () => {
      const testCases: TrackCriteria[] = [
        { repoContext: mockRepoContext, requiresCompliance: true }, // Enterprise
        { repoContext: mockRepoContext, estimatedLOC: 50, complexity: 2 }, // Quick-flow
        { repoContext: mockRepoContext, estimatedLOC: 200, complexity: 5 }, // Method
      ];

      for (const criteria of testCases) {
        const result = await adapter.selectTrack(criteria);
        expect(result.recommendedWorkflows.length).toBeGreaterThan(0);
      }
    });

    it('should have at least one agent for all tracks', async () => {
      const testCases: TrackCriteria[] = [
        { repoContext: mockRepoContext, requiresCompliance: true }, // Enterprise
        { repoContext: mockRepoContext, estimatedLOC: 50, complexity: 2 }, // Quick-flow
        { repoContext: mockRepoContext, estimatedLOC: 200, complexity: 5 }, // Method
      ];

      for (const criteria of testCases) {
        const result = await adapter.selectTrack(criteria);
        expect(result.agents.length).toBeGreaterThan(0);
      }
    });
  });
});
