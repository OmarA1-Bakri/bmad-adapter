/**
 * Tests for Enhanced Track Selection (Day 3)
 *
 * Tests keyword extraction, git diff complexity analysis,
 * and enhanced track selection logic
 */

import { BMADAdapter } from '../../../src/adapters/bmad/adapter';
import { RepoContext } from '../../../src/adapters/bmad/types';
import * as path from 'path';

describe('Enhanced Track Selection', () => {
  let adapter: BMADAdapter;
  const mockRootPath = path.join(__dirname, '../../fixtures/test-bmad');

  beforeEach(async () => {
    adapter = new BMADAdapter({ rootPath: mockRootPath });
    await adapter.initialize();
  });

  describe('Keyword Extraction from RepoContext', () => {
    it('should extract keywords from languages', async () => {
      const repoContext: RepoContext = {
        projectRoot: '/mock/path',
        languages: ['TypeScript', 'JavaScript', 'Python'],
        frameworks: [],
        fileCount: 100
      };

      const result = await adapter.selectTrack({
        repoContext,
        estimatedLOC: 150,
        complexity: 5
      });

      expect(result.id).toBe('method');
      expect(result.rationale).toContain('typescript');
    });

    it('should extract keywords from frameworks', async () => {
      const repoContext: RepoContext = {
        projectRoot: '/mock/path',
        languages: [],
        frameworks: ['React', 'Node.js', 'Express'],
        fileCount: 100
      };

      const result = await adapter.selectTrack({
        repoContext,
        estimatedLOC: 150,
        complexity: 5
      });

      expect(result.id).toBe('method');
      expect(result.rationale).toContain('react');
    });

    it('should extract keywords from description', async () => {
      const repoContext: RepoContext = {
        projectRoot: '/mock/path',
        languages: [],
        frameworks: [],
        fileCount: 100,
        description: 'A healthcare authentication system with HIPAA compliance'
      };

      const result = await adapter.selectTrack({
        repoContext,
        estimatedLOC: 150,
        complexity: 5
      });

      // Should trigger enterprise due to compliance keywords
      expect(result.id).toBe('enterprise');
      expect(result.rationale).toContain('Compliance keywords detected');
    });
  });

  describe('Compliance Keyword Detection', () => {
    const complianceKeywords = [
      'security',
      'compliance',
      'audit',
      'gdpr',
      'hipaa',
      'sox',
      'pci',
      'authentication',
      'authorization',
      'encryption'
    ];

    complianceKeywords.forEach(keyword => {
      it(`should trigger Enterprise track for keyword: ${keyword}`, async () => {
        const repoContext: RepoContext = {
          projectRoot: '/mock/path',
          languages: [keyword.toUpperCase()], // Sneaky test: keyword in languages
          frameworks: [],
          fileCount: 100
        };

        const result = await adapter.selectTrack({
          repoContext,
          estimatedLOC: 50,
          complexity: 3
        });

        expect(result.id).toBe('enterprise');
        expect(result.rationale).toContain('Compliance keywords detected');
      });
    });

    it('should not select Quick Flow when compliance keywords present', async () => {
      const repoContext: RepoContext = {
        projectRoot: '/mock/path',
        languages: ['security'],
        frameworks: [],
        fileCount: 100
      };

      const result = await adapter.selectTrack({
        repoContext,
        estimatedLOC: 50, // Would normally be Quick Flow
        complexity: 2
      });

      expect(result.id).not.toBe('quick-flow');
      expect(result.id).toBe('enterprise');
    });
  });

  describe('Git Diff Complexity Analysis', () => {
    it('should analyze high LOC (>500) and increase complexity', async () => {
      // analyzeDiffComplexity: base 5 + lines(600) +2 = 7
      // Math.max(manualComplexity, diffComplexity) = Math.max(2, 7) = 7
      // Need diffComplexity to be 8+, so need 5 + 3 = 8
      // That means >500 lines to get +2, but we need one more point
      // Let's add >10 files to get +2 for files
      const gitDiff = Array(15)
        .fill(null)
        .map((_, i) => `diff --git a/file${i}.ts b/file${i}.ts\n${Array(40).fill('+line').join('\n')}`)
        .join('\n');

      const result = await adapter.selectTrack({
        estimatedLOC: 50,
        complexity: 2, // Low manual complexity to show diff analysis increases it
        gitDiff
      });

      expect(result.id).toBe('enterprise');
      expect(result.rationale).toContain('Git diff analysis shows high complexity');
    });

    it('should analyze moderate LOC (>200) and increase complexity', async () => {
      const gitDiff = Array(250)
        .fill(null)
        .map((_, i) => (i % 2 === 0 ? '+new line' : '-old line'))
        .join('\n');

      const result = await adapter.selectTrack({
        estimatedLOC: 50,
        complexity: 5,
        gitDiff
      });

      // Should still be Method with increased complexity
      expect(result.rationale).toContain('complexity');
    });

    it('should analyze many files (>10) and increase complexity', async () => {
      const gitDiff = Array(15)
        .fill(null)
        .map((_, i) => `diff --git a/file${i}.ts b/file${i}.ts\n+change`)
        .join('\n');

      const result = await adapter.selectTrack({
        estimatedLOC: 50,
        complexity: 5,
        gitDiff
      });

      // Many files + base complexity should trigger enterprise
      expect(result.rationale).toContain('complexity');
    });

    it('should detect critical files (auth) and increase complexity', async () => {
      // Create enough changes to push complexity over 8
      // Base: 5, Lines (250): +1, Critical file: +2 = 8
      const gitDiff = `diff --git a/src/auth/login.ts b/src/auth/login.ts
${Array(250).fill('+new auth logic line').join('\n')}
${Array(50).fill('-old auth logic').join('\n')}`;

      const result = await adapter.selectTrack({
        estimatedLOC: 50,
        complexity: 5,
        gitDiff
      });

      expect(result.id).toBe('enterprise');
      expect(result.rationale).toContain('Git diff analysis shows high complexity');
    });

    it('should detect critical files (security) and increase complexity', async () => {
      // Create enough changes to push complexity over 8
      // Base: 5, Lines (250): +1, Critical file: +2 = 8
      const gitDiff = `diff --git a/src/security/encryption.ts b/src/security/encryption.ts
${Array(250).fill('+new encryption logic').join('\n')}`;

      const result = await adapter.selectTrack({
        estimatedLOC: 50,
        complexity: 5,
        gitDiff
      });

      expect(result.id).toBe('enterprise');
    });

    it('should detect critical files (database) and increase complexity', async () => {
      // Base: 5, Lines (250): +1, Critical file: +2 = 8
      const gitDiff = `diff --git a/src/database/migration.ts b/src/database/migration.ts
${Array(250).fill('+ALTER TABLE users ADD COLUMN').join('\n')}`;

      const result = await adapter.selectTrack({
        estimatedLOC: 50,
        complexity: 5,
        gitDiff
      });

      expect(result.id).toBe('enterprise');
    });

    it('should detect schema files and increase complexity', async () => {
      // Base: 5, Lines (250): +1, Critical file: +2 = 8
      const gitDiff = `diff --git a/schema/users.sql b/schema/users.sql
${Array(250).fill('+CREATE TABLE or ALTER').join('\n')}`;

      const result = await adapter.selectTrack({
        estimatedLOC: 50,
        complexity: 5,
        gitDiff
      });

      expect(result.id).toBe('enterprise');
    });

    it('should use higher of manual or diff complexity', async () => {
      const gitDiff = `diff --git a/src/file.ts b/src/file.ts
+simple change`;

      const result = await adapter.selectTrack({
        estimatedLOC: 50,
        complexity: 9, // Manual complexity is higher
        gitDiff
      });

      expect(result.id).toBe('enterprise');
      expect(result.rationale).toContain('High complexity detected (9/10)');
    });
  });

  describe('Enterprise Rationale Details', () => {
    it('should include detected keywords in rationale', async () => {
      const repoContext: RepoContext = {
        projectRoot: '/mock/path',
        languages: ['security', 'authentication'],
        frameworks: [],
        fileCount: 100
      };

      const result = await adapter.selectTrack({
        repoContext,
        estimatedLOC: 150,
        complexity: 5
      });

      expect(result.id).toBe('enterprise');
      expect(result.rationale).toContain('security');
      expect(result.rationale).toContain('authentication');
    });

    it('should include complexity score in rationale', async () => {
      const result = await adapter.selectTrack({
        estimatedLOC: 150,
        complexity: 9
      });

      expect(result.id).toBe('enterprise');
      expect(result.rationale).toContain('9/10');
    });

    it('should build detailed rationale with multiple factors', async () => {
      const repoContext: RepoContext = {
        projectRoot: '/mock/path',
        languages: ['security'],
        frameworks: [],
        fileCount: 100
      };

      const gitDiff = Array(600)
        .fill(null)
        .map((_, i) => (i % 2 === 0 ? '+new line' : '-old line'))
        .join('\n');

      const result = await adapter.selectTrack({
        repoContext,
        estimatedLOC: 150,
        complexity: 5,
        gitDiff
      });

      expect(result.id).toBe('enterprise');
      // Should mention both compliance keywords AND complexity
      expect(result.rationale).toContain('Compliance keywords detected');
      expect(result.rationale).toContain('Full governance and security review required');
    });
  });

  describe('Method Track with Enhanced Context', () => {
    it('should include detected keywords in Method track rationale', async () => {
      const repoContext: RepoContext = {
        projectRoot: '/mock/path',
        languages: ['TypeScript', 'React'],
        frameworks: [],
        fileCount: 100
      };

      const result = await adapter.selectTrack({
        repoContext,
        estimatedLOC: 150,
        complexity: 5
      });

      expect(result.id).toBe('method');
      expect(result.rationale).toContain('typescript');
    });

    it('should include complexity score when git diff analyzed', async () => {
      const gitDiff = `diff --git a/src/file.ts b/src/file.ts
+simple change`;

      const result = await adapter.selectTrack({
        estimatedLOC: 150,
        complexity: 5,
        gitDiff
      });

      expect(result.id).toBe('method');
      expect(result.rationale).toContain('complexity');
    });
  });

  describe('Edge Cases and Boundary Conditions', () => {
    it('should handle empty repo context gracefully', async () => {
      const result = await adapter.selectTrack({
        estimatedLOC: 150,
        complexity: 5
      });

      expect(result.id).toBe('method');
      expect(result.rationale).toBeDefined();
    });

    it('should handle empty git diff', async () => {
      const result = await adapter.selectTrack({
        estimatedLOC: 150,
        complexity: 5,
        gitDiff: ''
      });

      expect(result.id).toBe('method');
    });

    it('should handle malformed git diff gracefully', async () => {
      const result = await adapter.selectTrack({
        estimatedLOC: 150,
        complexity: 5,
        gitDiff: 'not a real diff'
      });

      expect(result.id).toBe('method');
    });

    it('should cap complexity at 10', async () => {
      // Create a massive diff that would push complexity beyond 10
      // analyzeDiffComplexity: base 5 + lines(600+) +2 + files(15+) +2 = 9
      // Need to add one more point - add critical files
      const gitDiff = Array(15)
        .fill(null)
        .map((_, i) => `diff --git a/src/auth/file${i}.ts b/src/auth/file${i}.ts\n${Array(40).fill('+line').join('\n')}`)
        .join('\n');

      const result = await adapter.selectTrack({
        estimatedLOC: 150,
        complexity: 2, // Low manual to show diff pushes to 10
        gitDiff
      });

      expect(result.id).toBe('enterprise');
      expect(result.rationale).toMatch(/\(10\/10\)/);
    });
  });

  describe('Git diff size limits', () => {
    it('should handle extremely large git diff (>5MB)', async () => {
      const hugeGitDiff = '+' + 'x'.repeat(6_000_000); // 6MB

      const result = await adapter.selectTrack({
        estimatedLOC: 50,
        complexity: 2,
        gitDiff: hugeGitDiff
      });

      // Should not crash, should truncate and analyze
      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
    });

    it('should handle git diff with >100k lines', async () => {
      const manyLines = Array(150_000).fill('+added line').join('\n');

      const result = await adapter.selectTrack({
        estimatedLOC: 50,
        complexity: 2,
        gitDiff: manyLines
      });

      // Should not hang, should process limited lines
      expect(result).toBeDefined();
      expect(result.id).toBeDefined();
    });
  });
});
