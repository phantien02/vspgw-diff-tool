// tests/llm/chunker.test.js
import { describe, it, expect } from 'vitest';
import { chunkText } from '../../src/llm/chunker.js';

describe('chunkText', () => {
  it('returns a single chunk for short text', () => {
    const text = 'Hello world. This is a short paragraph.';
    const chunks = chunkText(text, { targetChars: 200, overlapChars: 20 });
    expect(chunks).toHaveLength(1);
    expect(chunks[0]).toBe(text.trim());
  });

  it('splits long text into multiple chunks', () => {
    // Generate text longer than targetChars
    const sentence = 'This is sentence number X. ';
    const text = Array.from({ length: 50 }, (_, i) =>
      sentence.replace('X', String(i))
    ).join('');
    const chunks = chunkText(text, { targetChars: 200, overlapChars: 40 });
    expect(chunks.length).toBeGreaterThan(1);
    chunks.forEach(chunk => {
      expect(chunk.length).toBeGreaterThan(0);
    });
  });

  it('each chunk overlaps with the next (last chars of chunk N appear in chunk N+1)', () => {
    const sentence = 'Word number X here. ';
    const text = Array.from({ length: 40 }, (_, i) =>
      sentence.replace('X', String(i))
    ).join('');
    const chunks = chunkText(text, { targetChars: 150, overlapChars: 50 });
    if (chunks.length > 1) {
      const endOfFirst = chunks[0].slice(-30);
      expect(chunks[1]).toContain(endOfFirst.slice(0, 10));
    }
  });

  it('trims whitespace from each chunk', () => {
    const text = '  leading and trailing  ';
    const chunks = chunkText(text, { targetChars: 200, overlapChars: 20 });
    chunks.forEach(chunk => {
      expect(chunk).toBe(chunk.trim());
    });
  });
});
