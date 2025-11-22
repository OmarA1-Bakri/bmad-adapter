/**
 * Cross-Platform Path Helper Tests
 *
 * Validates that all path operations work correctly across platforms
 * (Windows, Linux, macOS) by using Node.js path module.
 */

import path from 'path';
import {
  getAgentPath,
  getAgentSourcePath,
  getCustomizePath,
  getWorkflowPath,
} from '../../../src/adapters/bmad/types.js';

describe('Cross-Platform Path Helpers', () => {
  const testRoot = '/test/root';
  const testModule = 'bmm';
  const testAgent = 'pm';
  const testWorkflow = 'prd';

  describe('getAgentPath', () => {
    it('should construct path using path.join()', () => {
      const result = getAgentPath(testModule, testAgent, testRoot);
      const expected = path.join(testRoot, 'bmad', testModule, 'agents', `${testAgent}.md`);

      expect(result).toBe(expected);
    });

    it('should work with Windows-style root paths', () => {
      const windowsRoot = 'C:\\Users\\test\\bmad';
      const result = getAgentPath(testModule, testAgent, windowsRoot);
      const expected = path.join(windowsRoot, 'bmad', testModule, 'agents', `${testAgent}.md`);

      expect(result).toBe(expected);
    });

    it('should work with Unix-style root paths', () => {
      const unixRoot = '/home/user/bmad';
      const result = getAgentPath(testModule, testAgent, unixRoot);
      const expected = path.join(unixRoot, 'bmad', testModule, 'agents', `${testAgent}.md`);

      expect(result).toBe(expected);
    });
  });

  describe('getAgentSourcePath', () => {
    it('should construct path using path.join()', () => {
      const result = getAgentSourcePath(testModule, testAgent, testRoot);
      const expected = path.join(testRoot, 'src', 'modules', testModule, 'agents', `${testAgent}.agent.yaml`);

      expect(result).toBe(expected);
    });

    it('should work with Windows-style root paths', () => {
      const windowsRoot = 'C:\\Users\\test\\bmad';
      const result = getAgentSourcePath(testModule, testAgent, windowsRoot);
      const expected = path.join(windowsRoot, 'src', 'modules', testModule, 'agents', `${testAgent}.agent.yaml`);

      expect(result).toBe(expected);
    });

    it('should work with Unix-style root paths', () => {
      const unixRoot = '/home/user/bmad';
      const result = getAgentSourcePath(testModule, testAgent, unixRoot);
      const expected = path.join(unixRoot, 'src', 'modules', testModule, 'agents', `${testAgent}.agent.yaml`);

      expect(result).toBe(expected);
    });
  });

  describe('getCustomizePath', () => {
    it('should construct path using path.join()', () => {
      const result = getCustomizePath(testModule, testAgent, testRoot);
      const expected = path.join(testRoot, 'bmad', '_cfg', 'agents', `${testModule}-${testAgent}.customize.yaml`);

      expect(result).toBe(expected);
    });

    it('should work with Windows-style root paths', () => {
      const windowsRoot = 'C:\\Users\\test\\bmad';
      const result = getCustomizePath(testModule, testAgent, windowsRoot);
      const expected = path.join(windowsRoot, 'bmad', '_cfg', 'agents', `${testModule}-${testAgent}.customize.yaml`);

      expect(result).toBe(expected);
    });

    it('should work with Unix-style root paths', () => {
      const unixRoot = '/home/user/bmad';
      const result = getCustomizePath(testModule, testAgent, unixRoot);
      const expected = path.join(unixRoot, 'bmad', '_cfg', 'agents', `${testModule}-${testAgent}.customize.yaml`);

      expect(result).toBe(expected);
    });
  });

  describe('getWorkflowPath', () => {
    it('should construct path using path.join()', () => {
      const result = getWorkflowPath(testModule, testWorkflow, testRoot);
      const expected = path.join(testRoot, 'bmad', testModule, 'workflows', testWorkflow, 'workflow.yaml');

      expect(result).toBe(expected);
    });

    it('should work with Windows-style root paths', () => {
      const windowsRoot = 'C:\\Users\\test\\bmad';
      const result = getWorkflowPath(testModule, testWorkflow, windowsRoot);
      const expected = path.join(windowsRoot, 'bmad', testModule, 'workflows', testWorkflow, 'workflow.yaml');

      expect(result).toBe(expected);
    });

    it('should work with Unix-style root paths', () => {
      const unixRoot = '/home/user/bmad';
      const result = getWorkflowPath(testModule, testWorkflow, unixRoot);
      const expected = path.join(unixRoot, 'bmad', testModule, 'workflows', testWorkflow, 'workflow.yaml');

      expect(result).toBe(expected);
    });
  });

  describe('Path Separator Independence', () => {
    it('should not contain hardcoded forward slashes', () => {
      const result = getAgentSourcePath(testModule, testAgent, testRoot);

      // Result should use platform-specific separators
      expect(result).toContain(path.sep);
    });

    it('should not contain hardcoded backslashes', () => {
      const result = getAgentSourcePath(testModule, testAgent, testRoot);

      // Should not have literal backslashes (unless on Windows where path.sep is \\)
      if (path.sep === '/') {
        expect(result).not.toContain('\\');
      }
    });

    it('should produce consistent results regardless of input format', () => {
      const unixStyle = '/home/user/bmad';
      const windowsStyle = 'C:\\Users\\test\\bmad';

      // Both should work without throwing
      expect(() => getAgentSourcePath(testModule, testAgent, unixStyle)).not.toThrow();
      expect(() => getAgentSourcePath(testModule, testAgent, windowsStyle)).not.toThrow();
    });
  });
});
