/**
 * Tests for customization merge logic in AgentRegistry
 *
 * Verifies BMAD-compliant merge behavior:
 * - name: Replace
 * - persona: Deep merge (field-by-field with fallback)
 * - menu: Replace on duplicate trigger, append new
 * - critical_actions: Append (no duplicates)
 * - prompts: Append (no duplicates by id)
 */

import { AgentRegistry } from '../../../src/adapters/bmad/index';
import * as fs from 'fs/promises';
import * as path from 'path';

describe('Customization merge behavior', () => {
  const fixturesPath = path.join(__dirname, '../../fixtures');
  let tempDir: string;
  let registry: AgentRegistry;

  beforeEach(async () => {
    // Create temp directory structure (must match BMAD structure)
    tempDir = path.join(__dirname, '../../temp-merge-' + Date.now());
    await fs.mkdir(tempDir, { recursive: true });
    await fs.mkdir(path.join(tempDir, 'src/modules/bmm/agents'), { recursive: true });
    await fs.mkdir(path.join(tempDir, 'bmad/_cfg/agents'), { recursive: true });

    // Copy base agent
    const agentContent = await fs.readFile(
      path.join(fixturesPath, 'valid-agent.yaml'),
      'utf-8'
    );
    await fs.writeFile(path.join(tempDir, 'src/modules/bmm/agents/pm.agent.yaml'), agentContent);

    registry = new AgentRegistry({ rootPath: tempDir });
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  describe('name replacement', () => {
    it('should replace name when customize provides one', async () => {
      const customizeContent = `
agent:
  metadata:
    name: Custom PM
`;
      await fs.writeFile(
        path.join(tempDir, 'bmad/_cfg/agents/bmm-pm.customize.yaml'),
        customizeContent
      );

      const agentDef = await registry.registerAgent('bmm', 'pm');

      expect(agentDef.metadata.name).toBe('Custom PM');
      expect(agentDef.customized).toBe(true);
      expect(agentDef.customizePath).toBeDefined();
    });

    it('should keep base name when customize provides empty string', async () => {
      const customizeContent = `
agent:
  metadata:
    name: ""
`;
      await fs.writeFile(
        path.join(tempDir, 'bmad/_cfg/agents/bmm-pm.customize.yaml'),
        customizeContent
      );

      const agentDef = await registry.registerAgent('bmm', 'pm');

      expect(agentDef.metadata.name).toBe('Product Manager');
    });

    it('should keep base name when customize does not provide name', async () => {
      const customizeContent = `
persona:
  role: Senior PM
`;
      await fs.writeFile(
        path.join(tempDir, 'bmad/_cfg/agents/bmm-pm.customize.yaml'),
        customizeContent
      );

      const agentDef = await registry.registerAgent('bmm', 'pm');

      expect(agentDef.metadata.name).toBe('Product Manager');
    });
  });

  describe('persona deep merge', () => {
    it('should merge persona fields individually', async () => {
      const customizeContent = `
persona:
  role: Senior Product Manager
  communication_style: Collaborative and empathetic
`;
      await fs.writeFile(
        path.join(tempDir, 'bmad/_cfg/agents/bmm-pm.customize.yaml'),
        customizeContent
      );

      const agentDef = await registry.registerAgent('bmm', 'pm');

      // Customized fields
      expect(agentDef.persona.role).toBe('Senior Product Manager');
      expect(agentDef.persona.communication_style).toBe('Collaborative and empathetic');

      // Base fields preserved
      expect(agentDef.persona.identity).toBe('Strategic product leader with user-centric focus');
      expect(agentDef.persona.principles).toEqual([
        'Users first, always',
        'Data informs, intuition guides',
        'Ship iteratively, learn continuously',
      ]);
    });

    it('should override only specified persona fields', async () => {
      const customizeContent = `
persona:
  role: Lead PM
`;
      await fs.writeFile(
        path.join(tempDir, 'bmad/_cfg/agents/bmm-pm.customize.yaml'),
        customizeContent
      );

      const agentDef = await registry.registerAgent('bmm', 'pm');

      expect(agentDef.persona.role).toBe('Lead PM');
      expect(agentDef.persona.identity).toBe('Strategic product leader with user-centric focus');
      expect(agentDef.persona.communication_style).toBe(
        'Clear, data-driven, focused on outcomes'
      );
    });

    it('should handle complete persona replacement', async () => {
      const customizeContent = `
persona:
  role: Custom Role
  identity: Custom Identity
  communication_style: Custom Style
  principles:
    - Custom principle 1
    - Custom principle 2
`;
      await fs.writeFile(
        path.join(tempDir, 'bmad/_cfg/agents/bmm-pm.customize.yaml'),
        customizeContent
      );

      const agentDef = await registry.registerAgent('bmm', 'pm');

      expect(agentDef.persona.role).toBe('Custom Role');
      expect(agentDef.persona.identity).toBe('Custom Identity');
      expect(agentDef.persona.communication_style).toBe('Custom Style');
      expect(agentDef.persona.principles).toEqual(['Custom principle 1', 'Custom principle 2']);
    });
  });

  describe('menu duplicate handling', () => {
    it('should replace menu item with same trigger', async () => {
      const customizeContent = `
menu:
  - trigger: /prd
    label: Custom PRD
    workflow: custom-prd
`;
      await fs.writeFile(
        path.join(tempDir, 'bmad/_cfg/agents/bmm-pm.customize.yaml'),
        customizeContent
      );

      const agentDef = await registry.registerAgent('bmm', 'pm');

      const prdItem = agentDef.menu!.find((item) => item.trigger === '/prd');
      expect(prdItem).toBeDefined();
      if (prdItem) {
        expect(prdItem.description).toBe('Custom PRD');
        if (prdItem.kind === 'workflow') {
          expect(prdItem.workflow).toBe('custom-prd');
        }
      }

      // Should not have duplicate /prd triggers
      const prdItems = agentDef.menu!.filter((item) => item.trigger === '/prd');
      expect(prdItems.length).toBe(1);
    });

    it('should append new menu items', async () => {
      const customizeContent = `
menu:
  - trigger: /roadmap
    label: Create roadmap
    workflow: roadmap
`;
      await fs.writeFile(
        path.join(tempDir, 'bmad/_cfg/agents/bmm-pm.customize.yaml'),
        customizeContent
      );

      const agentDef = await registry.registerAgent('bmm', 'pm');

      const roadmapItem = agentDef.menu!.find((item) => item.trigger === '/roadmap');
      expect(roadmapItem).toBeDefined();
      expect(roadmapItem!.description).toBe('Create roadmap');

      // Base items should still exist
      expect(agentDef.menu!.find((item) => item.trigger === '/prd')).toBeDefined();
      expect(agentDef.menu!.find((item) => item.trigger === '/plan')).toBeDefined();
    });

    it('should handle both replacement and append', async () => {
      const customizeContent = `
menu:
  - trigger: /prd
    label: Custom PRD
    workflow: custom-prd
  - trigger: /roadmap
    label: Create roadmap
    workflow: roadmap
`;
      await fs.writeFile(
        path.join(tempDir, 'bmad/_cfg/agents/bmm-pm.customize.yaml'),
        customizeContent
      );

      const agentDef = await registry.registerAgent('bmm', 'pm');

      // Replaced item
      const prdItem = agentDef.menu!.find((item) => item.trigger === '/prd');
      expect(prdItem!.description).toBe('Custom PRD');

      // New item
      const roadmapItem = agentDef.menu!.find((item) => item.trigger === '/roadmap');
      expect(roadmapItem).toBeDefined();

      // No duplicates
      const triggers = agentDef.menu!.map((item) => item.trigger);
      const uniqueTriggers = new Set(triggers);
      expect(triggers.length).toBe(uniqueTriggers.size);
    });
  });

  describe('critical_actions deduplication', () => {
    it('should append new critical_actions', async () => {
      const customizeContent = `
critical_actions:
  - Review competitive landscape
`;
      await fs.writeFile(
        path.join(tempDir, 'bmad/_cfg/agents/bmm-pm.customize.yaml'),
        customizeContent
      );

      const agentDef = await registry.registerAgent('bmm', 'pm');

      expect(agentDef.critical_actions).toContain('Review competitive landscape');

      // Base actions preserved
      expect(agentDef.critical_actions).toContain(
        'Define success metrics before implementation'
      );
    });

    it('should not duplicate existing critical_actions', async () => {
      const customizeContent = `
critical_actions:
  - Define success metrics before implementation
  - Review competitive landscape
`;
      await fs.writeFile(
        path.join(tempDir, 'bmad/_cfg/agents/bmm-pm.customize.yaml'),
        customizeContent
      );

      const agentDef = await registry.registerAgent('bmm', 'pm');

      const occurrences = agentDef.critical_actions!.filter(
        (action) => action === 'Define success metrics before implementation'
      );
      expect(occurrences.length).toBe(1);

      expect(agentDef.critical_actions).toContain('Review competitive landscape');
    });

    it('should handle empty critical_actions in customize', async () => {
      const customizeContent = `
critical_actions: []
`;
      await fs.writeFile(
        path.join(tempDir, 'bmad/_cfg/agents/bmm-pm.customize.yaml'),
        customizeContent
      );

      const agentDef = await registry.registerAgent('bmm', 'pm');

      // Base actions preserved
      expect(agentDef.critical_actions!.length).toBeGreaterThan(0);
    });
  });

  describe('prompts deduplication', () => {
    it('should append new prompts', async () => {
      const customizeContent = `
prompts:
  - id: custom_template
    text: Custom prompt template
    context: custom_context
`;
      await fs.writeFile(
        path.join(tempDir, 'bmad/_cfg/agents/bmm-pm.customize.yaml'),
        customizeContent
      );

      const agentDef = await registry.registerAgent('bmm', 'pm');

      expect(agentDef.prompts!.find((p) => p.id === 'custom_template')).toBeDefined();

      // Base prompts preserved
      expect(agentDef.prompts!.find((p) => p.id === 'prd_template')).toBeDefined();
    });

    it('should not duplicate prompts with same id', async () => {
      const customizeContent = `
prompts:
  - id: prd_template
    text: Custom PRD text
    context: custom_context
`;
      await fs.writeFile(
        path.join(tempDir, 'bmad/_cfg/agents/bmm-pm.customize.yaml'),
        customizeContent
      );

      const agentDef = await registry.registerAgent('bmm', 'pm');

      const prdPrompts = agentDef.prompts!.filter((p) => p.id === 'prd_template');
      expect(prdPrompts.length).toBe(1);

      // Should keep base prompt (not merge)
      expect(prdPrompts[0].content).toBe('Generate PRD following template');
    });

    it('should handle empty prompts in customize', async () => {
      const customizeContent = `
prompts: []
`;
      await fs.writeFile(
        path.join(tempDir, 'bmad/_cfg/agents/bmm-pm.customize.yaml'),
        customizeContent
      );

      const agentDef = await registry.registerAgent('bmm', 'pm');

      // Base prompts preserved
      expect(agentDef.prompts!.length).toBeGreaterThan(0);
    });
  });

  describe('complex merge scenarios', () => {
    it('should apply all merge behaviors together', async () => {
      const customizeContent = `
agent:
  metadata:
    name: Customized PM

persona:
  role: Senior Product Manager
  communication_style: Collaborative

menu:
  - trigger: /prd
    label: Custom PRD
    workflow: custom-prd
  - trigger: /roadmap
    label: Roadmap
    workflow: roadmap

critical_actions:
  - Review competitive landscape
  - Define success metrics before implementation

prompts:
  - id: custom_prompt
    text: Custom prompt
    context: custom
`;
      await fs.writeFile(
        path.join(tempDir, 'bmad/_cfg/agents/bmm-pm.customize.yaml'),
        customizeContent
      );

      const agentDef = await registry.registerAgent('bmm', 'pm');

      // Name replaced
      expect(agentDef.metadata.name).toBe('Customized PM');

      // Persona deep merged
      expect(agentDef.persona.role).toBe('Senior Product Manager');
      expect(agentDef.persona.identity).toBe('Strategic product leader with user-centric focus');

      // Menu: /prd replaced, /roadmap added
      expect(agentDef.menu!.find((i) => i.trigger === '/prd')!.description).toBe('Custom PRD');
      expect(agentDef.menu!.find((i) => i.trigger === '/roadmap')).toBeDefined();

      // critical_actions: no duplicates
      const metrics = agentDef.critical_actions!.filter(
        (a) => a === 'Define success metrics before implementation'
      );
      expect(metrics.length).toBe(1);
      expect(agentDef.critical_actions).toContain('Review competitive landscape');

      // prompts: new added, base preserved
      expect(agentDef.prompts!.find((p) => p.id === 'custom_prompt')).toBeDefined();
      expect(agentDef.prompts!.find((p) => p.id === 'prd_template')).toBeDefined();
    });

    it('should handle customization with no agent metadata', async () => {
      const customizeContent = `
persona:
  role: Custom Role
`;
      await fs.writeFile(
        path.join(tempDir, 'bmad/_cfg/agents/bmm-pm.customize.yaml'),
        customizeContent
      );

      const agentDef = await registry.registerAgent('bmm', 'pm');

      // Base name preserved
      expect(agentDef.metadata.name).toBe('Product Manager');
      // Persona updated
      expect(agentDef.persona.role).toBe('Custom Role');
    });

    it('should set customized flag and path', async () => {
      const customizeContent = `
persona:
  role: Custom
`;
      await fs.writeFile(
        path.join(tempDir, 'bmad/_cfg/agents/bmm-pm.customize.yaml'),
        customizeContent
      );

      const agentDef = await registry.registerAgent('bmm', 'pm');

      expect(agentDef.customized).toBe(true);
      expect(agentDef.customizePath).toContain('pm.customize.yaml');
    });

    it('should not set customized when customize file missing', async () => {
      const agentDef = await registry.registerAgent('bmm', 'pm');

      expect(agentDef.customized).toBe(false);
      expect(agentDef.customizePath).toBeUndefined();
    });
  });
});
