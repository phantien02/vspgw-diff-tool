import { describe, it, expect } from 'vitest';
import { parseConfig } from '../../src/parser/parser.js';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

describe('parseConfig', () => {
  it('should parse config text to tree', () => {
    const input = 'vspgw\n    version: test\n    cgf\n      path: /tmp\n';
    const tree = parseConfig(input);
    expect(tree.key).toBe('vspgw');
    expect(tree.children.length).toBeGreaterThan(0);
  });

  it('should parse real config file without errors', () => {
    const content = readFileSync(
      join(__dirname, '../test-data/small-config-a.txt'), 'utf-8'
    );
    const tree = parseConfig(content);
    expect(tree.key).toBe('vspgw');
    // Verify specific structure
    const dscpList = tree.children.find(c => c.key === 'dscp-profile-list');
    expect(dscpList).toBeDefined();
  });
});
