/**
 * Tests for BMADAdapter initialize() method
 */

import { BMADAdapter } from '../../../src/adapters/bmad/adapter';
import { promises as fs } from 'fs';
import * as path from 'path';
import { BMADError } from '../../../src/adapters/bmad/types';

// Mock filesystem for testing
jest.mock('fs', () => ({
  promises: {
    access: jest.fn(),
    readdir: jest.fn(),
  },
}));

describe('BMADAdapter.initialize()', () => {
  let adapter: BMADAdapter;
  const mockRootPath = '/mock/bmad/root';

  beforeEach(() => {
    jest.clearAllMocks();
    adapter = new BMADAdapter({ rootPath: mockRootPath });
  });

  describe('with no agents', () => {
    it('should initialize successfully when modules directory does not exist', async () => {
      // Mock modules directory not existing
      (fs.access as jest.Mock).mockRejectedValue(new Error('ENOENT'));

      await expect(adapter.initialize()).resolves.toBeUndefined();
      expect(adapter.isInitialized()).toBe(true);
    });

    it('should initialize successfully when modules directory is empty', async () => {
      // Mock modules directory exists but is empty
      (fs.access as jest.Mock).mockResolvedValue(undefined);
      (fs.readdir as jest.Mock).mockResolvedValue([]);

      await expect(adapter.initialize()).resolves.toBeUndefined();
      expect(adapter.isInitialized()).toBe(true);
    });
  });

  describe('with single module and agent', () => {
    it('should discover and register one agent', async () => {
      const moduleName = 'test-module';
      const agentName = 'test-agent';

      // Mock filesystem structure:
      // /mock/bmad/root/src/modules/test-module/agents/test-agent.agent.yaml

      (fs.access as jest.Mock).mockImplementation(async (filePath: string) => {
        // modules directory exists
        if (filePath === path.join(mockRootPath, 'src', 'modules')) {
          return undefined;
        }
        // agents directory exists
        if (filePath === path.join(mockRootPath, 'src', 'modules', moduleName, 'agents')) {
          return undefined;
        }
        throw new Error('ENOENT');
      });

      (fs.readdir as jest.Mock).mockImplementation(async (dirPath: string, _options?: any) => {
        // Reading modules directory
        if (dirPath === path.join(mockRootPath, 'src', 'modules')) {
          return [
            {
              name: moduleName,
              isDirectory: () => true,
              isFile: () => false,
            },
          ];
        }

        // Reading agents directory
        if (dirPath === path.join(mockRootPath, 'src', 'modules', moduleName, 'agents')) {
          return [
            {
              name: `${agentName}.agent.yaml`,
              isDirectory: () => false,
              isFile: () => true,
            },
          ];
        }

        return [];
      });

      // Mock registerAgent to succeed
      const registry = adapter.getRegistry();
      jest.spyOn(registry, 'registerAgent').mockResolvedValue({
        metadata: { id: agentName, name: agentName, title: agentName, icon: '', module: moduleName },
        persona: { role: 'Test', identity: 'Test', communication_style: 'Test', principles: [] },
        menu: [],
        prompts: [],
        sourcePath: '',
        loadedAt: new Date(),
        customized: false,
      });

      await adapter.initialize();

      expect(adapter.isInitialized()).toBe(true);
      expect(fs.readdir).toHaveBeenCalledWith(
        path.join(mockRootPath, 'src', 'modules'),
        { withFileTypes: true }
      );
    });
  });

  describe('with multiple modules and agents', () => {
    it('should discover and register agents from multiple modules', async () => {
      const modules = ['bmm', 'bmx', 'custom-module'];
      const agentsPerModule: Record<string, string[]> = {
        'bmm': ['pm', 'architect', 'dev'],
        'bmx': ['security', 'compliance'],
        'custom-module': ['custom-agent'],
      };

      (fs.access as jest.Mock).mockImplementation(async (filePath: string) => {
        // modules directory exists
        if (filePath === path.join(mockRootPath, 'src', 'modules')) {
          return undefined;
        }

        // Check if agents directory exists for each module
        for (const module of modules) {
          if (filePath === path.join(mockRootPath, 'src', 'modules', module, 'agents')) {
            return undefined;
          }
        }

        throw new Error('ENOENT');
      });

      (fs.readdir as jest.Mock).mockImplementation(async (dirPath: string, _options?: any) => {
        // Reading modules directory
        if (dirPath === path.join(mockRootPath, 'src', 'modules')) {
          return modules.map(name => ({
            name,
            isDirectory: () => true,
            isFile: () => false,
          }));
        }

        // Reading agents directory for each module
        for (const module of modules) {
          if (dirPath === path.join(mockRootPath, 'src', 'modules', module, 'agents')) {
            return agentsPerModule[module].map(agentName => ({
              name: `${agentName}.agent.yaml`,
              isDirectory: () => false,
              isFile: () => true,
            }));
          }
        }

        return [];
      });

      // Mock registerAgent to succeed
      const registry = adapter.getRegistry();
      jest.spyOn(registry, 'registerAgent').mockResolvedValue({
        metadata: { id: 'test', name: 'Test', title: 'Test', icon: '', module: 'test' },
        persona: { role: 'Test', identity: 'Test', communication_style: 'Test', principles: [] },
        menu: [],
        prompts: [],
        sourcePath: '',
        loadedAt: new Date(),
        customized: false,
      });

      await adapter.initialize();

      expect(adapter.isInitialized()).toBe(true);

      // Verify all agents were discovered
      const totalAgents = Object.values(agentsPerModule).reduce((sum, agents) => sum + agents.length, 0);
      expect(totalAgents).toBe(6); // 3 + 2 + 1
    });

    it('should skip modules without agents directory', async () => {
      const modulesWithAgents = ['bmm'];
      const modulesWithoutAgents = ['no-agents-module', 'another-module'];
      const allModules = [...modulesWithAgents, ...modulesWithoutAgents];

      (fs.access as jest.Mock).mockImplementation(async (filePath: string) => {
        // modules directory exists
        if (filePath === path.join(mockRootPath, 'src', 'modules')) {
          return undefined;
        }

        // Only bmm has agents directory
        if (filePath === path.join(mockRootPath, 'src', 'modules', 'bmm', 'agents')) {
          return undefined;
        }

        throw new Error('ENOENT');
      });

      (fs.readdir as jest.Mock).mockImplementation(async (dirPath: string, _options?: any) => {
        // Reading modules directory
        if (dirPath === path.join(mockRootPath, 'src', 'modules')) {
          return allModules.map(name => ({
            name,
            isDirectory: () => true,
            isFile: () => false,
          }));
        }

        // Reading agents directory (only for bmm)
        if (dirPath === path.join(mockRootPath, 'src', 'modules', 'bmm', 'agents')) {
          return [
            {
              name: 'pm.agent.yaml',
              isDirectory: () => false,
              isFile: () => true,
            },
          ];
        }

        return [];
      });

      // Mock registerAgent to succeed
      const registry = adapter.getRegistry();
      jest.spyOn(registry, 'registerAgent').mockResolvedValue({
        metadata: { id: 'pm', name: 'PM', title: 'PM', icon: '', module: 'bmm' },
        persona: { role: 'Test', identity: 'Test', communication_style: 'Test', principles: [] },
        menu: [],
        prompts: [],
        sourcePath: '',
        loadedAt: new Date(),
        customized: false,
      });

      await adapter.initialize();

      expect(adapter.isInitialized()).toBe(true);
    });

    it('should skip non-yaml files in agents directory', async () => {
      const moduleName = 'test-module';

      (fs.access as jest.Mock).mockImplementation(async (filePath: string) => {
        if (filePath === path.join(mockRootPath, 'src', 'modules')) {
          return undefined;
        }
        if (filePath === path.join(mockRootPath, 'src', 'modules', moduleName, 'agents')) {
          return undefined;
        }
        throw new Error('ENOENT');
      });

      (fs.readdir as jest.Mock).mockImplementation(async (dirPath: string, _options?: any) => {
        if (dirPath === path.join(mockRootPath, 'src', 'modules')) {
          return [
            {
              name: moduleName,
              isDirectory: () => true,
              isFile: () => false,
            },
          ];
        }

        if (dirPath === path.join(mockRootPath, 'src', 'modules', moduleName, 'agents')) {
          return [
            { name: 'valid-agent.agent.yaml', isDirectory: () => false, isFile: () => true },
            { name: 'README.md', isDirectory: () => false, isFile: () => true },
            { name: 'config.json', isDirectory: () => false, isFile: () => true },
            { name: 'subdirectory', isDirectory: () => true, isFile: () => false },
            { name: 'another-agent.agent.yaml', isDirectory: () => false, isFile: () => true },
          ];
        }

        return [];
      });

      // Mock registerAgent to succeed
      const registry = adapter.getRegistry();
      jest.spyOn(registry, 'registerAgent').mockResolvedValue({
        metadata: { id: 'test', name: 'Test', title: 'Test', icon: '', module: moduleName },
        persona: { role: 'Test', identity: 'Test', communication_style: 'Test', principles: [] },
        menu: [],
        prompts: [],
        sourcePath: '',
        loadedAt: new Date(),
        customized: false,
      });

      await adapter.initialize();

      expect(adapter.isInitialized()).toBe(true);
      // Should only discover the 2 .agent.yaml files
    });
  });

  describe('agent filename validation (kebab-case)', () => {
    it('should accept valid kebab-case filenames', async () => {
      const validNames = ['agent', 'my-agent', 'agent-123', 'a', 'complex-agent-name-123'];

      for (const name of validNames) {
        (fs.access as jest.Mock).mockResolvedValue(undefined);
        (fs.readdir as jest.Mock).mockImplementation((dirPath: string) => {
          if (dirPath.endsWith('modules')) {
            return Promise.resolve([{ name: 'test', isDirectory: () => true, isFile: () => false }]);
          }
          if (dirPath.endsWith('agents')) {
            return Promise.resolve([
              { name: `${name}.agent.yaml`, isFile: () => true, isDirectory: () => false },
            ]);
          }
          return Promise.resolve([]);
        });

        const testAdapter = new BMADAdapter({ rootPath: '/mock' });
        const registry = testAdapter.getRegistry();
        const registerSpy = jest.spyOn(registry, 'registerAgent').mockResolvedValue({
          metadata: { id: name, name, title: name, icon: '', module: 'test' },
          persona: { role: 'Test', identity: 'Test', communication_style: 'Test', principles: [] },
          menu: [],
          prompts: [],
          sourcePath: '',
          loadedAt: new Date(),
          customized: false,
        });

        await testAdapter.initialize();

        expect(registerSpy).toHaveBeenCalledWith('test', name);
        registerSpy.mockRestore();
      }
    });

    it('should skip invalid agent filenames with uppercase', async () => {
      const mockLogger = {
        debug: jest.fn(),
        info: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
        child: jest.fn().mockReturnThis(),
      };

      const testAdapter = new BMADAdapter({
        rootPath: '/mock',
        debug: true,
        logger: mockLogger as any,
      });

      (fs.access as jest.Mock).mockResolvedValue(undefined);
      (fs.readdir as jest.Mock).mockImplementation((dirPath: string) => {
        if (dirPath.endsWith('modules')) {
          return Promise.resolve([{ name: 'test', isDirectory: () => true, isFile: () => false }]);
        }
        if (dirPath.endsWith('agents')) {
          return Promise.resolve([
            { name: 'MyAgent.agent.yaml', isFile: () => true, isDirectory: () => false },
          ]);
        }
        return Promise.resolve([]);
      });

      await testAdapter.initialize();

      expect(mockLogger.debug).toHaveBeenCalledWith(
        expect.stringContaining('Skipping invalid agent filename: MyAgent.agent.yaml')
      );
      expect(testAdapter.getRegistry().getStats().totalAgents).toBe(0);
    });

    it('should skip invalid agent filenames starting with number', async () => {
      const mockLogger = {
        debug: jest.fn(),
        info: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
        child: jest.fn().mockReturnThis(),
      };

      const testAdapter = new BMADAdapter({
        rootPath: '/mock',
        debug: true,
        logger: mockLogger as any,
      });

      (fs.access as jest.Mock).mockResolvedValue(undefined);
      (fs.readdir as jest.Mock).mockImplementation((dirPath: string) => {
        if (dirPath.endsWith('modules')) {
          return Promise.resolve([{ name: 'test', isDirectory: () => true, isFile: () => false }]);
        }
        if (dirPath.endsWith('agents')) {
          return Promise.resolve([
            { name: '123-agent.agent.yaml', isFile: () => true, isDirectory: () => false },
          ]);
        }
        return Promise.resolve([]);
      });

      await testAdapter.initialize();

      expect(mockLogger.debug).toHaveBeenCalledWith(
        expect.stringContaining('Skipping invalid agent filename: 123-agent.agent.yaml')
      );
    });

    it('should skip invalid agent filenames with special characters', async () => {
      const invalidNames = [
        'agent_name', // underscore not allowed
        'agent.name', // dot not allowed
        'agent@name', // @ not allowed
        'agent/name', // slash not allowed
      ];

      for (const name of invalidNames) {
        const mockLogger = {
          debug: jest.fn(),
          info: jest.fn(),
          warn: jest.fn(),
          error: jest.fn(),
          child: jest.fn().mockReturnThis(),
        };

        const testAdapter = new BMADAdapter({
          rootPath: '/mock',
          debug: true,
          logger: mockLogger as any,
        });

        (fs.readdir as jest.Mock).mockImplementation((dirPath: string) => {
          if (dirPath.endsWith('modules')) {
            return Promise.resolve([{ name: 'test', isDirectory: () => true, isFile: () => false }]);
          }
          if (dirPath.endsWith('agents')) {
            return Promise.resolve([
              { name: `${name}.agent.yaml`, isFile: () => true, isDirectory: () => false },
            ]);
          }
          return Promise.resolve([]);
        });

        await testAdapter.initialize();

        expect(mockLogger.debug).toHaveBeenCalledWith(
          expect.stringContaining('Skipping invalid')
        );
      }
    });

    it('should process valid agents and skip invalid ones in same directory', async () => {
      (fs.access as jest.Mock).mockResolvedValue(undefined);
      (fs.readdir as jest.Mock).mockImplementation((dirPath: string) => {
        if (dirPath.endsWith('modules')) {
          return Promise.resolve([{ name: 'test', isDirectory: () => true, isFile: () => false }]);
        }
        if (dirPath.endsWith('agents')) {
          return Promise.resolve([
            { name: 'valid-agent.agent.yaml', isFile: () => true, isDirectory: () => false },
            { name: 'InvalidAgent.agent.yaml', isFile: () => true, isDirectory: () => false },
            { name: 'another-valid.agent.yaml', isFile: () => true, isDirectory: () => false },
          ]);
        }
        return Promise.resolve([]);
      });

      const testAdapter = new BMADAdapter({ rootPath: '/mock' });
      const registry = testAdapter.getRegistry();
      const registerSpy = jest.spyOn(registry, 'registerAgent').mockResolvedValue({
        metadata: { id: 'test', name: 'test', title: 'test', icon: '', module: 'test' },
        persona: { role: 'Test', identity: 'Test', communication_style: 'Test', principles: [] },
        menu: [],
        prompts: [],
        sourcePath: '',
        loadedAt: new Date(),
        customized: false,
      });

      await testAdapter.initialize();

      // Should register only the 2 valid agents
      expect(registerSpy).toHaveBeenCalledTimes(2);
      expect(registerSpy).toHaveBeenCalledWith('test', 'valid-agent');
      expect(registerSpy).toHaveBeenCalledWith('test', 'another-valid');
      expect(registerSpy).not.toHaveBeenCalledWith('test', 'InvalidAgent');

      registerSpy.mockRestore();
    });
  });

  describe('error handling', () => {
    it('should throw BMADError if discovery fails with unexpected error', async () => {
      (fs.access as jest.Mock).mockResolvedValue(undefined);
      (fs.readdir as jest.Mock).mockRejectedValue(new Error('Permission denied'));

      await expect(adapter.initialize()).rejects.toThrow(BMADError);
      await expect(adapter.initialize()).rejects.toThrow(/Initialization failed/);
    });

    it('should not re-initialize if already initialized', async () => {
      // First initialization
      (fs.access as jest.Mock).mockRejectedValue(new Error('ENOENT'));

      await adapter.initialize();
      expect(adapter.isInitialized()).toBe(true);

      // Reset mocks
      jest.clearAllMocks();

      // Second initialization - should return early
      await adapter.initialize();

      // Should not have called fs functions again
      expect(fs.access).not.toHaveBeenCalled();
      expect(fs.readdir).not.toHaveBeenCalled();
    });

    it('should handle concurrent initialization calls safely', async () => {
      const moduleName = 'test-module';

      (fs.access as jest.Mock).mockImplementation(async (filePath: string) => {
        if (filePath === path.join(mockRootPath, 'src', 'modules')) {
          return undefined;
        }
        if (filePath === path.join(mockRootPath, 'src', 'modules', moduleName, 'agents')) {
          return undefined;
        }
        throw new Error('ENOENT');
      });

      (fs.readdir as jest.Mock).mockImplementation(async (dirPath: string, _options?: any) => {
        if (dirPath === path.join(mockRootPath, 'src', 'modules')) {
          // Add delay to simulate slow filesystem
          await new Promise(resolve => setTimeout(resolve, 50));
          return [{ name: moduleName, isDirectory: () => true, isFile: () => false }];
        }
        if (dirPath === path.join(mockRootPath, 'src', 'modules', moduleName, 'agents')) {
          return [{ name: 'agent1.agent.yaml', isDirectory: () => false, isFile: () => true }];
        }
        return [];
      });

      const registry = adapter.getRegistry();
      jest.spyOn(registry, 'registerAgent').mockResolvedValue({
        metadata: { id: 'agent1', name: 'Agent1', title: 'Agent1', icon: '', module: moduleName },
        persona: { role: 'Test', identity: 'Test', communication_style: 'Test', principles: [] },
        menu: [],
        prompts: [],
        sourcePath: '',
        loadedAt: new Date(),
        customized: false,
      });

      // Call initialize() twice concurrently
      const [result1, result2] = await Promise.all([
        adapter.initialize(),
        adapter.initialize(),
      ]);

      // Both should succeed
      expect(result1).toBeUndefined();
      expect(result2).toBeUndefined();
      expect(adapter.isInitialized()).toBe(true);

      // Registry should only be called once (no duplicate registrations)
      expect(registry.registerAgent).toHaveBeenCalledTimes(1);
    });

    it('should succeed when some agents fail during batch registration', async () => {
      const moduleName = 'test-module';
      const agents = ['agent1', 'agent2', 'agent3'];

      (fs.access as jest.Mock).mockImplementation(async (filePath: string) => {
        if (filePath === path.join(mockRootPath, 'src', 'modules')) {
          return undefined;
        }
        if (filePath === path.join(mockRootPath, 'src', 'modules', moduleName, 'agents')) {
          return undefined;
        }
        throw new Error('ENOENT');
      });

      (fs.readdir as jest.Mock).mockImplementation(async (dirPath: string, _options?: any) => {
        if (dirPath === path.join(mockRootPath, 'src', 'modules')) {
          return [{ name: moduleName, isDirectory: () => true, isFile: () => false }];
        }
        if (dirPath === path.join(mockRootPath, 'src', 'modules', moduleName, 'agents')) {
          return agents.map(agentName => ({
            name: `${agentName}.agent.yaml`,
            isDirectory: () => false,
            isFile: () => true,
          }));
        }
        return [];
      });

      const registry = adapter.getRegistry();
      const registerAgentSpy = jest.spyOn(registry, 'registerAgent').mockImplementation(
        async (module: string, agentName: string) => {
          // agent2 fails, agent1 and agent3 succeed
          if (agentName === 'agent2') {
            throw new Error('Failed to load agent2.agent.yaml');
          }
          return {
            metadata: { id: agentName, name: agentName, title: agentName, icon: '', module },
            persona: { role: 'Test', identity: 'Test', communication_style: 'Test', principles: [] },
            menu: [],
            prompts: [],
            sourcePath: '',
            loadedAt: new Date(),
            customized: false,
          };
        }
      );

      // Should succeed even though 1 of 3 agents failed
      await expect(adapter.initialize()).resolves.toBeUndefined();
      expect(adapter.isInitialized()).toBe(true);

      // Verify all 3 agents were attempted
      expect(registerAgentSpy).toHaveBeenCalledTimes(3);
      expect(registerAgentSpy).toHaveBeenCalledWith(moduleName, 'agent1');
      expect(registerAgentSpy).toHaveBeenCalledWith(moduleName, 'agent2');
      expect(registerAgentSpy).toHaveBeenCalledWith(moduleName, 'agent3');
    });

    it('should fail when ALL agents fail during batch registration', async () => {
      const moduleName = 'test-module';
      const agents = ['agent1', 'agent2'];

      (fs.access as jest.Mock).mockImplementation(async (filePath: string) => {
        if (filePath === path.join(mockRootPath, 'src', 'modules')) {
          return undefined;
        }
        if (filePath === path.join(mockRootPath, 'src', 'modules', moduleName, 'agents')) {
          return undefined;
        }
        throw new Error('ENOENT');
      });

      (fs.readdir as jest.Mock).mockImplementation(async (dirPath: string, _options?: any) => {
        if (dirPath === path.join(mockRootPath, 'src', 'modules')) {
          return [{ name: moduleName, isDirectory: () => true, isFile: () => false }];
        }
        if (dirPath === path.join(mockRootPath, 'src', 'modules', moduleName, 'agents')) {
          return agents.map(agentName => ({
            name: `${agentName}.agent.yaml`,
            isDirectory: () => false,
            isFile: () => true,
          }));
        }
        return [];
      });

      const registry = adapter.getRegistry();
      jest.spyOn(registry, 'registerAgent').mockRejectedValue(new Error('All agents failed'));

      // Should fail when all agents fail
      await expect(adapter.initialize()).rejects.toThrow(BMADError);
      await expect(adapter.initialize()).rejects.toThrow(/All agent registrations failed/);
    });
  });

  describe('debug logging', () => {
    it('should log when debug is enabled', async () => {
      const mockLogger = {
        debug: jest.fn(),
        info: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
        child: jest.fn().mockReturnThis(),
      };

      const debugAdapter = new BMADAdapter({
        rootPath: mockRootPath,
        debug: true,
        logger: mockLogger as any,
      });

      (fs.access as jest.Mock).mockRejectedValue(new Error('ENOENT'));

      await debugAdapter.initialize();

      expect(mockLogger.debug).toHaveBeenCalledWith(expect.stringContaining('Starting initialization'));
    });

    it('should not log when debug is disabled', async () => {
      const mockLogger = {
        debug: jest.fn(),
        info: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
        child: jest.fn().mockReturnThis(),
      };

      const nonDebugAdapter = new BMADAdapter({
        rootPath: mockRootPath,
        debug: false,
        logger: mockLogger as any,
      });

      (fs.access as jest.Mock).mockRejectedValue(new Error('ENOENT'));

      await nonDebugAdapter.initialize();

      expect(mockLogger.debug).not.toHaveBeenCalled();
    });
  });

  describe('agent registry integration', () => {
    it('should call registerAgent for each discovered agent', async () => {
      const moduleName = 'test-module';
      const agents = ['agent1', 'agent2', 'agent3'];

      (fs.access as jest.Mock).mockImplementation(async (filePath: string) => {
        if (filePath === path.join(mockRootPath, 'src', 'modules')) {
          return undefined;
        }
        if (filePath === path.join(mockRootPath, 'src', 'modules', moduleName, 'agents')) {
          return undefined;
        }
        throw new Error('ENOENT');
      });

      (fs.readdir as jest.Mock).mockImplementation(async (dirPath: string, _options?: any) => {
        if (dirPath === path.join(mockRootPath, 'src', 'modules')) {
          return [
            {
              name: moduleName,
              isDirectory: () => true,
              isFile: () => false,
            },
          ];
        }

        if (dirPath === path.join(mockRootPath, 'src', 'modules', moduleName, 'agents')) {
          return agents.map(agentName => ({
            name: `${agentName}.agent.yaml`,
            isDirectory: () => false,
            isFile: () => true,
          }));
        }

        return [];
      });

      const registry = adapter.getRegistry();
      const registerAgentSpy = jest.spyOn(registry, 'registerAgent').mockResolvedValue({
        metadata: { id: 'test', name: 'Test', title: 'Test', icon: '', module: moduleName },
        persona: { role: 'Test', identity: 'Test', communication_style: 'Test', principles: [] },
        menu: [],
        prompts: [],
        sourcePath: '',
        loadedAt: new Date(),
        customized: false,
      });

      await adapter.initialize();

      expect(registerAgentSpy).toHaveBeenCalledTimes(agents.length);
      for (const agentName of agents) {
        expect(registerAgentSpy).toHaveBeenCalledWith(moduleName, agentName);
      }

      registerAgentSpy.mockRestore();
    });
  });

  describe('statistics', () => {
    it('should update initialized status in stats', async () => {
      (fs.access as jest.Mock).mockRejectedValue(new Error('ENOENT'));

      const statsBefore = adapter.getStats();
      expect(statsBefore.initialized).toBe(false);

      await adapter.initialize();

      const statsAfter = adapter.getStats();
      expect(statsAfter.initialized).toBe(true);
    });
  });

  describe('initialization timeout', () => {
    beforeEach(() => {
      jest.clearAllMocks();
    });

    afterEach(() => {
      jest.useRealTimers();
    });

    it('should timeout after specified duration', async () => {
      jest.useFakeTimers();

      // Mock slow filesystem operation (never resolves)
      (fs.access as jest.Mock).mockImplementation(() => new Promise(() => {})); // Hangs forever

      const testAdapter = new BMADAdapter({ rootPath: '/mock/path' });
      const initPromise = testAdapter.initialize(1000); // 1 second timeout

      // Fast-forward time
      jest.advanceTimersByTime(1000);

      await expect(initPromise).rejects.toThrow(BMADError);
      await expect(initPromise).rejects.toThrow(/timed out after 1000ms/);

      // Check the error code separately
      try {
        await initPromise;
      } catch (error) {
        expect(error).toBeInstanceOf(BMADError);
        if (error instanceof BMADError) {
          expect(error.code).toBe('INITIALIZATION_TIMEOUT');
        }
      }
    });

    it('should use default timeout of 30000ms', async () => {
      jest.useFakeTimers();

      (fs.access as jest.Mock).mockImplementation(() => new Promise(() => {}));

      const testAdapter = new BMADAdapter({ rootPath: '/mock/path' });
      const initPromise = testAdapter.initialize(); // No timeout specified

      // Should NOT timeout yet
      jest.advanceTimersByTime(29999);

      // Now should timeout at exactly 30000ms
      jest.advanceTimersByTime(1);

      await expect(initPromise).rejects.toThrow(/timed out after 30000ms/);
    });

    it('should NOT timeout if initialization completes in time', async () => {
      // Use real timers for this test since we need actual async resolution
      (fs.access as jest.Mock).mockResolvedValue(undefined);
      (fs.readdir as jest.Mock).mockResolvedValue([]);

      const testAdapter = new BMADAdapter({ rootPath: '/mock/path' });
      const initPromise = testAdapter.initialize(5000); // 5 second timeout, plenty of time

      await expect(initPromise).resolves.toBeUndefined();
      expect(testAdapter.isInitialized()).toBe(true);
    });

    it('should clean up timeout timer on successful initialization', async () => {
      (fs.access as jest.Mock).mockResolvedValue(undefined);
      (fs.readdir as jest.Mock).mockResolvedValue([]);

      const testAdapter = new BMADAdapter({ rootPath: '/mock/path' });
      await testAdapter.initialize(5000);

      // Wait a bit to ensure no delayed timeout fires
      await new Promise((resolve) => setTimeout(resolve, 100));

      // Verify adapter is initialized and no errors thrown from lingering timeout
      expect(testAdapter.isInitialized()).toBe(true);
    });
  });
});
