import { tokenize } from './tokenizer.js';
import { buildTree } from './tree-builder.js';

/**
 * Parse vSPGW config text into a tree structure.
 * @param {string} text - Raw config file content
 * @returns {TreeNode} Parsed tree
 */
export function parseConfig(text) {
  const tokens = tokenize(text);
  const tree = buildTree(tokens);
  return tree;
}
