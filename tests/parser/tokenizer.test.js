import { describe, it, expect } from 'vitest';
import { tokenize } from '../../src/parser/tokenizer.js';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

describe('tokenizer', () => {
  it('should skip header line', () => {
    const input = '[vEPC_TEST](SPGW Configuration)# show running-config vspgw \nvspgw \n';
    const tokens = tokenize(input);
    expect(tokens[0].type).toBe('SECTION');
    expect(tokens[0].key).toBe('vspgw');
  });

  it('should parse key-value pairs', () => {
    const input = '    version: test_2025\n';
    const tokens = tokenize(input);
    expect(tokens[0]).toEqual({
      type: 'KEY_VALUE',
      indent: 4,
      key: 'version',
      value: 'test_2025',
      line: 1
    });
  });

  it('should parse key-value with colons in value', () => {
    const input = '    origin-realm: GGVTTEK.EPC.MNC004.MCC452.3GPPNETWORK.ORG\n';
    const tokens = tokenize(input);
    expect(tokens[0].key).toBe('origin-realm');
    expect(tokens[0].value).toBe('GGVTTEK.EPC.MNC004.MCC452.3GPPNETWORK.ORG');
  });

  it('should parse section headers (no colon, no bracket)', () => {
    const input = '    trusted-dns-list\n';
    const tokens = tokenize(input);
    expect(tokens[0].type).toBe('SECTION');
    expect(tokens[0].key).toBe('trusted-dns-list');
    expect(tokens[0].indent).toBe(4);
  });

  it('should parse array values', () => {
    const input = '      trusted-dns [ 203.113.131.5 203.113.131.6 ]\n';
    const tokens = tokenize(input);
    expect(tokens[0].type).toBe('ARRAY');
    expect(tokens[0].key).toBe('trusted-dns');
    expect(tokens[0].value).toEqual(['203.113.131.5', '203.113.131.6']);
  });

  it('should parse empty array', () => {
    const input = '      items [ ]\n';
    const tokens = tokenize(input);
    expect(tokens[0].type).toBe('ARRAY');
    expect(tokens[0].value).toEqual([]);
  });

  it('should parse separator (!)', () => {
    const input = '        !\n';
    const tokens = tokenize(input);
    expect(tokens[0].type).toBe('SEPARATOR');
    expect(tokens[0].indent).toBe(8);
  });

  it('should skip blank lines', () => {
    const input = '    key1: val1\n\n    key2: val2\n';
    const tokens = tokenize(input);
    expect(tokens).toHaveLength(2);
  });

  it('should handle \\r\\n line endings', () => {
    const input = '    version: test\r\n    status: ok\r\n';
    const tokens = tokenize(input);
    expect(tokens).toHaveLength(2);
    expect(tokens[0].value).toBe('test');
    expect(tokens[1].value).toBe('ok');
  });

  it('should handle trailing whitespace in values', () => {
    const input = '    version: test_2025_02_25   \n';
    const tokens = tokenize(input);
    expect(tokens[0].value).toBe('test_2025_02_25');
  });

  it('should count indent correctly', () => {
    const input = 'level0\n  level1\n    level2\n      level3\n        level4\n';
    const tokens = tokenize(input);
    expect(tokens.map(t => t.indent)).toEqual([0, 2, 4, 6, 8]);
  });

  it('should tokenize full small config file', () => {
    const content = readFileSync(
      join(__dirname, '../test-data/small-config-a.txt'), 'utf-8'
    );
    const tokens = tokenize(content);
    // Should have tokens for all non-blank, non-header lines
    expect(tokens.length).toBeGreaterThan(10);
    // First token should be vspgw section
    expect(tokens[0].key).toBe('vspgw');
    // Should contain separators
    const seps = tokens.filter(t => t.type === 'SEPARATOR');
    expect(seps.length).toBeGreaterThan(0);
    // Should contain arrays
    const arrays = tokens.filter(t => t.type === 'ARRAY');
    expect(arrays.length).toBeGreaterThan(0);
    // Should contain key-values
    const kvs = tokens.filter(t => t.type === 'KEY_VALUE');
    expect(kvs.length).toBeGreaterThan(5);
  });
});
