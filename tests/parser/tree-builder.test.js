import { describe, it, expect } from 'vitest';
import { buildTree } from '../../src/parser/tree-builder.js';
import { tokenize } from '../../src/parser/tokenizer.js';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

describe('buildTree', () => {
  function parse(text) {
    return buildTree(tokenize(text));
  }

  it('should build root node from section', () => {
    const tree = parse('vspgw\n    version: test\n');
    expect(tree.key).toBe('vspgw');
    expect(tree.type).toBe('section');
    expect(tree.children).toHaveLength(1);
    expect(tree.children[0].key).toBe('version');
    expect(tree.children[0].value).toBe('test');
  });

  it('should handle nested sections', () => {
    const tree = parse('vspgw\n    sgw\n      control-plane\n        common\n          log-level: 4\n');
    expect(tree.key).toBe('vspgw');
    const sgw = tree.children[0];
    expect(sgw.key).toBe('sgw');
    expect(sgw.type).toBe('section');
    const cp = sgw.children[0];
    expect(cp.key).toBe('control-plane');
    const common = cp.children[0];
    expect(common.key).toBe('common');
    expect(common.children[0].key).toBe('log-level');
    expect(common.children[0].value).toBe('4');
  });

  it('should handle ! separator creating named blocks', () => {
    const input = [
      'root',
      '    container',
      '      block',
      '        name: block_a',
      '        value: 100',
      '        !',
      '        name: block_b',
      '        value: 200',
    ].join('\n');
    const tree = parse(input);
    const container = tree.children[0];
    const block = container.children[0];
    // Should have 2 named blocks as children
    expect(block.children).toHaveLength(2);
    expect(block.children[0].identity).toBe('block_a');
    expect(block.children[1].identity).toBe('block_b');
  });

  it('should populate named block properties', () => {
    const input = [
      'root',
      '    container',
      '      item',
      '        name: my_item',
      '        status: ok',
      '        value: 42',
    ].join('\n');
    const tree = parse(input);
    const container = tree.children[0];
    const item = container.children[0];
    // Single named block
    expect(item.children).toHaveLength(1);
    const block = item.children[0];
    expect(block.identity).toBe('my_item');
    expect(block.properties['name']).toBe('my_item');
    expect(block.properties['status']).toBe('ok');
    expect(block.properties['value']).toBe('42');
  });

  it('should handle array values', () => {
    const tree = parse('root\n    pool [ item1 item2 item3 ]\n');
    expect(tree.children[0].type).toBe('array');
    expect(tree.children[0].value).toEqual(['item1', 'item2', 'item3']);
  });

  it('should handle multiple sibling sections', () => {
    const input = 'root\n    section_a\n      key_a: val_a\n    section_b\n      key_b: val_b\n';
    const tree = parse(input);
    expect(tree.children).toHaveLength(2);
    expect(tree.children[0].key).toBe('section_a');
    expect(tree.children[1].key).toBe('section_b');
  });

  it('should handle indent decrease back to parent', () => {
    const input = [
      'root',
      '    deep',
      '      deeper',
      '        deepest: val',
      '    sibling',
      '      other: val2',
    ].join('\n');
    const tree = parse(input);
    expect(tree.children).toHaveLength(2);
    expect(tree.children[0].key).toBe('deep');
    expect(tree.children[1].key).toBe('sibling');
  });

  it('should parse full small config file', () => {
    const content = readFileSync(
      join(__dirname, '../test-data/small-config-a.txt'), 'utf-8'
    );
    const tree = parse(content);
    expect(tree.key).toBe('vspgw');

    // Should have these top-level children
    const childKeys = tree.children.map(c => c.key);
    expect(childKeys).toContain('version');
    expect(childKeys).toContain('trusted-dns-list');
    expect(childKeys).toContain('dscp-profile-list');
    expect(childKeys).toContain('shared-ip-pool-list');
    expect(childKeys).toContain('cgf');
  });

  it('should parse named blocks in small config correctly', () => {
    const content = readFileSync(
      join(__dirname, '../test-data/small-config-a.txt'), 'utf-8'
    );
    const tree = parse(content);
    
    // Find dscp-profile-list > dscp-profile
    const dscpList = tree.children.find(c => c.key === 'dscp-profile-list');
    expect(dscpList).toBeDefined();
    const dscpProfile = dscpList.children.find(c => c.key === 'dscp-profile');
    expect(dscpProfile).toBeDefined();
    
    // Should have 2 named profiles
    expect(dscpProfile.children).toHaveLength(2);
    const names = dscpProfile.children.map(c => c.identity);
    expect(names).toContain('vtel-qcidscp');
    expect(names).toContain('dscpmapviettel');
  });

  it('should parse shared-ip-pool named blocks', () => {
    const content = readFileSync(
      join(__dirname, '../test-data/small-config-a.txt'), 'utf-8'
    );
    const tree = parse(content);
    
    const poolList = tree.children.find(c => c.key === 'shared-ip-pool-list');
    const pool = poolList.children.find(c => c.key === 'shared-ip-pool');
    
    expect(pool.children).toHaveLength(2);
    expect(pool.children[0].identity).toBe('pool_a');
    expect(pool.children[1].identity).toBe('pool_b');
    expect(pool.children[0].properties['ip-prefix']).toBe('7.155.0.0/16');
  });

  it('should handle cgf section (flat key-values, no named blocks)', () => {
    const content = readFileSync(
      join(__dirname, '../test-data/small-config-a.txt'), 'utf-8'
    );
    const tree = parse(content);
    
    const cgf = tree.children.find(c => c.key === 'cgf');
    expect(cgf).toBeDefined();
    expect(cgf.type).toBe('section');
    // cgf should have flat key-value children
    const cgfKeys = cgf.children.map(c => c.key);
    expect(cgfKeys).toContain('cgf_path');
    expect(cgfKeys).toContain('echo-recheck');
  });
});
