import { describe, it, expect } from 'vitest';
import { matchChildren } from '../../src/diff/tree-matcher.js';

function makeNode(key, identity = null) {
  return { key, identity, type: 'section', children: [], value: null };
}

describe('matchChildren', () => {
  it('should match by identity (name)', () => {
    const childrenA = [makeNode('a', 'alpha'), makeNode('b', 'beta')];
    const childrenB = [makeNode('b', 'beta'), makeNode('a', 'alpha')]; // reversed
    const result = matchChildren(childrenA, childrenB);
    expect(result.matched).toHaveLength(2);
    expect(result.matched[0].a.identity).toBe('alpha');
    expect(result.matched[0].b.identity).toBe('alpha');
    expect(result.onlyA).toHaveLength(0);
    expect(result.onlyB).toHaveLength(0);
  });

  it('should detect removed nodes', () => {
    const childrenA = [makeNode('a', 'alpha'), makeNode('b', 'beta')];
    const childrenB = [makeNode('a', 'alpha')];
    const result = matchChildren(childrenA, childrenB);
    expect(result.matched).toHaveLength(1);
    expect(result.onlyA).toHaveLength(1);
    expect(result.onlyA[0].identity).toBe('beta');
  });

  it('should detect added nodes', () => {
    const childrenA = [makeNode('a', 'alpha')];
    const childrenB = [makeNode('a', 'alpha'), makeNode('c', 'gamma')];
    const result = matchChildren(childrenA, childrenB);
    expect(result.matched).toHaveLength(1);
    expect(result.onlyB).toHaveLength(1);
    expect(result.onlyB[0].identity).toBe('gamma');
  });

  it('should fallback to positional match for unnamed nodes', () => {
    const childrenA = [makeNode('x'), makeNode('y')]; // no identity
    const childrenB = [makeNode('x'), makeNode('y')];
    const result = matchChildren(childrenA, childrenB);
    expect(result.matched).toHaveLength(2);
  });

  it('should handle mixed named and unnamed', () => {
    const childrenA = [makeNode('a', 'alpha'), makeNode('x')];
    const childrenB = [makeNode('x'), makeNode('a', 'alpha')]; // different order
    const result = matchChildren(childrenA, childrenB);
    expect(result.matched).toHaveLength(2);
    // Named match: alpha <-> alpha
    const namedMatch = result.matched.find(m => m.a.identity === 'alpha');
    expect(namedMatch.b.identity).toBe('alpha');
  });
});
