/**
 * YAML Bomb Protection Demo
 *
 * Demonstrates the security features added to ManifestLoader to protect against
 * YAML bomb attacks (malicious YAML files designed to cause DoS).
 *
 * Run with: npx ts-node examples/yaml-bomb-protection-demo.ts
 */

import { ManifestLoader, SchemaError } from '../src/adapters/bmad/index.js';
import * as path from 'path';

const fixturesPath = path.join(__dirname, '../tests/fixtures');

async function demonstrateSecurityLimits() {
  console.log('=== YAML Bomb Protection Demo ===\n');

  // 1. Default Security Limits (Recommended)
  console.log('1. Default Security Limits (5MB, depth 20, array 1000)');
  console.log('-'.repeat(60));
  const defaultLoader = new ManifestLoader({ rootPath: '/test' });

  // Try to load a valid file
  try {
    const validPath = path.join(fixturesPath, 'yaml-within-limits.yaml');
    const result = await defaultLoader.loadRaw(validPath);
    console.log('✓ Valid YAML loaded successfully');
    console.log('  File contains:', Object.keys(result as object).join(', '));
  } catch (error) {
    console.log('✗ Error:', (error as Error).message);
  }

  // Try to load file exceeding size limit
  try {
    const largePath = path.join(fixturesPath, 'yaml-bomb-large-file.yaml');
    await defaultLoader.loadRaw(largePath);
    console.log('✗ Large file should have been rejected!');
  } catch (error) {
    if (error instanceof SchemaError) {
      console.log('✓ Large file rejected (exceeds 5MB limit)');
      console.log('  Error:', error.message.split('.')[0]);
    }
  }

  // Try to load deeply nested structure
  try {
    const deepPath = path.join(fixturesPath, 'yaml-bomb-deep-nesting.yaml');
    await defaultLoader.loadRaw(deepPath);
    console.log('✗ Deeply nested structure should have been rejected!');
  } catch (error) {
    if (error instanceof SchemaError) {
      console.log('✓ Deeply nested structure rejected (exceeds depth 20)');
      console.log('  Error:', error.message.split('.')[0]);
    }
  }

  // Try to load large array
  try {
    const arrayPath = path.join(fixturesPath, 'yaml-bomb-large-array.yaml');
    await defaultLoader.loadRaw(arrayPath);
    console.log('✗ Large array should have been rejected!');
  } catch (error) {
    if (error instanceof SchemaError) {
      console.log('✓ Large array rejected (exceeds 1000 elements)');
      console.log('  Error:', error.message.split('.')[0]);
    }
  }

  console.log('\n');

  // 2. Custom Security Limits
  console.log('2. Custom Security Limits (10MB, depth 30, array 5000)');
  console.log('-'.repeat(60));
  const customLoader = new ManifestLoader({
    rootPath: '/test',
    maxFileSize: 10 * 1024 * 1024,
    maxDepth: 30,
    maxArrayLength: 5000,
  });

  // Now the large file should work
  try {
    const largePath = path.join(fixturesPath, 'yaml-bomb-large-file.yaml');
    const result = await customLoader.loadRaw(largePath);
    console.log('✓ Large file loaded with increased limit');
    console.log('  File size: ~6MB (within 10MB limit)');
  } catch (error) {
    console.log('✗ Error:', (error as Error).message);
  }

  // Deep nesting should work
  try {
    const deepPath = path.join(fixturesPath, 'yaml-bomb-deep-nesting.yaml');
    const result = await customLoader.loadRaw(deepPath);
    console.log('✓ Deeply nested structure loaded with increased limit');
    console.log('  Depth: ~25 levels (within 30 limit)');
  } catch (error) {
    console.log('✗ Error:', (error as Error).message);
  }

  // Large array should work
  try {
    const arrayPath = path.join(fixturesPath, 'yaml-bomb-large-array.yaml');
    const result = await customLoader.loadRaw(arrayPath);
    console.log('✓ Large array loaded with increased limit');
    console.log('  Array length: 2000 elements (within 5000 limit)');
  } catch (error) {
    console.log('✗ Error:', (error as Error).message);
  }

  console.log('\n');

  // 3. Disabled Limits (Unsafe - Only for Trusted Input)
  console.log('3. Disabled Limits (Infinity - UNSAFE for untrusted input!)');
  console.log('-'.repeat(60));
  const unsafeLoader = new ManifestLoader({
    rootPath: '/test',
    maxFileSize: Infinity,
    maxDepth: Infinity,
    maxArrayLength: Infinity,
  });

  try {
    const deepPath = path.join(fixturesPath, 'yaml-bomb-deep-nesting.yaml');
    const arrayPath = path.join(fixturesPath, 'yaml-bomb-large-array.yaml');

    await Promise.all([
      unsafeLoader.loadRaw(deepPath),
      unsafeLoader.loadRaw(arrayPath),
    ]);

    console.log('✓ All files loaded (no limits enforced)');
    console.log('  ⚠️  WARNING: This is unsafe for untrusted input!');
  } catch (error) {
    console.log('✗ Error:', (error as Error).message);
  }

  console.log('\n=== Demo Complete ===\n');

  console.log('Summary:');
  console.log('• File Size Limit: Prevents loading extremely large files');
  console.log('• Depth Limit: Prevents stack overflow from deep nesting');
  console.log('• Array Limit: Prevents memory exhaustion from large arrays');
  console.log('\nAll limits are configurable for specific use cases.');
  console.log('Default limits (5MB, depth 20, array 1000) are recommended.');
}

// Run the demo
demonstrateSecurityLimits().catch(console.error);
