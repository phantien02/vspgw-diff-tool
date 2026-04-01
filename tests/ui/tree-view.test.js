// tests/ui/tree-view.test.js
import { describe, it, expect } from 'vitest';
import { flattenSubtree, countDescendants } from '../../src/ui/tree-view.js';

// --- helpers ---
const node = (key, status = 'UNCHANGED', children = []) => ({
  key, status, children,
  type: children.length > 0 ? 'section' : 'key-value',
  identity: null, valueA: 'v', valueB: 'v',
});

describe('flattenSubtree', () => {
  it('returns a flat row for a leaf node with no children', () => {
    const n = node('leaf');
    const rows = flattenSubtree([n], 1, '0', new Set(), false);
    expect(rows).toHaveLength(1);
    expect(rows[0].node).toBe(n);
    expect(rows[0].depth).toBe(1);
    expect(rows[0].path).toBe('0-0');
    expect(rows[0].hasChildren).toBe(false);
    expect(rows[0].isExpanded).toBe(false);
  });

  it('does not recurse into collapsed children', () => {
    const child = node('child');
    const parent = node('parent', 'UNCHANGED', [child]);
    // expandedPaths does NOT include '0-0', so parent should not recurse
    const rows = flattenSubtree([parent], 1, '0', new Set(), false);
    expect(rows).toHaveLength(1);
    expect(rows[0].hasChildren).toBe(true);
    expect(rows[0].isExpanded).toBe(false);
  });

  it('recurses into expanded children', () => {
    const child = node('child');
    const parent = node('parent', 'UNCHANGED', [child]);
    const expandedPaths = new Set(['0-0']); // parent is expanded
    const rows = flattenSubtree([parent], 1, '0', expandedPaths, false);
    expect(rows).toHaveLength(2);
    expect(rows[1].node).toBe(child);
    expect(rows[1].depth).toBe(2);
    expect(rows[1].path).toBe('0-0-0');
  });

  it('skips UNCHANGED nodes when showDiffOnly is true', () => {
    const unchanged = node('u', 'UNCHANGED');
    const changed = node('c', 'MODIFIED');
    const rows = flattenSubtree([unchanged, changed], 1, '0', new Set(), true);
    expect(rows).toHaveLength(1);
    expect(rows[0].node).toBe(changed);
    expect(rows[0].path).toBe('0-1');
  });
});

describe('countDescendants', () => {
  it('returns 2 when node has 2 descendants visible', () => {
    const flatNodes = [
      { path: '0', depth: 0 },
      { path: '0-0', depth: 1 },
      { path: '0-1', depth: 1 },
    ];
    expect(countDescendants(flatNodes, 0, 0)).toBe(2);
  });

  it('returns only direct and indirect descendants, not siblings', () => {
    const flatNodes = [
      { path: '0', depth: 0 },
      { path: '0-0', depth: 1 },     // descendant
      { path: '0-0-0', depth: 2 },   // descendant
      { path: '0-1', depth: 1 },     // descendant
      { path: '1', depth: 0 },       // NOT a descendant (sibling)
    ];
    expect(countDescendants(flatNodes, 0, 0)).toBe(3);
  });

  it('returns 0 when node has no expanded descendants in flatNodes', () => {
    const flatNodes = [
      { path: '0-0', depth: 1 },
      { path: '0-1', depth: 1 }, // sibling, NOT a descendant of 0-0
    ];
    expect(countDescendants(flatNodes, 0, 1)).toBe(0);
  });
});
