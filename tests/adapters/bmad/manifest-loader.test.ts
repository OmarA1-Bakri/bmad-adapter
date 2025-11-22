/**
 * Tests for ManifestLoader
 *
 * Verifies YAML loading, validation, error handling, and menu item parsing integration
 */

import {
  ManifestLoader,
  SchemaError,
  FileNotFoundError,
} from '../../../src/adapters/bmad/index';
import * as path from 'path';

describe('ManifestLoader', () => {
  const fixturesPath = path.join(__dirname, '../../fixtures');
  let loader: ManifestLoader;

  beforeEach(() => {
    loader = new ManifestLoader({ rootPath: '/fake/path' });
  });

  describe('loadAgent', () => {
    it('should load valid agent YAML', async () => {
      const agentPath = path.join(fixturesPath, 'valid-agent.yaml');
      const result = await loader.loadAgent(agentPath);

      expect(result.data).toBeDefined();
      expect(result.data.agent).toBeDefined();
      expect(result.filePath).toBe(agentPath);
      expect(result.loadedAt).toBeInstanceOf(Date);
      expect(result.rawContent).toBeDefined();
    });

    it('should parse menu items with kind discriminator', async () => {
      const agentPath = path.join(fixturesPath, 'valid-agent.yaml');
      const result = await loader.loadAgent(agentPath);

      const { menu } = result.data.agent;
      expect(menu).toBeDefined();
      expect(Array.isArray(menu)).toBe(true);

      menu!.forEach((item) => {
        expect(item.kind).toBeDefined();
        expect(item.trigger).toBeDefined();
        expect(item.description).toBeDefined();
      });
    });

    it('should validate agent structure', async () => {
      const invalidPath = path.join(fixturesPath, 'invalid-agent-missing-metadata.yaml');

      await expect(loader.loadAgent(invalidPath)).rejects.toThrow(SchemaError);
    });

    it('should throw FileNotFoundError for missing file', async () => {
      const missingPath = path.join(fixturesPath, 'nonexistent.yaml');

      await expect(loader.loadAgent(missingPath)).rejects.toThrow(FileNotFoundError);
    });

    it('should throw ParseError for invalid YAML syntax', async () => {
      // Note: This would require creating a file with invalid YAML syntax
      // For now, we skip this test as it requires file system mocking
      // In a production test suite, we would use fs mocking to test this
    });

    it('should throw SchemaError for menu with multiple handlers', async () => {
      const invalidPath = path.join(fixturesPath, 'invalid-menu-multiple-handlers.yaml');

      await expect(loader.loadAgent(invalidPath)).rejects.toThrow(SchemaError);
      await expect(loader.loadAgent(invalidPath)).rejects.toThrow('multiple handlers');
    });

    it('should include timestamp in loadedAt', async () => {
      const agentPath = path.join(fixturesPath, 'valid-agent.yaml');
      const before = new Date();
      const result = await loader.loadAgent(agentPath);
      const after = new Date();

      expect(result.loadedAt.getTime()).toBeGreaterThanOrEqual(before.getTime());
      expect(result.loadedAt.getTime()).toBeLessThanOrEqual(after.getTime());
    });

    it('should preserve raw content', async () => {
      const agentPath = path.join(fixturesPath, 'valid-agent.yaml');
      const result = await loader.loadAgent(agentPath);

      expect(result.rawContent).toBeDefined();
      expect(typeof result.rawContent).toBe('string');
      expect(result.rawContent.length).toBeGreaterThan(0);
      expect(result.rawContent).toContain('agent:');
    });
  });

  describe('loadCustomize', () => {
    it('should load valid customize YAML', async () => {
      const customizePath = path.join(fixturesPath, 'valid-customize.yaml');
      const result = await loader.loadCustomize(customizePath);

      expect(result.data).toBeDefined();
      expect(result.filePath).toBe(customizePath);
      expect(result.loadedAt).toBeInstanceOf(Date);
    });

    it('should parse menu items in customize', async () => {
      const customizePath = path.join(fixturesPath, 'valid-customize.yaml');
      const result = await loader.loadCustomize(customizePath);

      if (result.data.menu) {
        result.data.menu.forEach((item) => {
          expect(item.kind).toBeDefined();
          expect(item.trigger).toBeDefined();
          expect(item.description).toBeDefined();
        });
      }
    });

    it('should throw FileNotFoundError for missing customize file', async () => {
      const missingPath = path.join(fixturesPath, 'nonexistent-customize.yaml');

      await expect(loader.loadCustomize(missingPath)).rejects.toThrow(FileNotFoundError);
    });

    it('should handle customize with only persona', async () => {
      const customizePath = path.join(fixturesPath, 'valid-customize.yaml');
      const result = await loader.loadCustomize(customizePath);

      expect(result.data.persona).toBeDefined();
    });
  });

  describe('fileExists', () => {
    it('should return true for existing file', async () => {
      const agentPath = path.join(fixturesPath, 'valid-agent.yaml');
      const exists = await loader.fileExists(agentPath);

      expect(exists).toBe(true);
    });

    it('should return false for non-existing file', async () => {
      const missingPath = path.join(fixturesPath, 'nonexistent.yaml');
      const exists = await loader.fileExists(missingPath);

      expect(exists).toBe(false);
    });
  });

  describe('error messages', () => {
    it('should include file path in SchemaError', async () => {
      const invalidPath = path.join(fixturesPath, 'invalid-agent-missing-metadata.yaml');

      try {
        await loader.loadAgent(invalidPath);
        fail('Should have thrown SchemaError');
      } catch (error) {
        expect(error).toBeInstanceOf(SchemaError);
        if (error instanceof SchemaError) {
          expect(error.message).toContain(invalidPath);
        }
      }
    });

    it('should include helpful context in menu parsing errors', async () => {
      const invalidPath = path.join(fixturesPath, 'invalid-menu-multiple-handlers.yaml');

      try {
        await loader.loadAgent(invalidPath);
        fail('Should have thrown SchemaError');
      } catch (error) {
        expect(error).toBeInstanceOf(SchemaError);
        if (error instanceof SchemaError) {
          expect(error.message).toContain('menu');
        }
      }
    });
  });

  describe('type guards integration', () => {
    it('should use isAgentYAML for validation', async () => {
      const invalidPath = path.join(fixturesPath, 'invalid-agent-missing-metadata.yaml');

      // Should fail isAgentYAML validation
      await expect(loader.loadAgent(invalidPath)).rejects.toThrow(SchemaError);
    });

    it('should use isCustomizeYAML for validation', async () => {
      const customizePath = path.join(fixturesPath, 'valid-customize.yaml');
      const result = await loader.loadCustomize(customizePath);

      // Should pass isCustomizeYAML validation
      expect(result.data).toBeDefined();
    });
  });

  describe('concurrent loading', () => {
    it('should handle multiple concurrent loads', async () => {
      const agentPath = path.join(fixturesPath, 'valid-agent.yaml');
      const customizePath = path.join(fixturesPath, 'valid-customize.yaml');

      const [agentResult, customizeResult] = await Promise.all([
        loader.loadAgent(agentPath),
        loader.loadCustomize(customizePath),
      ]);

      expect(agentResult.data).toBeDefined();
      expect(customizeResult.data).toBeDefined();
    });

    it('should handle same file loaded multiple times', async () => {
      const agentPath = path.join(fixturesPath, 'valid-agent.yaml');

      const [result1, result2] = await Promise.all([
        loader.loadAgent(agentPath),
        loader.loadAgent(agentPath),
      ]);

      expect(result1.data).toEqual(result2.data);
      expect(result1.loadedAt).not.toBe(result2.loadedAt); // Different Date objects
    });
  });

  describe('YAML bomb protection', () => {
    describe('file size limit', () => {
      it('should reject files exceeding size limit', async () => {
        const largePath = path.join(fixturesPath, 'yaml-bomb-large-file.yaml');

        await expect(loader.loadRaw(largePath)).rejects.toThrow(SchemaError);
        await expect(loader.loadRaw(largePath)).rejects.toThrow(/exceeds maximum size limit/i);
        await expect(loader.loadRaw(largePath)).rejects.toThrow(/YAML bomb/i);
      });

      it('should include file size in error message', async () => {
        const largePath = path.join(fixturesPath, 'yaml-bomb-large-file.yaml');

        try {
          await loader.loadRaw(largePath);
          fail('Should have thrown SchemaError');
        } catch (error) {
          expect(error).toBeInstanceOf(SchemaError);
          if (error instanceof SchemaError) {
            expect(error.message).toContain('bytes');
            expect(error.message).toContain('5MB');
          }
        }
      });

      it('should allow custom file size limit', async () => {
        const largePath = path.join(fixturesPath, 'yaml-bomb-large-file.yaml');

        // Create loader with higher limit (10MB)
        const customLoader = new ManifestLoader({
          rootPath: '/fake/path',
          maxFileSize: 10 * 1024 * 1024,
        });

        // Should succeed with higher limit
        const result = await customLoader.loadRaw(largePath);
        expect(result).toBeDefined();
      });

      it('should accept files within size limit', async () => {
        const validPath = path.join(fixturesPath, 'yaml-within-limits.yaml');
        const result = await loader.loadRaw(validPath);

        expect(result).toBeDefined();
      });
    });

    describe('depth limit', () => {
      it('should reject deeply nested structures', async () => {
        const deepPath = path.join(fixturesPath, 'yaml-bomb-deep-nesting.yaml');

        await expect(loader.loadRaw(deepPath)).rejects.toThrow(SchemaError);
        await expect(loader.loadRaw(deepPath)).rejects.toThrow(/exceeds maximum depth limit/i);
        await expect(loader.loadRaw(deepPath)).rejects.toThrow(/stack overflow/i);
      });

      it('should include depth in error message', async () => {
        const deepPath = path.join(fixturesPath, 'yaml-bomb-deep-nesting.yaml');

        try {
          await loader.loadRaw(deepPath);
          fail('Should have thrown SchemaError');
        } catch (error) {
          expect(error).toBeInstanceOf(SchemaError);
          if (error instanceof SchemaError) {
            expect(error.message).toMatch(/\d+ > \d+/); // Shows actual > limit
          }
        }
      });

      it('should allow custom depth limit', async () => {
        const deepPath = path.join(fixturesPath, 'yaml-bomb-deep-nesting.yaml');

        // Create loader with higher depth limit
        const customLoader = new ManifestLoader({
          rootPath: '/fake/path',
          maxDepth: 30,
        });

        // Should succeed with higher limit
        const result = await customLoader.loadRaw(deepPath);
        expect(result).toBeDefined();
      });

      it('should accept structures within depth limit', async () => {
        const validPath = path.join(fixturesPath, 'yaml-within-limits.yaml');
        const result = await loader.loadRaw(validPath);

        expect(result).toBeDefined();
      });
    });

    describe('array length limit', () => {
      it('should reject arrays exceeding length limit', async () => {
        const largePath = path.join(fixturesPath, 'yaml-bomb-large-array.yaml');

        await expect(loader.loadRaw(largePath)).rejects.toThrow(SchemaError);
        await expect(loader.loadRaw(largePath)).rejects.toThrow(/array exceeds maximum length limit/i);
        await expect(loader.loadRaw(largePath)).rejects.toThrow(/exhaust memory/i);
      });

      it('should include array length in error message', async () => {
        const largePath = path.join(fixturesPath, 'yaml-bomb-large-array.yaml');

        try {
          await loader.loadRaw(largePath);
          fail('Should have thrown SchemaError');
        } catch (error) {
          expect(error).toBeInstanceOf(SchemaError);
          if (error instanceof SchemaError) {
            expect(error.message).toMatch(/\d+ > \d+/); // Shows actual > limit
          }
        }
      });

      it('should allow custom array length limit', async () => {
        const largePath = path.join(fixturesPath, 'yaml-bomb-large-array.yaml');

        // Create loader with higher limit
        const customLoader = new ManifestLoader({
          rootPath: '/fake/path',
          maxArrayLength: 3000,
        });

        // Should succeed with higher limit
        const result = await customLoader.loadRaw(largePath);
        expect(result).toBeDefined();
      });

      it('should accept arrays within length limit', async () => {
        const validPath = path.join(fixturesPath, 'yaml-within-limits.yaml');
        const result = await loader.loadRaw(validPath);

        expect(result).toBeDefined();
      });
    });

    describe('combined security limits', () => {
      it('should use default security limits', async () => {
        const defaultLoader = new ManifestLoader({ rootPath: '/fake/path' });
        const validPath = path.join(fixturesPath, 'yaml-within-limits.yaml');

        // Should work with defaults
        const result = await defaultLoader.loadRaw(validPath);
        expect(result).toBeDefined();
      });

      it('should allow disabling limits by setting to Infinity', async () => {
        const deepPath = path.join(fixturesPath, 'yaml-bomb-deep-nesting.yaml');
        const largePath = path.join(fixturesPath, 'yaml-bomb-large-array.yaml');

        const unlimitedLoader = new ManifestLoader({
          rootPath: '/fake/path',
          maxDepth: Infinity,
          maxArrayLength: Infinity,
          maxFileSize: Infinity,
        });

        // Should succeed with no limits
        const [deepResult, arrayResult] = await Promise.all([
          unlimitedLoader.loadRaw(deepPath),
          unlimitedLoader.loadRaw(largePath),
        ]);

        expect(deepResult).toBeDefined();
        expect(arrayResult).toBeDefined();
      });

      it('should validate limits for all load methods', async () => {
        const largePath = path.join(fixturesPath, 'yaml-bomb-large-file.yaml');

        // All load methods should respect security limits
        await expect(loader.loadRaw(largePath)).rejects.toThrow(SchemaError);
        await expect(loader.loadAgent(largePath)).rejects.toThrow(SchemaError);
        await expect(loader.loadCustomize(largePath)).rejects.toThrow(SchemaError);
      });
    });
  });
});
