/**
 * Tests for parseMenuItem() helper function
 *
 * This is the highest priority test suite as parseMenuItem is critical
 * for converting BMAD YAML menu items into TypeScript discriminated unions.
 */

import { parseMenuItem, SchemaError } from '../../../src/adapters/bmad/index';

describe('parseMenuItem', () => {
  describe('kind inference from handlers', () => {
    it('should infer kind=workflow when workflow handler present', () => {
      const raw = {
        trigger: '/prd',
        label: 'Create PRD',
        workflow: 'prd',
      };

      const result = parseMenuItem(raw);

      expect(result.kind).toBe('workflow');
      expect(result.trigger).toBe('/prd');
      expect(result.description).toBe('Create PRD');
      if (result.kind === 'workflow') {
        expect(result.workflow).toBe('prd');
      }
    });

    it('should infer kind=exec when exec handler present', () => {
      const raw = {
        trigger: '/build',
        label: 'Run build',
        exec: 'npm run build',
      };

      const result = parseMenuItem(raw);

      expect(result.kind).toBe('exec');
      expect(result.trigger).toBe('/build');
      expect(result.description).toBe('Run build');
      if (result.kind === 'exec') {
        expect(result.exec).toBe('npm run build');
      }
    });

    it('should infer kind=action when action handler present', () => {
      const raw = {
        trigger: '/validate',
        label: 'Validate spec',
        action: 'validate_spec',
      };

      const result = parseMenuItem(raw);

      expect(result.kind).toBe('action');
      expect(result.trigger).toBe('/validate');
      expect(result.description).toBe('Validate spec');
      if (result.kind === 'action') {
        expect(result.action).toBe('validate_spec');
      }
    });

    it('should infer kind=validate-workflow when validate-workflow handler present', () => {
      const raw = {
        trigger: '/check',
        label: 'Check workflow',
        'validate-workflow': 'prd',
      };

      const result = parseMenuItem(raw);

      expect(result.kind).toBe('validate-workflow');
      expect(result.trigger).toBe('/check');
      expect(result.description).toBe('Check workflow');
      if (result.kind === 'validate-workflow') {
        expect(result.validateWorkflow).toBe('prd');
      }
    });

    it('should include optional workflow field in validate-workflow items', () => {
      const raw = {
        trigger: '/check',
        label: 'Check',
        'validate-workflow': 'prd',
        workflow: 'custom-prd',
      };

      const result = parseMenuItem(raw);

      expect(result.kind).toBe('validate-workflow');
      if (result.kind === 'validate-workflow') {
        expect(result.validateWorkflow).toBe('prd');
        expect(result.workflow).toBe('custom-prd');
      }
    });
  });

  describe('label vs description handling', () => {
    it('should use description field if present', () => {
      const raw = {
        trigger: '/test',
        description: 'From description',
        label: 'From label',
        workflow: 'test',
      };

      const result = parseMenuItem(raw);

      expect(result.description).toBe('From description');
    });

    it('should fallback to label if description not present', () => {
      const raw = {
        trigger: '/test',
        label: 'From label',
        workflow: 'test',
      };

      const result = parseMenuItem(raw);

      expect(result.description).toBe('From label');
    });

    it('should fallback to trigger if neither description nor label present', () => {
      const raw = {
        trigger: '/test',
        workflow: 'test',
      };

      const result = parseMenuItem(raw);

      expect(result.description).toBe('/test');
    });

    it('should handle empty description by falling back to label', () => {
      const raw = {
        trigger: '/test',
        description: '',
        label: 'From label',
        workflow: 'test',
      };

      const result = parseMenuItem(raw);

      expect(result.description).toBe('From label');
    });
  });

  describe('optional data field', () => {
    it('should include data field when present', () => {
      const raw = {
        trigger: '/test',
        label: 'Test',
        workflow: 'test',
        data: 'extra-info',
      };

      const result = parseMenuItem(raw);

      expect(result.data).toBe('extra-info');
    });

    it('should not include data field when absent', () => {
      const raw = {
        trigger: '/test',
        label: 'Test',
        workflow: 'test',
      };

      const result = parseMenuItem(raw);

      expect(result.data).toBeUndefined();
    });
  });

  describe('validation errors', () => {
    it('should throw SchemaError when input is not an object', () => {
      expect(() => parseMenuItem('not an object')).toThrow(SchemaError);
      expect(() => parseMenuItem('not an object')).toThrow('MenuItem must be object');
    });

    it('should throw SchemaError when input is null', () => {
      expect(() => parseMenuItem(null)).toThrow(SchemaError);
      expect(() => parseMenuItem(null)).toThrow('MenuItem must be object');
    });

    it('should throw SchemaError when input is array', () => {
      expect(() => parseMenuItem([])).toThrow(SchemaError);
      expect(() => parseMenuItem([])).toThrow('MenuItem must be object');
    });

    it('should throw SchemaError when trigger is missing', () => {
      const raw = {
        label: 'Test',
        workflow: 'test',
      };

      expect(() => parseMenuItem(raw)).toThrow(SchemaError);
      expect(() => parseMenuItem(raw)).toThrow('non-empty string trigger');
    });

    it('should throw SchemaError when trigger is empty string', () => {
      const raw = {
        trigger: '',
        label: 'Test',
        workflow: 'test',
      };

      expect(() => parseMenuItem(raw)).toThrow(SchemaError);
      expect(() => parseMenuItem(raw)).toThrow('non-empty string trigger');
    });

    it('should throw SchemaError when trigger is whitespace only', () => {
      const raw = {
        trigger: '   ',
        label: 'Test',
        workflow: 'test',
      };

      expect(() => parseMenuItem(raw)).toThrow(SchemaError);
      expect(() => parseMenuItem(raw)).toThrow('non-empty string trigger');
    });

    it('should throw SchemaError when no handlers present', () => {
      const raw = {
        trigger: '/test',
        label: 'Test',
      };

      expect(() => parseMenuItem(raw)).toThrow(SchemaError);
      expect(() => parseMenuItem(raw)).toThrow('exactly one handler');
    });

    it('should throw SchemaError when multiple handlers present', () => {
      const raw = {
        trigger: '/test',
        label: 'Test',
        workflow: 'test',
        exec: 'npm test',
      };

      expect(() => parseMenuItem(raw)).toThrow(SchemaError);
      expect(() => parseMenuItem(raw)).toThrow('multiple handlers');
    });

    it('should list all handlers when multiple present', () => {
      const raw = {
        trigger: '/test',
        label: 'Test',
        workflow: 'test',
        exec: 'npm test',
        action: 'test_action',
      };

      expect(() => parseMenuItem(raw)).toThrow('workflow, exec, action');
    });
  });

  describe('real BMAD YAML examples', () => {
    it('should parse PM agent menu item', () => {
      const raw = {
        trigger: '/prd',
        label: 'Create PRD',
        workflow: 'prd',
      };

      const result = parseMenuItem(raw);

      expect(result.kind).toBe('workflow');
      expect(result.trigger).toBe('/prd');
      expect(result.description).toBe('Create PRD');
    });

    it('should parse exec menu item with complex command', () => {
      const raw = {
        trigger: '/deploy',
        label: 'Deploy to production',
        exec: 'npm run build && npm run deploy:prod',
      };

      const result = parseMenuItem(raw);

      expect(result.kind).toBe('exec');
      if (result.kind === 'exec') {
        expect(result.exec).toBe('npm run build && npm run deploy:prod');
      }
    });

    it('should parse validation menu item', () => {
      const raw = {
        trigger: '/check-prd',
        label: 'Validate PRD',
        'validate-workflow': 'prd',
      };

      const result = parseMenuItem(raw);

      expect(result.kind).toBe('validate-workflow');
      if (result.kind === 'validate-workflow') {
        expect(result.validateWorkflow).toBe('prd');
      }
    });
  });
});
