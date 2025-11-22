/**
 * Tests for NotImplementedError class
 *
 * Verifies that stub methods throw proper errors with helpful messages
 */

import { NotImplementedError, BMADAdapter } from '../../../src/adapters/bmad/index';

describe('NotImplementedError', () => {
  it('should be instance of Error', () => {
    const error = new NotImplementedError('testMethod');
    expect(error).toBeInstanceOf(Error);
  });

  it('should have correct name property', () => {
    const error = new NotImplementedError('testMethod');
    expect(error.name).toBe('NotImplementedError');
  });

  it('should have code NOT_IMPLEMENTED', () => {
    const error = new NotImplementedError('testMethod');
    expect(error.code).toBe('NOT_IMPLEMENTED');
  });

  it('should include method name in message', () => {
    const error = new NotImplementedError('initialize');
    expect(error.message).toContain('initialize');
    expect(error.message).toContain('not implemented');
  });

  it('should include reason in message when provided', () => {
    const error = new NotImplementedError('planExecution', 'Requires workflow loading');
    expect(error.message).toContain('Requires workflow loading');
  });

  it('should include reference in message when provided', () => {
    const error = new NotImplementedError(
      'executeWorkflow',
      'Phase 3 scope',
      'IMPLEMENTATION_PLAN.md Phase 3'
    );
    expect(error.message).toContain('IMPLEMENTATION_PLAN.md Phase 3');
  });

  it('should have proper error properties', () => {
    const error = new NotImplementedError('testMethod', 'test reason', 'test reference');
    expect(error.method).toBe('testMethod');
    expect(error.reason).toBe('test reason');
    expect(error.reference).toBe('test reference');
  });

  it('should have stack trace', () => {
    const error = new NotImplementedError('testMethod');
    expect(error.stack).toBeDefined();
    expect(typeof error.stack).toBe('string');
  });
});

describe('BMADAdapter stub methods', () => {
  let adapter: BMADAdapter;

  beforeEach(() => {
    adapter = new BMADAdapter({ rootPath: '/fake/path' });
  });

  // NOTE: initialize() is now implemented in Week 2, so it no longer throws NotImplementedError
  // See initialize.test.ts for comprehensive initialize() tests

  it('should throw NotImplementedError from planExecution()', async () => {
    // Use minimal mock data - these methods just need to throw, not validate
    const options = {
      track: 'method',
      phase: 'analysis',
      context: {} as any,  // Not implemented yet, so type doesn't matter
    };

    await expect(adapter.planExecution(options as any)).rejects.toThrow(NotImplementedError);
    await expect(adapter.planExecution(options as any)).rejects.toThrow('planExecution');
  });

  it('should throw NotImplementedError from executeWorkflow()', async () => {
    // Use minimal mock data - these methods just need to throw, not validate
    const options = {
      workflow: {} as any,
      context: {} as any,
      agents: [],
      phase: 'analysis',
    };

    await expect(adapter.executeWorkflow(options as any)).rejects.toThrow(NotImplementedError);
    await expect(adapter.executeWorkflow(options as any)).rejects.toThrow('executeWorkflow');
  });

  it('should include helpful references in error messages for planExecution()', async () => {
    const options = {
      track: 'method',
      phase: 'analysis',
      context: {} as any,
    };

    try {
      await adapter.planExecution(options as any);
      fail('Should have thrown');
    } catch (error) {
      expect(error).toBeInstanceOf(NotImplementedError);
      if (error instanceof NotImplementedError) {
        expect(error.reference).toBeDefined();
        expect(error.reference).toContain('.md');
      }
    }
  });
});
