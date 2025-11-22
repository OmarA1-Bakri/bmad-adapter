/**
 * Tests for WorkflowDiscovery, WorkflowRegistry, and workflow integration with BMADAdapter
 */

import { BMADAdapter } from '../../../src/adapters/bmad/adapter';
import { WorkflowDiscovery } from '../../../src/adapters/bmad/workflow-discovery';
import { WorkflowRegistry } from '../../../src/adapters/bmad/workflow-registry';
import { WorkflowYAML } from '../../../src/adapters/bmad/types';
import { promises as fs } from 'fs';
import * as path from 'path';

// Mock filesystem for testing
jest.mock('fs', () => ({
  promises: {
    access: jest.fn(),
    readdir: jest.fn(),
    readFile: jest.fn(),
  },
}));

describe('WorkflowDiscovery', () => {
  const mockRootPath = '/mock/bmad/root';
  let discovery: WorkflowDiscovery;

  beforeEach(() => {
    jest.clearAllMocks();
    discovery = new WorkflowDiscovery({ rootPath: mockRootPath });
  });

  describe('discoverWorkflows()', () => {
    it('should discover workflows in a single module', async () => {
      const moduleName = 'test-module';
      const workflowName = 'test-workflow';

      (fs.access as jest.Mock).mockImplementation(async (filePath: string) => {
        if (filePath === path.join(mockRootPath, 'src', 'modules')) {
          return undefined;
        }
        if (filePath === path.join(mockRootPath, 'src', 'modules', moduleName, 'workflows')) {
          return undefined;
        }
        throw new Error('ENOENT');
      });

      (fs.readdir as jest.Mock).mockImplementation(async (dirPath: string, _options?: any) => {
        if (dirPath === path.join(mockRootPath, 'src', 'modules')) {
          return [{ name: moduleName, isDirectory: () => true, isFile: () => false }];
        }
        if (dirPath === path.join(mockRootPath, 'src', 'modules', moduleName, 'workflows')) {
          return [
            {
              name: `${workflowName}.workflow.yaml`,
              isDirectory: () => false,
              isFile: () => true,
            },
          ];
        }
        return [];
      });

      const workflows = await discovery.discoverWorkflows();

      expect(workflows).toHaveLength(1);
      expect(workflows[0]).toEqual({
        module: moduleName,
        workflowName: workflowName,
        filePath: path.join(mockRootPath, 'src', 'modules', moduleName, 'workflows', `${workflowName}.workflow.yaml`),
      });
    });

    it('should discover workflows in multiple modules', async () => {
      const modules = ['bmm', 'bmb', 'custom-module'];
      const workflowsPerModule: Record<string, string[]> = {
        'bmm': ['prd', 'tech-spec'],
        'bmb': ['code-review', 'testing'],
        'custom-module': ['custom-workflow'],
      };

      (fs.access as jest.Mock).mockImplementation(async (filePath: string) => {
        if (filePath === path.join(mockRootPath, 'src', 'modules')) {
          return undefined;
        }
        for (const module of modules) {
          if (filePath === path.join(mockRootPath, 'src', 'modules', module, 'workflows')) {
            return undefined;
          }
        }
        throw new Error('ENOENT');
      });

      (fs.readdir as jest.Mock).mockImplementation(async (dirPath: string, _options?: any) => {
        if (dirPath === path.join(mockRootPath, 'src', 'modules')) {
          return modules.map(name => ({ name, isDirectory: () => true, isFile: () => false }));
        }
        for (const module of modules) {
          if (dirPath === path.join(mockRootPath, 'src', 'modules', module, 'workflows')) {
            return workflowsPerModule[module].map(workflowName => ({
              name: `${workflowName}.workflow.yaml`,
              isDirectory: () => false,
              isFile: () => true,
            }));
          }
        }
        return [];
      });

      const workflows = await discovery.discoverWorkflows();

      expect(workflows).toHaveLength(5); // 2 + 2 + 1
      expect(workflows.filter(w => w.module === 'bmm')).toHaveLength(2);
      expect(workflows.filter(w => w.module === 'bmb')).toHaveLength(2);
      expect(workflows.filter(w => w.module === 'custom-module')).toHaveLength(1);
    });

    it('should handle nested workflow directories recursively', async () => {
      const moduleName = 'test-module';

      (fs.access as jest.Mock).mockImplementation(async (filePath: string) => {
        if (filePath.includes('modules') || filePath.includes('workflows') || filePath.includes('nested')) {
          return undefined;
        }
        throw new Error('ENOENT');
      });

      (fs.readdir as jest.Mock).mockImplementation(async (dirPath: string, _options?: any) => {
        if (dirPath === path.join(mockRootPath, 'src', 'modules')) {
          return [{ name: moduleName, isDirectory: () => true, isFile: () => false }];
        }
        if (dirPath === path.join(mockRootPath, 'src', 'modules', moduleName, 'workflows')) {
          return [
            { name: 'top-level.workflow.yaml', isDirectory: () => false, isFile: () => true },
            { name: 'nested', isDirectory: () => true, isFile: () => false },
          ];
        }
        if (dirPath === path.join(mockRootPath, 'src', 'modules', moduleName, 'workflows', 'nested')) {
          return [
            { name: 'nested-workflow.workflow.yaml', isDirectory: () => false, isFile: () => true },
            { name: 'deep', isDirectory: () => true, isFile: () => false },
          ];
        }
        if (dirPath === path.join(mockRootPath, 'src', 'modules', moduleName, 'workflows', 'nested', 'deep')) {
          return [
            { name: 'deep-workflow.workflow.yaml', isDirectory: () => false, isFile: () => true },
          ];
        }
        return [];
      });

      const workflows = await discovery.discoverWorkflows();

      expect(workflows).toHaveLength(3);
      expect(workflows.map(w => w.workflowName).sort()).toEqual(['deep-workflow', 'nested-workflow', 'top-level']);
    });

    it('should validate workflow names are kebab-case', async () => {
      const moduleName = 'test-module';
      const validNames = ['workflow', 'my-workflow', 'workflow-123', 'a'];

      (fs.access as jest.Mock).mockImplementation(async () => undefined);

      (fs.readdir as jest.Mock).mockImplementation(async (dirPath: string, _options?: any) => {
        if (dirPath === path.join(mockRootPath, 'src', 'modules')) {
          return [{ name: moduleName, isDirectory: () => true, isFile: () => false }];
        }
        if (dirPath.includes('workflows')) {
          return validNames.map(name => ({
            name: `${name}.workflow.yaml`,
            isDirectory: () => false,
            isFile: () => true,
          }));
        }
        return [];
      });

      const workflows = await discovery.discoverWorkflows();

      expect(workflows).toHaveLength(4);
      expect(workflows.map(w => w.workflowName).sort()).toEqual(['a', 'my-workflow', 'workflow', 'workflow-123']);
    });

    it('should skip invalid workflow filenames', async () => {
      const moduleName = 'test-module';
      const mockLogger = {
        debug: jest.fn(),
        info: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
        child: jest.fn().mockReturnThis(),
      };

      const debugDiscovery = new WorkflowDiscovery({
        rootPath: mockRootPath,
        debug: true,
        logger: mockLogger as any,
      });

      (fs.access as jest.Mock).mockImplementation(async () => undefined);

      (fs.readdir as jest.Mock).mockImplementation(async (dirPath: string, _options?: any) => {
        if (dirPath === path.join(mockRootPath, 'src', 'modules')) {
          return [{ name: moduleName, isDirectory: () => true, isFile: () => false }];
        }
        if (dirPath.includes('workflows')) {
          return [
            { name: 'valid-workflow.workflow.yaml', isFile: () => true, isDirectory: () => false },
            { name: 'InvalidWorkflow.workflow.yaml', isFile: () => true, isDirectory: () => false },
            { name: '123-invalid.workflow.yaml', isFile: () => true, isDirectory: () => false },
            { name: 'invalid_underscore.workflow.yaml', isFile: () => true, isDirectory: () => false },
          ];
        }
        return [];
      });

      const workflows = await debugDiscovery.discoverWorkflows();

      expect(workflows).toHaveLength(1);
      expect(workflows[0].workflowName).toBe('valid-workflow');
      expect(mockLogger.debug).toHaveBeenCalledWith(
        expect.stringContaining('Skipping invalid workflow filename')
      );
    });

    it('should handle missing workflows directory gracefully', async () => {
      const moduleName = 'test-module';

      (fs.access as jest.Mock).mockImplementation(async (filePath: string) => {
        if (filePath === path.join(mockRootPath, 'src', 'modules')) {
          return undefined;
        }
        throw new Error('ENOENT');
      });

      (fs.readdir as jest.Mock).mockImplementation(async (dirPath: string, _options?: any) => {
        if (dirPath === path.join(mockRootPath, 'src', 'modules')) {
          return [{ name: moduleName, isDirectory: () => true, isFile: () => false }];
        }
        return [];
      });

      const workflows = await discovery.discoverWorkflows();

      expect(workflows).toHaveLength(0);
    });

    it('should handle missing modules directory gracefully', async () => {
      const mockLogger = {
        debug: jest.fn(),
        info: jest.fn(),
        warn: jest.fn(),
        error: jest.fn(),
        child: jest.fn().mockReturnThis(),
      };

      const debugDiscovery = new WorkflowDiscovery({
        rootPath: mockRootPath,
        debug: true,
        logger: mockLogger as any,
      });

      (fs.access as jest.Mock).mockRejectedValue(new Error('ENOENT'));

      const workflows = await debugDiscovery.discoverWorkflows();

      expect(workflows).toHaveLength(0);
      expect(mockLogger.debug).toHaveBeenCalledWith(
        expect.stringContaining('Modules directory not found')
      );
    });
  });
});

