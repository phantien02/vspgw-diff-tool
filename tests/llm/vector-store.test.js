// tests/llm/vector-store.test.js
import { describe, it, expect } from 'vitest';
import { cosineSimilarity, findTopK } from '../../src/llm/vector-store.js';

describe('cosineSimilarity', () => {
  it('returns 1.0 for identical vectors', () => {
    const v = new Float32Array([1, 0, 0]);
    expect(cosineSimilarity(v, v)).toBeCloseTo(1.0);
  });

  it('returns 0 for orthogonal vectors', () => {
    const a = new Float32Array([1, 0, 0]);
    const b = new Float32Array([0, 1, 0]);
    expect(cosineSimilarity(a, b)).toBeCloseTo(0);
  });

  it('returns -1 for opposite vectors', () => {
    const a = new Float32Array([1, 0]);
    const b = new Float32Array([-1, 0]);
    expect(cosineSimilarity(a, b)).toBeCloseTo(-1);
  });
});

describe('findTopK', () => {
  it('returns top k chunks sorted by similarity descending', () => {
    const query = new Float32Array([1, 0, 0]);
    const chunks = [
      { text: 'c', vector: new Float32Array([0, 1, 0]) },  // sim=0
      { text: 'a', vector: new Float32Array([1, 0, 0]) },  // sim=1
      { text: 'b', vector: new Float32Array([0.7, 0.7, 0]) }, // sim~0.7
    ];
    const results = findTopK(query, chunks, 2);
    expect(results).toHaveLength(2);
    expect(results[0].text).toBe('a');
    expect(results[1].text).toBe('b');
  });

  it('returns all chunks if k > chunks.length', () => {
    const query = new Float32Array([1, 0]);
    const chunks = [
      { text: 'x', vector: new Float32Array([1, 0]) },
    ];
    expect(findTopK(query, chunks, 10)).toHaveLength(1);
  });
});
