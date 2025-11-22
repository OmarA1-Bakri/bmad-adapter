/**
 * Tests for AgentDef type structure and consistency
 *
 * Verifies that AgentDef properly extends Agent and includes all required fields
 */

import {
  AgentRegistry,
  ManifestLoader,
} from '../../../src/adapters/bmad/index';
import * as fs from 'fs/promises';
import * as path from 'path';

describe('AgentDef structure', () => {
  const fixturesPath = path.join(__dirname, '../../fixtures');
  const validAgentPath = path.join(fixturesPath, 'valid-agent.yaml');
  let loader: ManifestLoader;

  beforeEach(() => {
    loader = new ManifestLoader({ rootPath: '/fake/path' });
  });

  describe('type consistency', () => {
    it('should load agent with all Agent fields spread at top level', async () => {
      const result = await loader.loadAgent(validAgentPath);
      const agent = result.data.agent;

      // Agent fields should be at top level
      expect(agent.metadata).toBeDefined();
      expect(agent.persona).toBeDefined();
      expect(agent.menu).toBeDefined();
      expect(agent.critical_actions).toBeDefined();
      expect(agent.prompts).toBeDefined();

      // No nested .agent.agent
      expect((agent as any).agent).toBeUndefined();
    });

    it('should include metadata fields', async () => {
      const result = await loader.loadAgent(validAgentPath);
      const { metadata } = result.data.agent;

      expect(metadata.id).toBe('bmad/bmm/agents/pm.md');
      expect(metadata.title).toBe('Product Manager Agent');
      expect(metadata.name).toBe('Product Manager');
      expect(metadata.module).toBe('bmm');
    });

    it('should include persona fields', async () => {
      const result = await loader.loadAgent(validAgentPath);
      const { persona } = result.data.agent;

      expect(persona.role).toBe('Product Manager');
      expect(persona.identity).toBeDefined();
      expect(persona.communication_style).toBeDefined();
      expect(persona.principles).toBeDefined();
      expect(Array.isArray(persona.principles)).toBe(true);
    });

    it('should parse menu items with kind discriminator', async () => {
      const result = await loader.loadAgent(validAgentPath);
      const { menu } = result.data.agent;

      expect(menu).toBeDefined();
      expect(Array.isArray(menu)).toBe(true);
      expect(menu!.length).toBeGreaterThan(0);

      // All menu items should have kind field
      menu!.forEach((item) => {
        expect(item.kind).toBeDefined();
        expect(['workflow', 'exec', 'action', 'validate-workflow']).toContain(item.kind);
      });
    });

    it('should include critical_actions array', async () => {
      const result = await loader.loadAgent(validAgentPath);
      const { critical_actions } = result.data.agent;

      expect(critical_actions).toBeDefined();
      expect(Array.isArray(critical_actions)).toBe(true);
      expect(critical_actions!.length).toBeGreaterThan(0);

      // All items should be strings
      critical_actions!.forEach((action) => {
        expect(typeof action).toBe('string');
      });
    });

    it('should include prompts array with id field', async () => {
      const result = await loader.loadAgent(validAgentPath);
      const { prompts } = result.data.agent;

      expect(prompts).toBeDefined();
      expect(Array.isArray(prompts)).toBe(true);

      if (prompts && prompts.length > 0) {
        prompts.forEach((prompt) => {
          expect(prompt.id).toBeDefined();
          expect(typeof prompt.id).toBe('string');
          expect(prompt.content).toBeDefined();
        });
      }
    });
  });

  describe('AgentRegistry integration', () => {
    let registry: AgentRegistry;
    let tempDir: string;

    beforeEach(async () => {
      // Create temp directory structure for testing (must match BMAD structure)
      tempDir = path.join(__dirname, '../../temp-test-' + Date.now());
      await fs.mkdir(tempDir, { recursive: true });
      await fs.mkdir(path.join(tempDir, 'src/modules/bmm/agents'), { recursive: true });

      // Copy valid agent to temp location
      const agentContent = await fs.readFile(validAgentPath, 'utf-8');
      await fs.writeFile(path.join(tempDir, 'src/modules/bmm/agents/pm.agent.yaml'), agentContent);

      registry = new AgentRegistry({ rootPath: tempDir });
    });

    afterEach(async () => {
      // Clean up temp directory
      await fs.rm(tempDir, { recursive: true, force: true });
    });

    it('should create AgentDef with loadedAt timestamp', async () => {
      const before = new Date();
      const agentDef = await registry.registerAgent('bmm', 'pm');
      const after = new Date();

      expect(agentDef.loadedAt).toBeDefined();
      expect(agentDef.loadedAt).toBeInstanceOf(Date);
      expect(agentDef.loadedAt.getTime()).toBeGreaterThanOrEqual(before.getTime());
      expect(agentDef.loadedAt.getTime()).toBeLessThanOrEqual(after.getTime());
    });

    it('should create AgentDef with sourcePath', async () => {
      const agentDef = await registry.registerAgent('bmm', 'pm');

      expect(agentDef.sourcePath).toBeDefined();
      expect(agentDef.sourcePath).toContain('bmm/agents/pm.agent.yaml');
    });

    it('should create AgentDef with compiledPath', async () => {
      const agentDef = await registry.registerAgent('bmm', 'pm');

      expect(agentDef.compiledPath).toBeDefined();
      expect(agentDef.compiledPath).toContain('agent.md');
      expect(agentDef.compiledPath).toBe(
        agentDef.sourcePath.replace(/agent\.yaml$/, 'agent.md')
      );
    });

    it('should create AgentDef with customized=false by default', async () => {
      const agentDef = await registry.registerAgent('bmm', 'pm');

      expect(agentDef.customized).toBe(false);
      expect(agentDef.customizePath).toBeUndefined();
    });

    it('should spread all Agent fields at top level', async () => {
      const agentDef = await registry.registerAgent('bmm', 'pm');

      // Check that Agent interface fields are at top level
      expect(agentDef.metadata).toBeDefined();
      expect(agentDef.persona).toBeDefined();
      expect(agentDef.menu).toBeDefined();
      expect(agentDef.critical_actions).toBeDefined();
      expect(agentDef.prompts).toBeDefined();

      // Check that there's no nested agent.agent
      expect((agentDef as any).agent).toBeUndefined();
    });
  });
});
