/**
 * Security Tests for Path Traversal Vulnerabilities
 *
 * Tests all path construction functions to ensure they properly validate
 * against path traversal attacks and other security vulnerabilities.
 *
 * CRITICAL: These tests verify protection against directory traversal,
 * which is a severe security vulnerability that could allow unauthorized
 * file system access.
 */

import {
  getAgentPath,
  getAgentSourcePath,
  getCustomizePath,
  getWorkflowPath,
  SecurityError,
} from '../../../src/adapters/bmad/types.js';

describe('Path Traversal Security Tests', () => {
  const testRoot = '/test/root';
  const validModule = 'bmm';
  const validAgent = 'pm';
  const validWorkflow = 'prd';

  describe('getAgentPath - Security', () => {
    it('should reject path traversal with .. in module name', () => {
      expect(() => getAgentPath('../etc', validAgent, testRoot)).toThrow(SecurityError);
      expect(() => getAgentPath('../etc', validAgent, testRoot)).toThrow(
        /Path traversal detected in module/
      );
    });

    it('should reject path traversal with .. in agent name', () => {
      expect(() => getAgentPath(validModule, '../../../etc/passwd', testRoot)).toThrow(SecurityError);
      expect(() => getAgentPath(validModule, '../../../etc/passwd', testRoot)).toThrow(
        /Path traversal detected in agentName/
      );
    });

    it('should reject path separators in module name', () => {
      expect(() => getAgentPath('bmm/evil', validAgent, testRoot)).toThrow(SecurityError);
      expect(() => getAgentPath('bmm/evil', validAgent, testRoot)).toThrow(
        /contains path separators/
      );
    });

    it('should reject path separators in agent name', () => {
      expect(() => getAgentPath(validModule, 'pm/evil', testRoot)).toThrow(SecurityError);
      expect(() => getAgentPath(validModule, 'pm/evil', testRoot)).toThrow(
        /contains path separators/
      );
    });

    it('should reject backslash path separators', () => {
      expect(() => getAgentPath('bmm\\evil', validAgent, testRoot)).toThrow(SecurityError);
      expect(() => getAgentPath(validModule, 'pm\\evil', testRoot)).toThrow(SecurityError);
    });

    it('should reject absolute paths in module name (Unix)', () => {
      expect(() => getAgentPath('/etc', validAgent, testRoot)).toThrow(SecurityError);
      expect(() => getAgentPath('/etc', validAgent, testRoot)).toThrow(/Absolute path detected/);
    });

    it('should reject absolute paths in module name (Windows)', () => {
      expect(() => getAgentPath('C:', validAgent, testRoot)).toThrow(SecurityError);
      expect(() => getAgentPath('C:\\', validAgent, testRoot)).toThrow(SecurityError);
    });

    it('should reject absolute paths in agent name', () => {
      expect(() => getAgentPath(validModule, '/etc/passwd', testRoot)).toThrow(SecurityError);
      expect(() => getAgentPath(validModule, '\\windows\\system32', testRoot)).toThrow(SecurityError);
    });

    it('should accept valid module and agent names', () => {
      expect(() => getAgentPath(validModule, validAgent, testRoot)).not.toThrow();
    });

    it('should produce paths within root directory', () => {
      const result = getAgentPath(validModule, validAgent, testRoot);
      expect(result).toContain(testRoot);
      expect(result).toMatch(/^\/test\/root\//);
    });
  });

  describe('getAgentSourcePath - Security', () => {
    it('should reject path traversal with .. in module name', () => {
      expect(() => getAgentSourcePath('../etc', validAgent, testRoot)).toThrow(SecurityError);
      expect(() => getAgentSourcePath('../etc', validAgent, testRoot)).toThrow(
        /Path traversal detected in module/
      );
    });

    it('should reject path traversal with .. in agent name', () => {
      expect(() => getAgentSourcePath(validModule, '../../passwd', testRoot)).toThrow(SecurityError);
      expect(() => getAgentSourcePath(validModule, '../../passwd', testRoot)).toThrow(
        /Path traversal detected in agentName/
      );
    });

    it('should reject path separators in components', () => {
      expect(() => getAgentSourcePath('bmm/evil', validAgent, testRoot)).toThrow(SecurityError);
      expect(() => getAgentSourcePath(validModule, 'pm/evil', testRoot)).toThrow(SecurityError);
    });

    it('should reject absolute paths', () => {
      expect(() => getAgentSourcePath('/etc', validAgent, testRoot)).toThrow(SecurityError);
      expect(() => getAgentSourcePath(validModule, '/etc/passwd', testRoot)).toThrow(SecurityError);
    });

    it('should accept valid inputs', () => {
      expect(() => getAgentSourcePath(validModule, validAgent, testRoot)).not.toThrow();
    });

    it('should produce paths within root directory', () => {
      const result = getAgentSourcePath(validModule, validAgent, testRoot);
      expect(result).toContain(testRoot);
      expect(result).toMatch(/^\/test\/root\//);
    });
  });

  describe('getCustomizePath - Security', () => {
    it('should reject path traversal with .. in module name', () => {
      expect(() => getCustomizePath('../etc', validAgent, testRoot)).toThrow(SecurityError);
      expect(() => getCustomizePath('../etc', validAgent, testRoot)).toThrow(
        /Path traversal detected in module/
      );
    });

    it('should reject path traversal with .. in agent name', () => {
      expect(() => getCustomizePath(validModule, '../passwd', testRoot)).toThrow(SecurityError);
      expect(() => getCustomizePath(validModule, '../passwd', testRoot)).toThrow(
        /Path traversal detected in agentName/
      );
    });

    it('should reject path separators in components', () => {
      expect(() => getCustomizePath('bmm/evil', validAgent, testRoot)).toThrow(SecurityError);
      expect(() => getCustomizePath(validModule, 'pm/evil', testRoot)).toThrow(SecurityError);
    });

    it('should reject absolute paths', () => {
      expect(() => getCustomizePath('/etc', validAgent, testRoot)).toThrow(SecurityError);
      expect(() => getCustomizePath(validModule, '/etc/passwd', testRoot)).toThrow(SecurityError);
    });

    it('should accept valid inputs', () => {
      expect(() => getCustomizePath(validModule, validAgent, testRoot)).not.toThrow();
    });

    it('should produce paths within root directory', () => {
      const result = getCustomizePath(validModule, validAgent, testRoot);
      expect(result).toContain(testRoot);
      expect(result).toMatch(/^\/test\/root\//);
    });
  });

  describe('getWorkflowPath - Security', () => {
    it('should reject path traversal with .. in module name', () => {
      expect(() => getWorkflowPath('../etc', validWorkflow, testRoot)).toThrow(SecurityError);
      expect(() => getWorkflowPath('../etc', validWorkflow, testRoot)).toThrow(
        /Path traversal detected in module/
      );
    });

    it('should reject path traversal with .. in workflow path', () => {
      expect(() => getWorkflowPath(validModule, '../../../etc', testRoot)).toThrow(SecurityError);
      expect(() => getWorkflowPath(validModule, '../../../etc', testRoot)).toThrow(
        /Path traversal detected in workflowPath/
      );
    });

    it('should reject path separators in components', () => {
      expect(() => getWorkflowPath('bmm/evil', validWorkflow, testRoot)).toThrow(SecurityError);
      expect(() => getWorkflowPath(validModule, 'prd/evil', testRoot)).toThrow(SecurityError);
    });

    it('should reject absolute paths', () => {
      expect(() => getWorkflowPath('/etc', validWorkflow, testRoot)).toThrow(SecurityError);
      expect(() => getWorkflowPath(validModule, '/etc/passwd', testRoot)).toThrow(SecurityError);
    });

    it('should accept valid inputs', () => {
      expect(() => getWorkflowPath(validModule, validWorkflow, testRoot)).not.toThrow();
    });

    it('should produce paths within root directory', () => {
      const result = getWorkflowPath(validModule, validWorkflow, testRoot);
      expect(result).toContain(testRoot);
      expect(result).toMatch(/^\/test\/root\//);
    });
  });

  describe('Advanced Attack Vectors', () => {
    describe('URL-encoded path traversal', () => {
      // Note: These should be rejected by the regex validation
      it('should handle URL-encoded dots (not decoded by our code)', () => {
        // Our code doesn't decode URLs, so %2e%2e will fail the kebab-case validation
        expect(() => getAgentPath(validModule, '%2e%2e/passwd', testRoot)).toThrow();
      });
    });

    describe('Unicode and special characters', () => {
      it('should reject Unicode path separators', () => {
        // U+2215 (division slash) and other Unicode separators
        const unicodeSeparator = 'pm\u2215evil';
        // Should fail kebab-case validation
        expect(() => getAgentPath(validModule, unicodeSeparator, testRoot)).toThrow();
      });
    });

    describe('Double encoding', () => {
      it('should reject double-encoded traversal attempts', () => {
        expect(() => getAgentPath(validModule, '....//passwd', testRoot)).toThrow();
      });
    });

    describe('Mixed separators', () => {
      it('should reject mixed forward and backslashes', () => {
        expect(() => getAgentPath(validModule, '..\\../passwd', testRoot)).toThrow(SecurityError);
      });
    });

    describe('Null byte injection', () => {
      it('should handle null bytes in path components', () => {
        // Null bytes might be used to truncate paths in some systems
        expect(() => getAgentPath(validModule, 'pm\x00evil', testRoot)).toThrow();
      });
    });

    describe('Relative path normalization', () => {
      it('should reject paths with embedded traversal sequences', () => {
        expect(() => getAgentPath(validModule, 'pm/../admin', testRoot)).toThrow(SecurityError);
        expect(() => getAgentPath(validModule, 'pm/./evil', testRoot)).toThrow(SecurityError);
      });
    });

    describe('Windows-specific attacks', () => {
      it('should reject Windows drive letters', () => {
        expect(() => getAgentPath('C:', validAgent, testRoot)).toThrow(SecurityError);
        expect(() => getAgentPath('D:', validAgent, testRoot)).toThrow(SecurityError);
      });

      it('should reject Windows UNC paths', () => {
        expect(() => getAgentPath(validModule, '\\\\server\\share', testRoot)).toThrow(SecurityError);
      });

      it('should reject Windows device paths', () => {
        expect(() => getAgentPath(validModule, 'CON', testRoot)).toThrow();
        expect(() => getAgentPath(validModule, 'PRN', testRoot)).toThrow();
      });
    });

    describe('Symlink-style attacks', () => {
      it('should reject paths attempting to escape via multiple traversals', () => {
        expect(() => getAgentPath(validModule, '../../../../../../../etc/passwd', testRoot)).toThrow(
          SecurityError
        );
      });
    });
  });

  describe('Boundary Cases', () => {
    it('should accept paths at the boundary of valid names', () => {
      // Valid kebab-case names
      expect(() => getAgentPath('ab', 'a', testRoot)).not.toThrow();
      expect(() => getAgentPath('bmmmm', 'very-long-agent-name', testRoot)).not.toThrow();
    });

    it('should reject empty path components', () => {
      expect(() => getAgentPath('', validAgent, testRoot)).toThrow();
      expect(() => getAgentPath(validModule, '', testRoot)).toThrow();
    });

    it('should reject whitespace-only components', () => {
      expect(() => getAgentPath('   ', validAgent, testRoot)).toThrow();
      expect(() => getAgentPath(validModule, '   ', testRoot)).toThrow();
    });

    it('should handle root path edge cases', () => {
      expect(() => getAgentPath(validModule, validAgent, '')).toThrow();
      expect(() => getAgentPath(validModule, validAgent, '   ')).toThrow();
    });
  });

  describe('SecurityError properties', () => {
    it('should throw SecurityError with correct properties', () => {
      try {
        getAgentPath('../etc', validAgent, testRoot);
        fail('Should have thrown SecurityError');
      } catch (error) {
        expect(error).toBeInstanceOf(SecurityError);
        expect((error as SecurityError).name).toBe('SecurityError');
        expect((error as SecurityError).code).toBe('SECURITY_ERROR');
        expect((error as SecurityError).field).toBe('module');
      }
    });

    it('should throw SecurityError with descriptive messages', () => {
      try {
        getAgentPath(validModule, '../passwd', testRoot);
        fail('Should have thrown SecurityError');
      } catch (error) {
        expect((error as Error).message).toMatch(/Path traversal detected/);
        expect((error as Error).message).toMatch(/agentName/);
      }
    });
  });

  describe('Valid Operations After Security Checks', () => {
    it('should construct correct paths for valid inputs', () => {
      const agentPath = getAgentPath(validModule, validAgent, testRoot);
      expect(agentPath).toBe('/test/root/bmad/bmm/agents/pm.md');

      const sourcePath = getAgentSourcePath(validModule, validAgent, testRoot);
      expect(sourcePath).toBe('/test/root/src/modules/bmm/agents/pm.agent.yaml');

      const customizePath = getCustomizePath(validModule, validAgent, testRoot);
      expect(customizePath).toBe('/test/root/bmad/_cfg/agents/bmm-pm.customize.yaml');

      const workflowPath = getWorkflowPath(validModule, validWorkflow, testRoot);
      expect(workflowPath).toBe('/test/root/bmad/bmm/workflows/prd/workflow.yaml');
    });

    it('should handle various valid module names', () => {
      expect(() => getAgentPath('ab', validAgent, testRoot)).not.toThrow();
      expect(() => getAgentPath('abc', validAgent, testRoot)).not.toThrow();
      expect(() => getAgentPath('abcde', validAgent, testRoot)).not.toThrow();
    });

    it('should handle various valid agent names', () => {
      expect(() => getAgentPath(validModule, 'a', testRoot)).not.toThrow();
      expect(() => getAgentPath(validModule, 'agent-name', testRoot)).not.toThrow();
      expect(() => getAgentPath(validModule, 'very-long-agent-name', testRoot)).not.toThrow();
    });
  });
});
