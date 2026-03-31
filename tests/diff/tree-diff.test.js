import { describe, it, expect } from 'vitest';
import { diffTrees } from '../../src/diff/tree-diff.js';
import { parseConfig } from '../../src/parser/parser.js';

describe('diffTrees', () => {
  it('should return UNCHANGED for identical trees', () => {
    const config = 'root\n    key: value\n';
    const treeA = parseConfig(config);
    const treeB = parseConfig(config);
    const result = diffTrees(treeA, treeB);
    expect(result.status).toBe('UNCHANGED');
  });

  it('should detect MODIFIED key-value', () => {
    const treeA = parseConfig('root\n    key: old_value\n');
    const treeB = parseConfig('root\n    key: new_value\n');
    const result = diffTrees(treeA, treeB);
    expect(result.status).toBe('CHILDREN_MODIFIED');
    const child = result.children[0];
    expect(child.status).toBe('MODIFIED');
    expect(child.valueA).toBe('old_value');
    expect(child.valueB).toBe('new_value');
  });

  it('should detect ADDED node', () => {
    const treeA = parseConfig('root\n    key1: val1\n');
    const treeB = parseConfig('root\n    key1: val1\n    key2: val2\n');
    const result = diffTrees(treeA, treeB);
    expect(result.status).toBe('CHILDREN_MODIFIED');
    const added = result.children.find(c => c.status === 'ADDED');
    expect(added).toBeDefined();
    expect(added.key).toBe('key2');
  });

  it('should detect REMOVED node', () => {
    const treeA = parseConfig('root\n    key1: val1\n    key2: val2\n');
    const treeB = parseConfig('root\n    key1: val1\n');
    const result = diffTrees(treeA, treeB);
    const removed = result.children.find(c => c.status === 'REMOVED');
    expect(removed).toBeDefined();
    expect(removed.key).toBe('key2');
  });

  it('should compare arrays as sets (order-independent)', () => {
    const treeA = parseConfig('root\n    pool [ a b c ]\n');
    const treeB = parseConfig('root\n    pool [ c b d ]\n');
    const result = diffTrees(treeA, treeB);
    const poolDiff = result.children[0];
    expect(poolDiff.status).toBe('MODIFIED');
    expect(poolDiff.arrayDiff.added).toEqual(['d']);
    expect(poolDiff.arrayDiff.removed).toEqual(['a']);
    expect(poolDiff.arrayDiff.unchanged.sort()).toEqual(['b', 'c']);
  });

  it('should bubble up CHILDREN_MODIFIED', () => {
    const treeA = parseConfig('root\n    section\n      deep: old\n');
    const treeB = parseConfig('root\n    section\n      deep: new\n');
    const result = diffTrees(treeA, treeB);
    expect(result.status).toBe('CHILDREN_MODIFIED');
    expect(result.children[0].status).toBe('CHILDREN_MODIFIED');
    expect(result.children[0].children[0].status).toBe('MODIFIED');
  });

  it('should handle reordered named blocks', () => {
    const configA = [
      'root',
      '    container',
      '      item',
      '        name: first',
      '        val: 100',
      '        !',
      '        name: second',
      '        val: 200',
    ].join('\n');
    const configB = [
      'root',
      '    container',
      '      item',
      '        name: second',
      '        val: 200',
      '        !',
      '        name: first',
      '        val: 100',
    ].join('\n');
    const treeA = parseConfig(configA);
    const treeB = parseConfig(configB);
    const result = diffTrees(treeA, treeB);
    // Blocks reordered but same content -> should be UNCHANGED
    expect(result.status).toBe('UNCHANGED');
  });
});
