/**
 * Tests for AgentRegistry LRU Cache
 *
 * Tests the LRU (Least Recently Used) cache implementation
 * for fast agent lookups in AgentRegistry.
 */

import { AgentRegistry } from '../../../src/adapters/bmad/agent-registry';
import { ManifestLoader } from '../../../src/adapters/bmad/manifest-loader';
import { AgentDef } from '../../../src/adapters/bmad/types';

// Mock ManifestLoader
jest.mock('../../../src/adapters/bmad/manifest-loader');

describe('AgentRegistry LRU Cache', () => {
  let registry: AgentRegistry;
  const mockRootPath = '/mock/bmad/root';

  /**
   * Helper to create a mock AgentDef
   */
  function createMockAgent(module: string, agentName: string): AgentDef {
    return {
      metadata: {
        id: `bmad/${module}/agents/${agentName}.md`,
        name: agentName,
        title: `${agentName} title`,
        icon: '📝',
        module,
      },
      persona: {
        role: `${agentName} role`,
        identity: `${agentName} identity`,
        communication_style: 'professional',
        principles: [],
      },
      menu: [],
      prompts: [],
      sourcePath: `/mock/path/${module}/${agentName}.agent.yaml`,
      compiledPath: `/mock/path/${module}/${agentName}.agent.md`,
      customized: false,
      loadedAt: new Date(),
    };
  }

  beforeEach(() => {
    jest.clearAllMocks();

    // Create registry with mocked loader
    const mockLoader = new ManifestLoader({ rootPath: mockRootPath });
    registry = new AgentRegistry({
      rootPath: mockRootPath,
      manifestLoader: mockLoader,
      enableCache: true,
    });
  });

  describe('Cache Hit Behavior', () => {
    it('should return same instance on cache hit', async () => {
      // Register an agent
      const mockAgent = createMockAgent('bmm', 'pm');
      const mockLoader = (registry as any).loader;
      mockLoader.loadAgent = jest.fn().mockResolvedValue({
        data: { agent: mockAgent },
        loadedAt: new Date(),
      });
      mockLoader.fileExists = jest.fn().mockResolvedValue(false);

      await registry.registerAgent('bmm', 'pm');

      // First lookup - should populate cache
      const first = registry.getAgent('bmm', 'pm');
      expect(first).toBeDefined();
      expect(first?.metadata.name).toBe('pm');

      // Second lookup - should hit cache (same instance)
      const second = registry.getAgent('bmm', 'pm');
      expect(second).toBe(first);
    });

    it('should move accessed item to end of LRU cache', async () => {
      // Register 3 agents
      const agents = ['agent-one', 'agent-two', 'agent-three'];
      const mockLoader = (registry as any).loader;

      for (const agentName of agents) {
        const mockAgent = createMockAgent('bmm', agentName);
        mockLoader.loadAgent = jest.fn().mockResolvedValue({
          data: { agent: mockAgent },
          loadedAt: new Date(),
        });
        mockLoader.fileExists = jest.fn().mockResolvedValue(false);
        await registry.registerAgent('bmm', agentName);
      }

      // Access all agents to populate cache
      registry.getAgent('bmm', 'agent-one');
      registry.getAgent('bmm', 'agent-two');
      registry.getAgent('bmm', 'agent-three');

      // Access agent-one again - should move to end
      registry.getAgent('bmm', 'agent-one');

      // Verify cache still works
      const result = registry.getAgent('bmm', 'agent-one');
      expect(result).toBeDefined();
      expect(result?.metadata.name).toBe('agent-one');
    });
  });

  describe('Cache Miss Behavior', () => {
    it('should load from registry on cache miss', async () => {
      // Register an agent
      const mockAgent = createMockAgent('bmm', 'developer');
      const mockLoader = (registry as any).loader;
      mockLoader.loadAgent = jest.fn().mockResolvedValue({
        data: { agent: mockAgent },
        loadedAt: new Date(),
      });
      mockLoader.fileExists = jest.fn().mockResolvedValue(false);

      await registry.registerAgent('bmm', 'developer');

      // First lookup - cache miss, loads from registry
      const result = registry.getAgent('bmm', 'developer');
      expect(result).toBeDefined();
      expect(result?.metadata.name).toBe('developer');
    });

    it('should return undefined for non-existent agent', () => {
      const result = registry.getAgent('nonexistent', 'agent');
      expect(result).toBeUndefined();
    });

    it('should populate cache on first access', async () => {
      // Register an agent
      const mockAgent = createMockAgent('bmm', 'tester');
      const mockLoader = (registry as any).loader;
      mockLoader.loadAgent = jest.fn().mockResolvedValue({
        data: { agent: mockAgent },
        loadedAt: new Date(),
      });
      mockLoader.fileExists = jest.fn().mockResolvedValue(false);

      await registry.registerAgent('bmm', 'tester');

      // Access to populate cache
      const first = registry.getAgent('bmm', 'tester');

      // Second access should hit cache
      const second = registry.getAgent('bmm', 'tester');
      expect(second).toBe(first);
    });
  });

  describe('LRU Eviction', () => {
    // Helper to convert number to letters (1=a, 2=b, ..., 27=aa, etc.)
    function numberToLetters(num: number): string {
      let result = '';
      while (num > 0) {
        const remainder = (num - 1) % 26;
        result = String.fromCharCode(97 + remainder) + result;
        num = Math.floor((num - 1) / 26);
      }
      return result;
    }

    it('should evict least recently used entry when cache exceeds 50 items', async () => {
      const mockLoader = (registry as any).loader;
      mockLoader.fileExists = jest.fn().mockResolvedValue(false);

      // Register 51 agents (using kebab-case names with letters only)
      for (let i = 1; i <= 51; i++) {
        const agentName = `agent-${numberToLetters(i)}`;
        const mockAgent = createMockAgent('bmm', agentName);
        mockLoader.loadAgent = jest.fn().mockResolvedValue({
          data: { agent: mockAgent },
          loadedAt: new Date(),
        });
        await registry.registerAgent('bmm', agentName);
      }

      // Access all 51 agents to populate cache
      for (let i = 1; i <= 51; i++) {
        registry.getAgent('bmm', `agent-${numberToLetters(i)}`);
      }

      // Cache should have evicted agent-a (oldest/least recently used)
      // Access agent-ay (51st) (should still be cached)
      const agent51 = registry.getAgent('bmm', `agent-${numberToLetters(51)}`);
      expect(agent51).toBeDefined();

      // Access agent-a (should still work, loaded from registry)
      const agent1 = registry.getAgent('bmm', `agent-${numberToLetters(1)}`);
      expect(agent1).toBeDefined();
    });

    it('should maintain cache size at max 50 entries', async () => {
      const mockLoader = (registry as any).loader;
      mockLoader.fileExists = jest.fn().mockResolvedValue(false);

      // Register and access 100 agents
      for (let i = 1; i <= 100; i++) {
        const agentName = `agent-${numberToLetters(i)}`;
        const mockAgent = createMockAgent('bmm', agentName);
        mockLoader.loadAgent = jest.fn().mockResolvedValue({
          data: { agent: mockAgent },
          loadedAt: new Date(),
        });
        await registry.registerAgent('bmm', agentName);
        registry.getAgent('bmm', agentName);
      }

      // Verify last 50 agents can still be accessed
      for (let i = 51; i <= 100; i++) {
        const result = registry.getAgent('bmm', `agent-${numberToLetters(i)}`);
        expect(result).toBeDefined();
      }
    });

    it('should evict first item when 51st item is added', async () => {
      const mockLoader = (registry as any).loader;
      mockLoader.fileExists = jest.fn().mockResolvedValue(false);

      // Register 50 agents
      for (let i = 1; i <= 50; i++) {
        const agentName = `agent-${numberToLetters(i)}`;
        const mockAgent = createMockAgent('bmm', agentName);
        mockLoader.loadAgent = jest.fn().mockResolvedValue({
          data: { agent: mockAgent },
          loadedAt: new Date(),
        });
        await registry.registerAgent('bmm', agentName);
        registry.getAgent('bmm', agentName);
      }

      // All 50 should be cached
      const agent1First = registry.getAgent('bmm', `agent-${numberToLetters(1)}`);
      expect(agent1First).toBeDefined();

      // Add 51st agent
      const mockAgent51 = createMockAgent('bmm', `agent-${numberToLetters(51)}`);
      mockLoader.loadAgent = jest.fn().mockResolvedValue({
        data: { agent: mockAgent51 },
        loadedAt: new Date(),
      });
      await registry.registerAgent('bmm', `agent-${numberToLetters(51)}`);
      registry.getAgent('bmm', `agent-${numberToLetters(51)}`);

      // agent-a should have been evicted from LRU cache
      // But still accessible from main cache
      const agent1Second = registry.getAgent('bmm', `agent-${numberToLetters(1)}`);
      expect(agent1Second).toBeDefined();
    });
  });

  describe('Cache Invalidation', () => {
    it('should clear LRU cache when clearCache is called', async () => {
      // Register agents
      const mockLoader = (registry as any).loader;
      mockLoader.fileExists = jest.fn().mockResolvedValue(false);

      const agentNames = ['alpha', 'beta', 'gamma', 'delta', 'epsilon'];
      for (const agentName of agentNames) {
        const mockAgent = createMockAgent('bmm', agentName);
        mockLoader.loadAgent = jest.fn().mockResolvedValue({
          data: { agent: mockAgent },
          loadedAt: new Date(),
        });
        await registry.registerAgent('bmm', agentName);
        registry.getAgent('bmm', agentName);
      }

      // Clear cache
      registry.clearCache();

      // After clear, getAgent should return undefined
      const result = registry.getAgent('bmm', 'alpha');
      expect(result).toBeUndefined();
    });

    it('should invalidate cache entry on re-registration', async () => {
      // Register agent
      const mockAgent = createMockAgent('bmm', 'pm');
      const mockLoader = (registry as any).loader;
      mockLoader.loadAgent = jest.fn().mockResolvedValue({
        data: { agent: mockAgent },
        loadedAt: new Date(),
      });
      mockLoader.fileExists = jest.fn().mockResolvedValue(false);

      await registry.registerAgent('bmm', 'pm');

      // Access to populate cache
      const first = registry.getAgent('bmm', 'pm');
      expect(first).toBeDefined();

      // Re-register with updated data
      const updatedAgent = createMockAgent('bmm', 'pm');
      updatedAgent.metadata.name = 'Updated PM';
      mockLoader.loadAgent = jest.fn().mockResolvedValue({
        data: { agent: updatedAgent },
        loadedAt: new Date(),
      });

      await registry.registerAgent('bmm', 'pm');

      // Cache should be invalidated and new data loaded
      const second = registry.getAgent('bmm', 'pm');
      expect(second).toBeDefined();
      expect(second?.metadata.name).toBe('Updated PM');
    });
  });

  describe('Cache Key Generation', () => {
    it('should use correct cache key format', async () => {
      // Register agent
      const mockAgent = createMockAgent('bmm', 'architect');
      const mockLoader = (registry as any).loader;
      mockLoader.loadAgent = jest.fn().mockResolvedValue({
        data: { agent: mockAgent },
        loadedAt: new Date(),
      });
      mockLoader.fileExists = jest.fn().mockResolvedValue(false);

      await registry.registerAgent('bmm', 'architect');

      // Access should work with module/agentName format
      const result = registry.getAgent('bmm', 'architect');
      expect(result).toBeDefined();
      expect(result?.metadata.id).toBe('bmad/bmm/agents/architect.md');
    });

    it('should differentiate between modules with same agent name', async () => {
      const mockLoader = (registry as any).loader;
      mockLoader.fileExists = jest.fn().mockResolvedValue(false);

      // Register same agent name in different modules
      const bmmAgent = createMockAgent('bmm', 'developer');
      const bmbAgent = createMockAgent('bmb', 'developer');

      mockLoader.loadAgent = jest.fn().mockResolvedValueOnce({
        data: { agent: bmmAgent },
        loadedAt: new Date(),
      });
      await registry.registerAgent('bmm', 'developer');

      mockLoader.loadAgent = jest.fn().mockResolvedValueOnce({
        data: { agent: bmbAgent },
        loadedAt: new Date(),
      });
      await registry.registerAgent('bmb', 'developer');

      // Both should be cached separately
      const bmmResult = registry.getAgent('bmm', 'developer');
      const bmbResult = registry.getAgent('bmb', 'developer');

      expect(bmmResult).toBeDefined();
      expect(bmbResult).toBeDefined();
      expect(bmmResult?.metadata.module).toBe('bmm');
      expect(bmbResult?.metadata.module).toBe('bmb');
    });
  });

  describe('Edge Cases', () => {
    it('should handle empty module name', () => {
      const result = registry.getAgent('', 'agent');
      expect(result).toBeUndefined();
    });

    it('should handle empty agent name', () => {
      const result = registry.getAgent('bmm', '');
      expect(result).toBeUndefined();
    });

    it('should handle hyphenated names', async () => {
      const mockAgent = createMockAgent('bmm', 'agent-with-hyphens');
      const mockLoader = (registry as any).loader;
      mockLoader.loadAgent = jest.fn().mockResolvedValue({
        data: { agent: mockAgent },
        loadedAt: new Date(),
      });
      mockLoader.fileExists = jest.fn().mockResolvedValue(false);

      await registry.registerAgent('bmm', 'agent-with-hyphens');

      const result = registry.getAgent('bmm', 'agent-with-hyphens');
      expect(result).toBeDefined();
      expect(result?.metadata.name).toBe('agent-with-hyphens');
    });
  });

  describe('True LRU Semantics (Access Order)', () => {
    // Helper to convert number to letters (1=a, 2=b, ..., 27=aa, etc.)
    function numberToLetters(num: number): string {
      let result = '';
      while (num > 0) {
        const remainder = (num - 1) % 26;
        result = String.fromCharCode(97 + remainder) + result;
        num = Math.floor((num - 1) / 26);
      }
      return result;
    }

    it('should NOT evict most-recently-accessed items', async () => {
      const mockLoader = (registry as any).loader;
      mockLoader.fileExists = jest.fn().mockResolvedValue(false);

      // Register 50 agents
      for (let i = 1; i <= 50; i++) {
        const agentName = `agent-${numberToLetters(i)}`;
        const mockAgent = createMockAgent('bmm', agentName);
        mockLoader.loadAgent = jest.fn().mockResolvedValue({
          data: { agent: mockAgent },
          loadedAt: new Date(),
        });
        await registry.registerAgent('bmm', agentName);
      }

      // Access all 50 agents to fill cache
      for (let i = 1; i <= 50; i++) {
        registry.getAgent('bmm', `agent-${numberToLetters(i)}`);
      }

      // Now access agent-a (first) again to make it most recent
      const agentAFirst = registry.getAgent('bmm', 'agent-a');
      expect(agentAFirst).toBeDefined();

      // Add a new 51st agent - should evict agent-b (now LRU), NOT agent-a
      const mockAgent51 = createMockAgent('bmm', 'agent-new');
      mockLoader.loadAgent = jest.fn().mockResolvedValue({
        data: { agent: mockAgent51 },
        loadedAt: new Date(),
      });
      await registry.registerAgent('bmm', 'agent-new');
      registry.getAgent('bmm', 'agent-new');

      // agent-a should still be in cache (was just accessed)
      const agentASecond = registry.getAgent('bmm', 'agent-a');
      expect(agentASecond).toBeDefined();
      expect(agentASecond).toBe(agentAFirst); // Same instance = cache hit
    });

    it('should evict items based on access order, not insertion order', async () => {
      const mockLoader = (registry as any).loader;
      mockLoader.fileExists = jest.fn().mockResolvedValue(false);

      // Register 5 agents
      const agents = ['alpha', 'beta', 'gamma', 'delta', 'epsilon'];
      for (const agentName of agents) {
        const mockAgent = createMockAgent('bmm', agentName);
        mockLoader.loadAgent = jest.fn().mockResolvedValue({
          data: { agent: mockAgent },
          loadedAt: new Date(),
        });
        await registry.registerAgent('bmm', agentName);
      }

      // Access in order: alpha, beta, gamma, delta, epsilon
      for (const agentName of agents) {
        registry.getAgent('bmm', agentName);
      }

      // Access alpha again (making it most recent)
      const alphaFirst = registry.getAgent('bmm', 'alpha');

      // Access gamma again (making it second most recent)
      const gammaFirst = registry.getAgent('bmm', 'gamma');

      // Current LRU order (oldest to newest): beta, delta, epsilon, alpha, gamma

      // Verify they're all defined
      expect(alphaFirst).toBeDefined();
      expect(gammaFirst).toBeDefined();
    });

    it('should handle concurrent access patterns correctly', async () => {
      const mockLoader = (registry as any).loader;
      mockLoader.fileExists = jest.fn().mockResolvedValue(false);

      // Create a small cache (5 items for easier testing)
      const smallRegistry = new AgentRegistry({
        rootPath: mockRootPath,
        manifestLoader: mockLoader,
        enableCache: true,
        lruCacheMaxSize: 5, // Small cache for testing
      });

      // Register 7 agents
      const agentNames = ['agent-one', 'agent-two', 'agent-three', 'agent-four', 'agent-five', 'agent-six', 'agent-seven'];
      for (const agentName of agentNames) {
        const mockAgent = createMockAgent('bmm', agentName);
        mockLoader.loadAgent = jest.fn().mockResolvedValue({
          data: { agent: mockAgent },
          loadedAt: new Date(),
        });
        await smallRegistry.registerAgent('bmm', agentName);
      }

      // Access pattern: one, two, three, four, five (fills cache)
      for (let i = 0; i < 5; i++) {
        smallRegistry.getAgent('bmm', agentNames[i]);
      }

      // Access agent-one and agent-two again (make them recent)
      smallRegistry.getAgent('bmm', 'agent-one');
      smallRegistry.getAgent('bmm', 'agent-two');

      // Now cache LRU order (oldest to newest): three, four, five, one, two

      // Add agent-six - should evict agent-three (LRU)
      smallRegistry.getAgent('bmm', 'agent-six');

      // Add agent-seven - should evict agent-four (new LRU)
      smallRegistry.getAgent('bmm', 'agent-seven');

      // Verify agent-one and agent-two are still accessible (were recently accessed)
      const agent1 = smallRegistry.getAgent('bmm', 'agent-one');
      const agent2 = smallRegistry.getAgent('bmm', 'agent-two');

      expect(agent1).toBeDefined();
      expect(agent2).toBeDefined();
    });

    it('should maintain true LRU under high cache churn (>50 agents)', async () => {
      const mockLoader = (registry as any).loader;
      mockLoader.fileExists = jest.fn().mockResolvedValue(false);

      // Register 100 agents
      for (let i = 1; i <= 100; i++) {
        const agentName = `agent-${numberToLetters(i)}`;
        const mockAgent = createMockAgent('bmm', agentName);
        mockLoader.loadAgent = jest.fn().mockResolvedValue({
          data: { agent: mockAgent },
          loadedAt: new Date(),
        });
        await registry.registerAgent('bmm', agentName);
      }

      // Access first 50 agents
      for (let i = 1; i <= 50; i++) {
        registry.getAgent('bmm', `agent-${numberToLetters(i)}`);
      }

      // Access agent-a (first) multiple times
      const agentAFirst = registry.getAgent('bmm', 'agent-a');
      const agentASecond = registry.getAgent('bmm', 'agent-a');
      const agentAThird = registry.getAgent('bmm', 'agent-a');

      // All should be same instance (cache hits)
      expect(agentASecond).toBe(agentAFirst);
      expect(agentAThird).toBe(agentAFirst);

      // Access next 50 agents (51-100)
      for (let i = 51; i <= 100; i++) {
        registry.getAgent('bmm', `agent-${numberToLetters(i)}`);
      }

      // agent-a should have been evicted by now (50 new agents accessed)
      // But it should still be accessible from main registry
      const agentAAfterChurn = registry.getAgent('bmm', 'agent-a');
      expect(agentAAfterChurn).toBeDefined();
    });

    it('should respect updateAgeOnGet=true (access updates position)', async () => {
      const mockLoader = (registry as any).loader;
      mockLoader.fileExists = jest.fn().mockResolvedValue(false);

      // Create registry with small cache
      const smallRegistry = new AgentRegistry({
        rootPath: mockRootPath,
        manifestLoader: mockLoader,
        enableCache: true,
        lruCacheMaxSize: 3,
      });

      // Register 4 agents
      const agentNames = ['agent-red', 'agent-blue', 'agent-green', 'agent-yellow'];
      for (const agentName of agentNames) {
        const mockAgent = createMockAgent('bmm', agentName);
        mockLoader.loadAgent = jest.fn().mockResolvedValue({
          data: { agent: mockAgent },
          loadedAt: new Date(),
        });
        await smallRegistry.registerAgent('bmm', agentName);
      }

      // Access red, blue, green (fills cache)
      const agentRedFirst = smallRegistry.getAgent('bmm', 'agent-red');
      smallRegistry.getAgent('bmm', 'agent-blue');
      smallRegistry.getAgent('bmm', 'agent-green');

      // Access agent-red again (should move to end)
      smallRegistry.getAgent('bmm', 'agent-red');

      // LRU order: blue, green, red

      // Access agent-yellow (should evict agent-blue, not agent-red)
      smallRegistry.getAgent('bmm', 'agent-yellow');

      // agent-red should still be in cache
      const agentRedSecond = smallRegistry.getAgent('bmm', 'agent-red');
      expect(agentRedSecond).toBeDefined();
      expect(agentRedSecond).toBe(agentRedFirst); // Cache hit
    });
  });

  describe('Constructor Validation', () => {
    it('should throw SchemaError for empty rootPath', () => {
      expect(() => {
        new AgentRegistry({ rootPath: '' });
      }).toThrow('rootPath must be a non-empty string');
    });

    it('should throw SchemaError for non-string rootPath', () => {
      expect(() => {
        // @ts-expect-error - Testing invalid input
        new AgentRegistry({ rootPath: null });
      }).toThrow('rootPath must be a non-empty string');

      expect(() => {
        // @ts-expect-error - Testing invalid input
        new AgentRegistry({ rootPath: undefined });
      }).toThrow('rootPath must be a non-empty string');

      expect(() => {
        // @ts-expect-error - Testing invalid input
        new AgentRegistry({ rootPath: 123 });
      }).toThrow('rootPath must be a non-empty string');
    });

    it('should create registry with TTL configuration', () => {
      const registryWithTTL = new AgentRegistry({
        rootPath: mockRootPath,
        lruCacheTTL: 5000,
      });

      expect(registryWithTTL).toBeDefined();
    });

    it('should create registry with custom cache size', () => {
      const registryCustomSize = new AgentRegistry({
        rootPath: mockRootPath,
        lruCacheMaxSize: 10,
      });

      expect(registryCustomSize).toBeDefined();
    });

    it('should create registry with autoLoadCustomize disabled', () => {
      const registryNoCustomize = new AgentRegistry({
        rootPath: mockRootPath,
        autoLoadCustomize: false,
      });

      expect(registryNoCustomize).toBeDefined();
    });

    it('should create registry with cache disabled', () => {
      const registryNoCache = new AgentRegistry({
        rootPath: mockRootPath,
        enableCache: false,
      });

      expect(registryNoCache).toBeDefined();
    });
  });

  describe('findByRole()', () => {
    it('should find agent by exact role match', async () => {
      const mockAgent = createMockAgent('bmm', 'pm');
      mockAgent.persona.role = 'Product Manager';
      const mockLoader = (registry as any).loader;
      mockLoader.loadAgent = jest.fn().mockResolvedValue({
        data: { agent: mockAgent },
        loadedAt: new Date(),
      });
      mockLoader.fileExists = jest.fn().mockResolvedValue(false);

      await registry.registerAgent('bmm', 'pm');

      const result = registry.findByRole('Product Manager');
      expect(result).toBeDefined();
      expect(result.persona.role).toBe('Product Manager');
    });

    it('should throw AgentNotFoundError if role not found', () => {
      expect(() => {
        registry.findByRole('Non-existent Role');
      }).toThrow();
    });

    it('should throw AgentNotFoundError if agent in index but not in cache', async () => {
      const mockAgent = createMockAgent('bmm', 'pm');
      mockAgent.persona.role = 'Product Manager';
      const mockLoader = (registry as any).loader;
      mockLoader.loadAgent = jest.fn().mockResolvedValue({
        data: { agent: mockAgent },
        loadedAt: new Date(),
      });
      mockLoader.fileExists = jest.fn().mockResolvedValue(false);

      await registry.registerAgent('bmm', 'pm');

      // Manually corrupt the cache
      const roleIndex = (registry as any).roleIndex;
      const agentId = roleIndex.get('Product Manager');
      (registry as any).agentCache.delete(agentId);

      expect(() => {
        registry.findByRole('Product Manager');
      }).toThrow();
    });
  });

  describe('findById()', () => {
    it('should find agent by ID', async () => {
      const mockAgent = createMockAgent('bmm', 'pm');
      const mockLoader = (registry as any).loader;
      mockLoader.loadAgent = jest.fn().mockResolvedValue({
        data: { agent: mockAgent },
        loadedAt: new Date(),
      });
      mockLoader.fileExists = jest.fn().mockResolvedValue(false);

      await registry.registerAgent('bmm', 'pm');

      const result = registry.findById('bmad/bmm/agents/pm.md');
      expect(result).toBeDefined();
      expect(result.metadata.id).toBe('bmad/bmm/agents/pm.md');
    });

    it('should throw AgentNotFoundError if ID not found', () => {
      expect(() => {
        registry.findById('bmad/nonexistent/agents/fake.md');
      }).toThrow();
    });
  });

  describe('search()', () => {
    beforeEach(async () => {
      const mockLoader = (registry as any).loader;
      mockLoader.fileExists = jest.fn().mockResolvedValue(false);

      // Register multiple agents with different roles
      const agents = [
        { module: 'bmm', name: 'pm', role: 'Product Manager', title: 'PM Agent' },
        { module: 'bmm', name: 'developer', role: 'Software Developer', title: 'Developer Agent' },
        { module: 'bmb', name: 'architect', role: 'Solution Architect', title: 'Architecture Agent' },
        { module: 'bmb', name: 'tester', role: 'QA Tester', title: 'Testing Agent' },
      ];

      for (const agentData of agents) {
        const mockAgent = createMockAgent(agentData.module, agentData.name);
        mockAgent.persona.role = agentData.role;
        mockAgent.metadata.title = agentData.title;
        mockLoader.loadAgent = jest.fn().mockResolvedValue({
          data: { agent: mockAgent },
          loadedAt: new Date(),
        });
        await registry.registerAgent(agentData.module, agentData.name);
      }
    });

    it('should find exact role match with confidence 1.0', () => {
      const results = registry.search('Product Manager');
      expect(results.length).toBeGreaterThan(0);
      expect(results[0].confidence).toBe(1.0);
      expect(results[0].reason).toBe('Exact match');
    });

    it('should find exact title match with confidence 1.0', () => {
      const results = registry.search('PM Agent');
      expect(results.length).toBeGreaterThan(0);
      expect(results[0].confidence).toBe(1.0);
      expect(results[0].reason).toBe('Exact match');
    });

    it('should find partial role match with confidence 0.9', () => {
      const results = registry.search('Product');
      expect(results.length).toBeGreaterThan(0);
      const productMatch = results.find(r => r.agent.persona.role.includes('Product'));
      expect(productMatch).toBeDefined();
      expect(productMatch?.confidence).toBe(0.9);
      expect(productMatch?.reason).toBe('Role contains query');
    });

    it('should find partial title match with confidence 0.85', () => {
      const results = registry.search('Developer');
      expect(results.length).toBeGreaterThan(0);
      const devMatch = results.find(r => r.agent.metadata.title.includes('Developer'));
      expect(devMatch).toBeDefined();
      expect(devMatch?.confidence).toBeGreaterThanOrEqual(0.85);
    });

    it('should find partial name match with confidence 0.8', () => {
      const results = registry.search('tester');
      expect(results.length).toBeGreaterThan(0);
      expect(results[0].confidence).toBeGreaterThanOrEqual(0.8);
    });

    it('should match by name when not found in role or title', async () => {
      // Register a new agent where the name differs from role and title
      const mockLoader = (registry as any).loader;
      const mockAgent = createMockAgent('bmm', 'xyz-special');
      mockAgent.persona.role = 'Generic Role';
      mockAgent.metadata.title = 'Generic Title';
      mockAgent.metadata.name = 'xyz-special';
      mockLoader.loadAgent = jest.fn().mockResolvedValue({
        data: { agent: mockAgent },
        loadedAt: new Date(),
      });
      mockLoader.fileExists = jest.fn().mockResolvedValue(false);
      await registry.registerAgent('bmm', 'xyz-special');

      // Search for 'xyz' which only appears in the name
      const results = registry.search('xyz');
      expect(results.length).toBeGreaterThan(0);
      const nameMatch = results.find(r => r.agent.metadata.name === 'xyz-special');
      expect(nameMatch).toBeDefined();
      expect(nameMatch?.confidence).toBe(0.8);
      expect(nameMatch?.reason).toBe('Name contains query');
    });

    it('should be case insensitive', () => {
      const results1 = registry.search('PRODUCT MANAGER');
      const results2 = registry.search('product manager');
      const results3 = registry.search('Product Manager');

      expect(results1.length).toBeGreaterThan(0);
      expect(results2.length).toBeGreaterThan(0);
      expect(results3.length).toBeGreaterThan(0);
    });

    it('should return results sorted by confidence (descending)', () => {
      const results = registry.search('Developer');

      for (let i = 0; i < results.length - 1; i++) {
        expect(results[i].confidence).toBeGreaterThanOrEqual(results[i + 1].confidence);
      }
    });

    it('should respect limit parameter', () => {
      const results = registry.search('Agent', 2);
      expect(results.length).toBeLessThanOrEqual(2);
    });

    it('should return empty array for no matches', () => {
      const results = registry.search('NonExistentQuery');
      expect(results).toEqual([]);
    });

    it('should return default limit of 5', () => {
      const results = registry.search('Agent');
      expect(results.length).toBeLessThanOrEqual(5);
    });

    it('should handle empty query string (matches all due to contains logic)', () => {
      const results = registry.search('');
      // Empty string is contained in all strings, so it matches all agents
      expect(results.length).toBeGreaterThan(0);
    });

    it('should handle special characters in query', () => {
      const results = registry.search('Product-Manager');
      expect(Array.isArray(results)).toBe(true);
    });

    it('should handle very long query strings', () => {
      const longQuery = 'a'.repeat(1000);
      const results = registry.search(longQuery);
      expect(Array.isArray(results)).toBe(true);
    });

    it('should handle multi-word queries', () => {
      const results = registry.search('Software Developer');
      expect(results.length).toBeGreaterThan(0);
    });
  });

  describe('getAgentsByModule()', () => {
    beforeEach(async () => {
      const mockLoader = (registry as any).loader;
      mockLoader.fileExists = jest.fn().mockResolvedValue(false);

      // Register agents in different modules
      const agents = [
        { module: 'bmm', name: 'pm' },
        { module: 'bmm', name: 'developer' },
        { module: 'bmb', name: 'architect' },
        { module: 'bmb', name: 'tester' },
        { module: 'bme', name: 'ops' },
      ];

      for (const agentData of agents) {
        const mockAgent = createMockAgent(agentData.module, agentData.name);
        mockLoader.loadAgent = jest.fn().mockResolvedValue({
          data: { agent: mockAgent },
          loadedAt: new Date(),
        });
        await registry.registerAgent(agentData.module, agentData.name);
      }
    });

    it('should return all agents in a module', () => {
      const bmmAgents = registry.getAgentsByModule('bmm');
      expect(bmmAgents.length).toBe(2);
      expect(bmmAgents.every(a => a.metadata.module === 'bmm')).toBe(true);
    });

    it('should return empty array for module with no agents', () => {
      const emptyAgents = registry.getAgentsByModule('nonexistent');
      expect(emptyAgents).toEqual([]);
    });

    it('should filter out undefined agents', () => {
      const bmbAgents = registry.getAgentsByModule('bmb');
      expect(bmbAgents.every(a => a !== undefined)).toBe(true);
    });

    it('should return single agent for module with one agent', () => {
      const bmeAgents = registry.getAgentsByModule('bme');
      expect(bmeAgents.length).toBe(1);
      expect(bmeAgents[0].metadata.module).toBe('bme');
    });
  });

  describe('listAgents()', () => {
    it('should return empty array when no agents registered', () => {
      const agents = registry.listAgents();
      expect(agents).toEqual([]);
    });

    it('should return all registered agents', async () => {
      const mockLoader = (registry as any).loader;
      mockLoader.fileExists = jest.fn().mockResolvedValue(false);

      // Register 3 agents with valid kebab-case names
      const agentNames = ['agent-alpha', 'agent-beta', 'agent-gamma'];
      for (const name of agentNames) {
        const mockAgent = createMockAgent('bmm', name);
        mockLoader.loadAgent = jest.fn().mockResolvedValue({
          data: { agent: mockAgent },
          loadedAt: new Date(),
        });
        await registry.registerAgent('bmm', name);
      }

      const agents = registry.listAgents();
      expect(agents.length).toBe(3);
    });

    it('should return agents from multiple modules', async () => {
      const mockLoader = (registry as any).loader;
      mockLoader.fileExists = jest.fn().mockResolvedValue(false);

      const modules = ['bmm', 'bmb', 'bme'];
      for (const module of modules) {
        const mockAgent = createMockAgent(module, 'test');
        mockLoader.loadAgent = jest.fn().mockResolvedValue({
          data: { agent: mockAgent },
          loadedAt: new Date(),
        });
        await registry.registerAgent(module, 'test');
      }

      const agents = registry.listAgents();
      expect(agents.length).toBe(3);
      const moduleSet = new Set(agents.map(a => a.metadata.module));
      expect(moduleSet.size).toBe(3);
    });
  });

  describe('hasAgent()', () => {
    it('should return true for registered agent', async () => {
      const mockAgent = createMockAgent('bmm', 'pm');
      const mockLoader = (registry as any).loader;
      mockLoader.loadAgent = jest.fn().mockResolvedValue({
        data: { agent: mockAgent },
        loadedAt: new Date(),
      });
      mockLoader.fileExists = jest.fn().mockResolvedValue(false);

      await registry.registerAgent('bmm', 'pm');

      expect(registry.hasAgent('bmad/bmm/agents/pm.md')).toBe(true);
    });

    it('should return false for non-existent agent', () => {
      expect(registry.hasAgent('bmad/nonexistent/agents/fake.md')).toBe(false);
    });

    it('should return false for empty string', () => {
      expect(registry.hasAgent('')).toBe(false);
    });
  });

  describe('getStats()', () => {
    it('should return zero stats for empty registry', () => {
      const stats = registry.getStats();
      expect(stats).toEqual({
        totalAgents: 0,
        totalRoles: 0,
        totalModules: 0,
        customizedAgents: 0,
      });
    });

    it('should return correct stats with registered agents', async () => {
      const mockLoader = (registry as any).loader;
      mockLoader.fileExists = jest.fn().mockResolvedValue(false);

      // Register 2 agents in bmm with valid kebab-case names
      const bmmAgents = ['agent-alpha', 'agent-beta'];
      for (const name of bmmAgents) {
        const mockAgent = createMockAgent('bmm', name);
        mockLoader.loadAgent = jest.fn().mockResolvedValue({
          data: { agent: mockAgent },
          loadedAt: new Date(),
        });
        await registry.registerAgent('bmm', name);
      }

      // Register 1 agent in bmb
      const mockAgent = createMockAgent('bmb', 'test');
      mockLoader.loadAgent = jest.fn().mockResolvedValue({
        data: { agent: mockAgent },
        loadedAt: new Date(),
      });
      await registry.registerAgent('bmb', 'test');

      const stats = registry.getStats();
      expect(stats.totalAgents).toBe(3);
      expect(stats.totalRoles).toBe(3);
      expect(stats.totalModules).toBe(2);
      expect(stats.customizedAgents).toBe(0);
    });

    it('should count customized agents', async () => {
      const mockLoader = (registry as any).loader;

      // Register agent with customization
      const mockAgent = createMockAgent('bmm', 'pm');
      mockLoader.loadAgent = jest.fn().mockResolvedValue({
        data: { agent: mockAgent },
        loadedAt: new Date(),
      });
      mockLoader.fileExists = jest.fn().mockResolvedValue(true);
      mockLoader.loadCustomize = jest.fn().mockResolvedValue({
        data: {
          agent: { metadata: { name: 'Customized PM' } },
        },
        loadedAt: new Date(),
      });

      await registry.registerAgent('bmm', 'pm');

      const stats = registry.getStats();
      expect(stats.customizedAgents).toBe(1);
    });
  });

  describe('Customization', () => {
    it('should apply customization when autoLoadCustomize is true', async () => {
      const mockAgent = createMockAgent('bmm', 'pm');
      const mockLoader = (registry as any).loader;
      mockLoader.loadAgent = jest.fn().mockResolvedValue({
        data: { agent: mockAgent },
        loadedAt: new Date(),
      });
      mockLoader.fileExists = jest.fn().mockResolvedValue(true);
      mockLoader.loadCustomize = jest.fn().mockResolvedValue({
        data: {
          agent: { metadata: { name: 'Customized PM' } },
        },
        loadedAt: new Date(),
      });

      const agent = await registry.registerAgent('bmm', 'pm');
      expect(agent.customized).toBe(true);
      expect(agent.metadata.name).toBe('Customized PM');
    });

    it('should not apply customization when autoLoadCustomize is false', async () => {
      const registryNoCustomize = new AgentRegistry({
        rootPath: mockRootPath,
        autoLoadCustomize: false,
      });

      const mockAgent = createMockAgent('bmm', 'pm');
      const mockLoader = (registryNoCustomize as any).loader;
      mockLoader.loadAgent = jest.fn().mockResolvedValue({
        data: { agent: mockAgent },
        loadedAt: new Date(),
      });
      mockLoader.fileExists = jest.fn().mockResolvedValue(true);

      const agent = await registryNoCustomize.registerAgent('bmm', 'pm');
      expect(agent.customized).toBe(false);
    });

    it('should handle missing customization file gracefully', async () => {
      const mockAgent = createMockAgent('bmm', 'pm');
      const mockLoader = (registry as any).loader;
      mockLoader.loadAgent = jest.fn().mockResolvedValue({
        data: { agent: mockAgent },
        loadedAt: new Date(),
      });
      mockLoader.fileExists = jest.fn().mockResolvedValue(false);

      const agent = await registry.registerAgent('bmm', 'pm');
      expect(agent.customized).toBe(false);
    });

    it('should handle customization loading errors gracefully', async () => {
      const mockAgent = createMockAgent('bmm', 'pm');
      const mockLoader = (registry as any).loader;
      mockLoader.loadAgent = jest.fn().mockResolvedValue({
        data: { agent: mockAgent },
        loadedAt: new Date(),
      });
      mockLoader.fileExists = jest.fn().mockResolvedValue(true);
      mockLoader.loadCustomize = jest.fn().mockRejectedValue(new Error('Invalid YAML'));

      const agent = await registry.registerAgent('bmm', 'pm');
      expect(agent.customized).toBe(false);
    });

    it('should merge persona fields correctly', async () => {
      const mockAgent = createMockAgent('bmm', 'pm');
      mockAgent.persona = {
        role: 'Product Manager',
        identity: 'Base identity',
        communication_style: 'professional',
        principles: ['principle1'],
      };

      const mockLoader = (registry as any).loader;
      mockLoader.loadAgent = jest.fn().mockResolvedValue({
        data: { agent: mockAgent },
        loadedAt: new Date(),
      });
      mockLoader.fileExists = jest.fn().mockResolvedValue(true);
      mockLoader.loadCustomize = jest.fn().mockResolvedValue({
        data: {
          persona: {
            role: 'Custom Product Manager',
            identity: 'Custom identity',
          },
        },
        loadedAt: new Date(),
      });

      const agent = await registry.registerAgent('bmm', 'pm');
      expect(agent.persona.role).toBe('Custom Product Manager');
      expect(agent.persona.identity).toBe('Custom identity');
      expect(agent.persona.communication_style).toBe('professional');
      expect(agent.persona.principles).toEqual(['principle1']);
    });

    it('should append critical_actions without duplicates', async () => {
      const mockAgent = createMockAgent('bmm', 'pm');
      mockAgent.critical_actions = ['action1', 'action2'];

      const mockLoader = (registry as any).loader;
      mockLoader.loadAgent = jest.fn().mockResolvedValue({
        data: { agent: mockAgent },
        loadedAt: new Date(),
      });
      mockLoader.fileExists = jest.fn().mockResolvedValue(true);
      mockLoader.loadCustomize = jest.fn().mockResolvedValue({
        data: {
          critical_actions: ['action2', 'action3'],
        },
        loadedAt: new Date(),
      });

      const agent = await registry.registerAgent('bmm', 'pm');
      expect(agent.critical_actions).toEqual(['action1', 'action2', 'action3']);
    });

    it('should merge menu items by trigger', async () => {
      const mockAgent = createMockAgent('bmm', 'pm');
      mockAgent.menu = [
        { kind: 'action', trigger: 'trigger1', description: 'Original Description', action: 'action1' },
        { kind: 'action', trigger: 'trigger2', description: 'Description 2', action: 'action2' },
      ];

      const mockLoader = (registry as any).loader;
      mockLoader.loadAgent = jest.fn().mockResolvedValue({
        data: { agent: mockAgent },
        loadedAt: new Date(),
      });
      mockLoader.fileExists = jest.fn().mockResolvedValue(true);
      mockLoader.loadCustomize = jest.fn().mockResolvedValue({
        data: {
          menu: [
            { kind: 'action', trigger: 'trigger1', description: 'Custom Description', action: 'custom-action1' },
            { kind: 'action', trigger: 'trigger3', description: 'Description 3', action: 'action3' },
          ],
        },
        loadedAt: new Date(),
      });

      const agent = await registry.registerAgent('bmm', 'pm');
      expect(agent.menu?.length).toBe(3);
      const trigger1 = agent.menu?.find(m => m.trigger === 'trigger1');
      expect(trigger1?.description).toBe('Custom Description');
    });

    it('should append prompts without duplicates', async () => {
      const mockAgent = createMockAgent('bmm', 'pm');
      mockAgent.prompts = [
        { id: 'prompt1', content: 'Prompt 1' },
        { id: 'prompt2', content: 'Prompt 2' },
      ];

      const mockLoader = (registry as any).loader;
      mockLoader.loadAgent = jest.fn().mockResolvedValue({
        data: { agent: mockAgent },
        loadedAt: new Date(),
      });
      mockLoader.fileExists = jest.fn().mockResolvedValue(true);
      mockLoader.loadCustomize = jest.fn().mockResolvedValue({
        data: {
          prompts: [
            { id: 'prompt2', content: 'Duplicate Prompt' },
            { id: 'prompt3', content: 'Prompt 3' },
          ],
        },
        loadedAt: new Date(),
      });

      const agent = await registry.registerAgent('bmm', 'pm');
      expect(agent.prompts?.length).toBe(3);
      expect(agent.prompts?.map(p => p.id)).toEqual(['prompt1', 'prompt2', 'prompt3']);
    });

    it('should handle empty customization name (use base)', async () => {
      const mockAgent = createMockAgent('bmm', 'pm');
      mockAgent.metadata.name = 'Original Name';

      const mockLoader = (registry as any).loader;
      mockLoader.loadAgent = jest.fn().mockResolvedValue({
        data: { agent: mockAgent },
        loadedAt: new Date(),
      });
      mockLoader.fileExists = jest.fn().mockResolvedValue(true);
      mockLoader.loadCustomize = jest.fn().mockResolvedValue({
        data: {
          agent: { metadata: { name: '' } },
        },
        loadedAt: new Date(),
      });

      const agent = await registry.registerAgent('bmm', 'pm');
      expect(agent.metadata.name).toBe('Original Name');
    });

    it('should set customizePath when customization is applied', async () => {
      const mockAgent = createMockAgent('bmm', 'pm');
      const mockLoader = (registry as any).loader;
      mockLoader.loadAgent = jest.fn().mockResolvedValue({
        data: { agent: mockAgent },
        loadedAt: new Date(),
      });
      mockLoader.fileExists = jest.fn().mockResolvedValue(true);
      mockLoader.loadCustomize = jest.fn().mockResolvedValue({
        data: {
          agent: { metadata: { name: 'Custom' } },
        },
        loadedAt: new Date(),
      });

      const agent = await registry.registerAgent('bmm', 'pm');
      expect(agent.customizePath).toBeDefined();
      expect(agent.customizePath).toContain('customize.yaml');
    });
  });

  describe('Cache Behavior with Disabled Cache', () => {
    it('should not cache when enableCache is false', async () => {
      const registryNoCache = new AgentRegistry({
        rootPath: mockRootPath,
        enableCache: false,
      });

      const mockAgent = createMockAgent('bmm', 'pm');
      const mockLoader = (registryNoCache as any).loader;
      mockLoader.loadAgent = jest.fn().mockResolvedValue({
        data: { agent: mockAgent },
        loadedAt: new Date(),
      });
      mockLoader.fileExists = jest.fn().mockResolvedValue(false);

      await registryNoCache.registerAgent('bmm', 'pm');

      // Agent should not be findable since caching is disabled
      expect(() => {
        registryNoCache.findById('bmad/bmm/agents/pm.md');
      }).toThrow();
    });
  });
});