describe('WorkflowRegistry', () => {
  let registry: WorkflowRegistry;
  const mockWorkflow: WorkflowYAML = {
    name: 'Test Workflow',
    description: 'A test workflow',
    installed_path: '/path/to/workflow',
    template: true,
    instructions: 'Do something',
    config_source: 'config.yaml',
    output_folder: 'output',
    user_name: 'test',
    communication_language: 'en',
    date: '2024-01-01',
    default_output_file: 'output.md',
    standalone: false,
  };

  beforeEach(() => {
    registry = new WorkflowRegistry();
  });

  describe('register()', () => {
    it('should store a workflow', async () => {
      registry.register({
        module: 'bmm',
        name: 'prd',
        path: '/path/to/prd.workflow.yaml',
        yaml: mockWorkflow,
      });

      expect(registry.has('bmm', 'prd')).toBe(true);
    });

    it('should overwrite existing workflow with same key', async () => {
      const workflow1 = {
        module: 'bmm',
        name: 'prd',
        path: '/path1',
        yaml: mockWorkflow,
      };

      const workflow2 = {
        module: 'bmm',
        name: 'prd',
        path: '/path2',
        yaml: { ...mockWorkflow, description: 'Updated' },
      };

      registry.register(workflow1);
      registry.register(workflow2);

      const retrieved = await registry.get('bmm', 'prd');
      expect(retrieved?.path).toBe('/path2');
      expect(retrieved?.yaml.description).toBe('Updated');
    });
  });

  describe('get()', () => {
    it('should retrieve workflow by module and name', async () => {
      const workflow = {
        module: 'bmm',
        name: 'prd',
        path: '/path/to/prd.workflow.yaml',
        yaml: mockWorkflow,
      };

      registry.register(workflow);

      const retrieved = await registry.get('bmm', 'prd');
      expect(retrieved).toEqual(workflow);
    });

    it('should return undefined for non-existent workflow', async () => {
      const retrieved = await registry.get('bmm', 'non-existent');
      expect(retrieved).toBeUndefined();
    });
  });

  describe('getByModule()', () => {
    it('should return all workflows for a module', async () => {
      registry.register({
        module: 'bmm',
        name: 'prd',
        path: '/path1',
        yaml: mockWorkflow,
      });
      registry.register({
        module: 'bmm',
        name: 'tech-spec',
        path: '/path2',
        yaml: mockWorkflow,
      });
      registry.register({
        module: 'bmb',
        name: 'code-review',
        path: '/path3',
        yaml: mockWorkflow,
      });

      const bmmWorkflows = await registry.getByModule('bmm');

      expect(bmmWorkflows).toHaveLength(2);
      expect(bmmWorkflows.map(w => w.name).sort()).toEqual(['prd', 'tech-spec']);
    });

    it('should return empty array for module with no workflows', async () => {
      const workflows = await registry.getByModule('non-existent');
      expect(workflows).toEqual([]);
    });
  });

  describe('getAll()', () => {
    it('should return all registered workflows', async () => {
      registry.register({
        module: 'bmm',
        name: 'prd',
        path: '/path1',
        yaml: mockWorkflow,
      });
      registry.register({
        module: 'bmb',
        name: 'code-review',
        path: '/path2',
        yaml: mockWorkflow,
      });

      const all = await registry.getAll();

      expect(all).toHaveLength(2);
    });

    it('should return empty array when no workflows registered', async () => {
      const all = await registry.getAll();
      expect(all).toEqual([]);
    });
  });

  describe('has()', () => {
    it('should return true for registered workflow', async () => {
      registry.register({
        module: 'bmm',
        name: 'prd',
        path: '/path',
        yaml: mockWorkflow,
      });

      expect(registry.has('bmm', 'prd')).toBe(true);
    });

    it('should return false for non-existent workflow', async () => {
      expect(registry.has('bmm', 'non-existent')).toBe(false);
    });
  });

  describe('getStats()', () => {
    it('should return correct statistics', async () => {
      registry.register({
        module: 'bmm',
        name: 'prd',
        path: '/path1',
        yaml: mockWorkflow,
      });
      registry.register({
        module: 'bmm',
        name: 'tech-spec',
        path: '/path2',
        yaml: mockWorkflow,
      });
      registry.register({
        module: 'bmb',
        name: 'code-review',
        path: '/path3',
        yaml: mockWorkflow,
      });

      const stats = registry.getStats();

      expect(stats.totalWorkflows).toBe(3);
      expect(stats.moduleCount).toBe(2);
      expect(stats.workflowsByModule).toEqual({
        bmm: 2,
        bmb: 1,
      });
    });

    it('should return empty stats for empty registry', async () => {
      const stats = registry.getStats();

      expect(stats.totalWorkflows).toBe(0);
      expect(stats.moduleCount).toBe(0);
      expect(stats.workflowsByModule).toEqual({});
    });
  });

  describe('clear()', () => {
    it('should remove all workflows', async () => {
      registry.register({
        module: 'bmm',
        name: 'prd',
        path: '/path',
        yaml: mockWorkflow,
      });

      registry.clear();

      expect(await registry.getAll()).toHaveLength(0);
      expect(registry.has('bmm', 'prd')).toBe(false);
    });
  });
});

describe('BMADAdapter workflow integration', () => {
  let adapter: BMADAdapter;
  const mockRootPath = '/mock/bmad/root';

  beforeEach(() => {
    jest.clearAllMocks();
    adapter = new BMADAdapter({ rootPath: mockRootPath });
  });

  describe('initialize() with workflows', () => {
    it('should discover and register workflows during initialization', async () => {
      const moduleName = 'test-module';

      (fs.access as jest.Mock).mockImplementation(async (filePath: string) => {
        if (filePath.includes('modules') || filePath.includes('workflows')) {
          return undefined;
        }
        throw new Error('ENOENT');
      });

      (fs.readdir as jest.Mock).mockImplementation(async (dirPath: string, _options?: any) => {
        if (dirPath === path.join(mockRootPath, 'src', 'modules')) {
          return [{ name: moduleName, isDirectory: () => true, isFile: () => false }];
        }
        if (dirPath.includes('workflows')) {
          return [
            { name: 'test-workflow.workflow.yaml', isDirectory: () => false, isFile: () => true },
          ];
        }
        return [];
      });

      // Mock workflow loading
      const loader = adapter.getLoader();
      jest.spyOn(loader, 'loadWorkflow').mockResolvedValue({
        data: {
          name: 'Test Workflow',
          description: 'Test',
          installed_path: '/path',
          template: true,
          instructions: 'Do something',
          config_source: 'config.yaml',
          output_folder: 'output',
          user_name: 'test',
          communication_language: 'en',
          date: '2024-01-01',
          default_output_file: 'output.md',
          standalone: false,
        },
        filePath: '/path/to/workflow.yaml',
        rawContent: 'name: Test Workflow',
        loadedAt: new Date(),
      });

      await adapter.initialize();

      expect(adapter.isInitialized()).toBe(true);
      const workflowRegistry = adapter.getWorkflowRegistry();
      expect(workflowRegistry.has(moduleName, 'test-workflow')).toBe(true);
    });

    it('should handle partial workflow failure without breaking initialization', async () => {
      const moduleName = 'test-module';

      (fs.access as jest.Mock).mockImplementation(async (filePath: string) => {
        if (filePath.includes('modules') || filePath.includes('workflows')) {
          return undefined;
        }
        throw new Error('ENOENT');
      });

      (fs.readdir as jest.Mock).mockImplementation(async (dirPath: string, _options?: any) => {
        if (dirPath === path.join(mockRootPath, 'src', 'modules')) {
          return [{ name: moduleName, isDirectory: () => true, isFile: () => false }];
        }
        if (dirPath.includes('workflows')) {
          return [
            { name: 'workflow1.workflow.yaml', isDirectory: () => false, isFile: () => true },
            { name: 'workflow2.workflow.yaml', isDirectory: () => false, isFile: () => true },
          ];
        }
        return [];
      });

      // Mock workflow loading - workflow1 succeeds, workflow2 fails
      const loader = adapter.getLoader();
      jest.spyOn(loader, 'loadWorkflow').mockImplementation(async (filePath: string) => {
        if (filePath.includes('workflow2')) {
          throw new Error('Failed to load workflow2');
        }
        return {
          data: {
            name: 'Workflow',
            description: 'Test',
            installed_path: '/path',
            template: true,
            instructions: 'Do something',
            config_source: 'config.yaml',
            output_folder: 'output',
            user_name: 'test',
            communication_language: 'en',
            date: '2024-01-01',
            default_output_file: 'output.md',
            standalone: false,
          },
          filePath: filePath,
          rawContent: 'name: Workflow',
          loadedAt: new Date(),
        };
      });

      await expect(adapter.initialize()).resolves.toBeUndefined();
      expect(adapter.isInitialized()).toBe(true);

      const workflowRegistry = adapter.getWorkflowRegistry();
      // With lazy loading, both workflows are registered during initialization
      // The YAML is only loaded on first access, so workflow2 will be registered
      // but will fail when accessed
      expect(workflowRegistry.has(moduleName, 'workflow1')).toBe(true);
      expect(workflowRegistry.has(moduleName, 'workflow2')).toBe(true);

      // Verify that workflow1 can be loaded successfully
      const workflow1 = await workflowRegistry.get(moduleName, 'workflow1');
      expect(workflow1).toBeDefined();

      // Verify that workflow2 fails when accessed (lazy load fails)
      await expect(workflowRegistry.get(moduleName, 'workflow2')).rejects.toThrow('Failed to load workflow2');
    });

    it('should support concurrent workflow registration safely', async () => {
      const moduleName = 'test-module';

      (fs.access as jest.Mock).mockImplementation(async (filePath: string) => {
        if (filePath.includes('modules') || filePath.includes('workflows')) {
          // Add delay to simulate slow filesystem
          await new Promise(resolve => setTimeout(resolve, 50));
          return undefined;
        }
        throw new Error('ENOENT');
      });

      (fs.readdir as jest.Mock).mockImplementation(async (dirPath: string, _options?: any) => {
        if (dirPath === path.join(mockRootPath, 'src', 'modules')) {
          return [{ name: moduleName, isDirectory: () => true, isFile: () => false }];
        }
        if (dirPath.includes('workflows')) {
          return [
            { name: 'workflow.workflow.yaml', isDirectory: () => false, isFile: () => true },
          ];
        }
        return [];
      });

      const loader = adapter.getLoader();
      jest.spyOn(loader, 'loadWorkflow').mockResolvedValue({
        data: {
          name: 'Workflow',
          description: 'Test',
          installed_path: '/path',
          template: true,
          instructions: 'Do something',
          config_source: 'config.yaml',
          output_folder: 'output',
          user_name: 'test',
          communication_language: 'en',
          date: '2024-01-01',
          default_output_file: 'output.md',
          standalone: false,
        },
        filePath: '/path/to/workflow.yaml',
        rawContent: 'name: Workflow',
        loadedAt: new Date(),
      });

      // Call initialize() twice concurrently
      const [result1, result2] = await Promise.all([
        adapter.initialize(),
        adapter.initialize(),
      ]);

      expect(result1).toBeUndefined();
      expect(result2).toBeUndefined();
      expect(adapter.isInitialized()).toBe(true);

      // Workflow should only be registered once
      const workflowRegistry = adapter.getWorkflowRegistry();
      expect(workflowRegistry.has(moduleName, 'workflow')).toBe(true);
    });
  });

  describe('getStats() with workflows', () => {
    it('should include workflow stats in adapter stats', async () => {
      const moduleName = 'test-module';

      (fs.access as jest.Mock).mockImplementation(async (filePath: string) => {
        if (filePath.includes('modules') || filePath.includes('workflows')) {
          return undefined;
        }
        throw new Error('ENOENT');
      });

      (fs.readdir as jest.Mock).mockImplementation(async (dirPath: string, _options?: any) => {
        if (dirPath === path.join(mockRootPath, 'src', 'modules')) {
          return [{ name: moduleName, isDirectory: () => true, isFile: () => false }];
        }
        if (dirPath.includes('workflows')) {
          return [
            { name: 'workflow1.workflow.yaml', isDirectory: () => false, isFile: () => true },
            { name: 'workflow2.workflow.yaml', isDirectory: () => false, isFile: () => true },
          ];
        }
        return [];
      });

      const loader = adapter.getLoader();
      jest.spyOn(loader, 'loadWorkflow').mockResolvedValue({
        data: {
          name: 'Workflow',
          description: 'Test',
          installed_path: '/path',
          template: true,
          instructions: 'Do something',
          config_source: 'config.yaml',
          output_folder: 'output',
          user_name: 'test',
          communication_language: 'en',
          date: '2024-01-01',
          default_output_file: 'output.md',
          standalone: false,
        },
        filePath: '/path/to/workflow.yaml',
        rawContent: 'name: Workflow',
        loadedAt: new Date(),
      });

      await adapter.initialize();

      const stats = adapter.getStats();

      expect(stats.workflowStats).toBeDefined();
      expect(stats.workflowStats.totalWorkflows).toBe(2);
      expect(stats.workflowStats.moduleCount).toBe(1);
      expect(stats.workflowStats.workflowsByModule[moduleName]).toBe(2);
    });
  });

  describe('getWorkflowRegistry()', () => {
    it('should return the workflow registry instance', async () => {
      const workflowRegistry = adapter.getWorkflowRegistry();
      expect(workflowRegistry).toBeInstanceOf(WorkflowRegistry);
    });
  });

  describe('WorkflowRegistry indexing and search (Day 4)', () => {
    let registry: WorkflowRegistry;
    const createMockWorkflow = (
      module: string,
      name: string,
      phases?: string[],
      tracks?: string[]
    ): any => ({
      module,
      name,
      path: `/mock/${module}/${name}.workflow.yaml`,
      yaml: {
        name,
        description: `${name} workflow`,
        installed_path: `/mock/${module}/${name}`,
        template: true,
        instructions: 'Test instructions',
        config_source: 'bmad',
        output_folder: '/mock/output',
        user_name: 'test',
        communication_language: 'en',
        date: '2025-11-12',
        default_output_file: 'output.md',
        standalone: false,
        phases: phases?.map(p => ({ name: p, steps: [] })),
        metadata: { tracks }
      }
    });

    beforeEach(() => {
      registry = new WorkflowRegistry();
    });

    describe('getByPhase()', () => {
      it('should return workflows by phase', async () => {
        registry.register(createMockWorkflow('bmm', 'prd', ['discovery', 'documentation'], ['method', 'enterprise']));
        registry.register(createMockWorkflow('bmm', 'tech-spec', ['design', 'implementation'], ['method']));
        registry.register(createMockWorkflow('compliance', 'audit', ['discovery', 'review'], ['enterprise']));

        const discoveryWorkflows = await registry.getByPhase('discovery');
        expect(discoveryWorkflows).toHaveLength(2);
        expect(discoveryWorkflows.map(w => w.name)).toEqual(expect.arrayContaining(['prd', 'audit']));

        const designWorkflows = await registry.getByPhase('design');
        expect(designWorkflows).toHaveLength(1);
        expect(designWorkflows[0].name).toBe('tech-spec');
      });

      it('should return empty array for non-existent phase', async () => {
        registry.register(createMockWorkflow('bmm', 'prd', ['discovery'], ['method']));
        const results = await registry.getByPhase('non-existent');
        expect(results).toEqual([]);
      });

      it('should handle workflows without phases', async () => {
        registry.register(createMockWorkflow('bmm', 'simple', undefined, ['method']));
        const results = await registry.getByPhase('discovery');
        expect(results).toEqual([]);
      });
    });

    describe('getByTrack()', () => {
      it('should return workflows by track', async () => {
        registry.register(createMockWorkflow('bmm', 'prd', ['discovery'], ['method', 'enterprise']));
        registry.register(createMockWorkflow('bmm', 'tech-spec', ['design'], ['method']));
        registry.register(createMockWorkflow('bmm', 'quick', ['code'], ['quick-flow']));

        const methodWorkflows = await registry.getByTrack('method');
        expect(methodWorkflows).toHaveLength(2);
        expect(methodWorkflows.map(w => w.name)).toEqual(expect.arrayContaining(['prd', 'tech-spec']));

        const enterpriseWorkflows = await registry.getByTrack('enterprise');
        expect(enterpriseWorkflows).toHaveLength(1);
        expect(enterpriseWorkflows[0].name).toBe('prd');
      });

      it('should return empty array for non-existent track', async () => {
        registry.register(createMockWorkflow('bmm', 'prd', ['discovery'], ['method']));
        const results = await registry.getByTrack('non-existent');
        expect(results).toEqual([]);
      });

      it('should handle workflows without tracks', async () => {
        registry.register(createMockWorkflow('bmm', 'simple', ['discovery'], undefined));
        const results = await registry.getByTrack('method');
        expect(results).toEqual([]);
      });
    });

    describe('search()', () => {
      beforeEach(() => {
        registry.register(createMockWorkflow('bmm', 'prd', ['discovery', 'documentation'], ['method', 'enterprise']));
        registry.register(createMockWorkflow('bmm', 'tech-spec', ['design', 'implementation'], ['method']));
        registry.register(createMockWorkflow('compliance', 'audit', ['discovery', 'review'], ['enterprise']));
        registry.register(createMockWorkflow('compliance', 'gdpr-check', ['review'], ['enterprise']));
      });

      it('should search by phase only', async () => {
        const results = await registry.search({ phase: 'discovery' });
        expect(results).toHaveLength(2);
        expect(results.map(w => w.name)).toEqual(expect.arrayContaining(['prd', 'audit']));
      });

      it('should search by track only', async () => {
        const results = await registry.search({ track: 'enterprise' });
        expect(results).toHaveLength(3);
        expect(results.map(w => w.name)).toEqual(expect.arrayContaining(['prd', 'audit', 'gdpr-check']));
      });

      it('should search by module only', async () => {
        const results = await registry.search({ module: 'bmm' });
        expect(results).toHaveLength(2);
        expect(results.map(w => w.name)).toEqual(expect.arrayContaining(['prd', 'tech-spec']));
      });

      it('should search by name pattern', async () => {
        const results = await registry.search({ namePattern: /^prd/ });
        expect(results).toHaveLength(1);
        expect(results[0].name).toBe('prd');
      });

      it('should combine multiple criteria (AND)', async () => {
        const results = await registry.search({
          track: 'enterprise',
          phase: 'discovery'
        });
        expect(results).toHaveLength(2);
        expect(results.map(w => w.name)).toEqual(expect.arrayContaining(['prd', 'audit']));
      });

      it('should return empty array when no matches', async () => {
        const results = await registry.search({
          module: 'non-existent',
          track: 'method'
        });
        expect(results).toEqual([]);
      });

      it('should handle regex pattern matching', async () => {
        const results = await registry.search({
          module: 'compliance',
          namePattern: /check$/
        });
        expect(results).toHaveLength(1);
        expect(results[0].name).toBe('gdpr-check');
      });
    });

    describe('Search performance', () => {
      it('should search efficiently with phase index', async () => {
        // Register 100 workflows across 5 phases
        for (let i = 0; i < 100; i++) {
          const workflow = createMockWorkflow(
            'test',
            `workflow-${i}`,
            [`phase-${i % 5}`],
            []
          );
          registry.register(workflow);
        }

        // Search should use phase index (20 results) not getAll() (100 results)
        const startTime = Date.now();
        const results = await registry.search({ phase: 'phase-1' });
        const duration = Date.now() - startTime;

        expect(results).toHaveLength(20);
        expect(duration).toBeLessThan(50); // Should be very fast with index
      });

      it('should optimize search when both phase and track specified (track smaller)', async () => {
        // Create scenario where track index is smaller than phase index
        // 30 workflows in 'discovery' phase, but only 10 in 'method' track
        for (let i = 0; i < 30; i++) {
          const tracks = i < 10 ? ['method'] : ['enterprise'];
          const workflow = createMockWorkflow(
            'test',
            `workflow-${i}`,
            ['discovery'],
            tracks
          );
          registry.register(workflow);
        }

        // Search with both phase and track
        // Should start with track index (10) not phase index (30)
        const results = await registry.search({ phase: 'discovery', track: 'method' });

        // Should return intersection: workflows in both 'discovery' AND 'method'
        expect(results).toHaveLength(10);
        results.forEach(w => {
          expect(w.yaml.phases?.[0]?.name).toBe('discovery');
          expect(w.yaml.metadata?.tracks).toContain('method');
        });
      });

      it('should optimize search when both phase and track specified (phase smaller)', async () => {
        // Create scenario where phase index is smaller than track index
        // 10 workflows in 'implementation' phase, but 30 in 'method' track
        for (let i = 0; i < 30; i++) {
          const phases = i < 10 ? ['implementation'] : ['discovery'];
          const workflow = createMockWorkflow(
            'test',
            `workflow-${i}`,
            [phases[0]],
            ['method']
          );
          registry.register(workflow);
        }

        // Search with both phase and track
        // Should start with phase index (10) not track index (30)
        const results = await registry.search({ phase: 'implementation', track: 'method' });

        // Should return intersection: workflows in both 'implementation' AND 'method'
        expect(results).toHaveLength(10);
        results.forEach(w => {
          expect(w.yaml.phases?.[0]?.name).toBe('implementation');
          expect(w.yaml.metadata?.tracks).toContain('method');
        });
      });
    });

    describe('clear()', () => {
      it('should clear all indexes when clearing workflows', async () => {
        registry.register(createMockWorkflow('bmm', 'prd', ['discovery'], ['method']));
        expect(await registry.getByPhase('discovery')).toHaveLength(1);
        expect(await registry.getByTrack('method')).toHaveLength(1);

        registry.clear();

        expect(await registry.getByPhase('discovery')).toHaveLength(0);
        expect(await registry.getByTrack('method')).toHaveLength(0);
        expect(await registry.getAll()).toHaveLength(0);
      });

      it('should support re-registration after clear', async () => {
        // Register workflow
        const workflow = createMockWorkflow('bmm', 'prd', ['discovery'], ['method']);
        registry.register(workflow);
        expect(await registry.getByTrack('method')).toHaveLength(1);
        expect(await registry.get('bmm', 'prd')).toBeDefined();

        // Clear registry
        registry.clear();
        expect(await registry.getByTrack('method')).toHaveLength(0);
        expect(await registry.get('bmm', 'prd')).toBeUndefined();

        // Re-register same workflow (should work correctly)
        registry.register(workflow);
        expect(await registry.getByTrack('method')).toHaveLength(1);
        expect(await registry.get('bmm', 'prd')).toBeDefined();

        // Verify indexes rebuilt correctly
        const trackWorkflows = await registry.getByTrack('method');
        expect(trackWorkflows).toHaveLength(1);
        expect(trackWorkflows[0].name).toBe('prd');
      });
    });

    describe('WorkflowRegistry validation', () => {
      it('should throw SchemaError for invalid phase name', async () => {
        const baseWorkflow = createMockWorkflow('test', 'invalid', [], []);
        const invalidWorkflow = {
          ...baseWorkflow,
          yaml: {
            ...baseWorkflow.yaml,
            phases: [{ name: null as any, steps: [] }]
          }
        };

        expect(() => registry.register(invalidWorkflow as any)).toThrow('Invalid phase name');
      });

      it('should throw SchemaError for non-array tracks', async () => {
        const baseWorkflow = createMockWorkflow('test', 'invalid', [], []);
        const invalidWorkflow = {
          ...baseWorkflow,
          yaml: {
            ...baseWorkflow.yaml,
            metadata: { tracks: 'not-an-array' as any }
          }
        };

        expect(() => registry.register(invalidWorkflow as any)).toThrow('Tracks must be an array');
      });

      it('should throw SchemaError for non-string track', async () => {
        const baseWorkflow = createMockWorkflow('test', 'invalid', [], []);
        const invalidWorkflow = {
          ...baseWorkflow,
          yaml: {
            ...baseWorkflow.yaml,
            metadata: { ...baseWorkflow.yaml.metadata, tracks: [123, 'valid'] as any }
          }
        };

        expect(() => registry.register(invalidWorkflow as any)).toThrow('Track must be a string');
      });
    });

    describe('BMADAdapter workflow helper methods', () => {
      beforeEach(async () => {
        // Mock filesystem for initialization
        (fs.access as jest.Mock).mockResolvedValue(undefined);
        (fs.readdir as jest.Mock).mockResolvedValue([]);
        await adapter.initialize();
      });

      it('should expose getWorkflowsForTrack()', async () => {
        const workflows = await adapter.getWorkflowsForTrack('method');
        expect(Array.isArray(workflows)).toBe(true);
      });

      it('should expose getWorkflowsForPhase()', async () => {
        const workflows = await adapter.getWorkflowsForPhase('discovery');
        expect(Array.isArray(workflows)).toBe(true);
      });

      it('should expose searchWorkflows()', async () => {
        const workflows = await adapter.searchWorkflows({
          track: 'method',
          module: 'bmm'
        });
        expect(Array.isArray(workflows)).toBe(true);
      });
    });
  });
});
