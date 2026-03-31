import { matchChildren } from './tree-matcher.js';

/**
 * Compare two config trees and produce a diff tree.
 *
 * @param {TreeNode} nodeA - Tree from file A
 * @param {TreeNode} nodeB - Tree from file B
 * @returns {DiffNode} Diff tree with status annotations
 */
export function diffTrees(nodeA, nodeB) {
  // Leaf comparison: key-value
  if (nodeA.type === 'key-value' && nodeB.type === 'key-value') {
    if (nodeA.value === nodeB.value) {
      return makeDiffNode(nodeA, 'UNCHANGED', { valueA: nodeA.value, valueB: nodeB.value });
    }
    return makeDiffNode(nodeA, 'MODIFIED', { valueA: nodeA.value, valueB: nodeB.value });
  }

  // Leaf comparison: array (set-based)
  if (nodeA.type === 'array' && nodeB.type === 'array') {
    const setA = new Set(nodeA.value || []);
    const setB = new Set(nodeB.value || []);
    const added = [...setB].filter(x => !setA.has(x));
    const removed = [...setA].filter(x => !setB.has(x));
    const unchanged = [...setA].filter(x => setB.has(x));

    if (added.length === 0 && removed.length === 0) {
      return makeDiffNode(nodeA, 'UNCHANGED', {
        valueA: nodeA.value, valueB: nodeB.value,
        arrayDiff: { added, removed, unchanged }
      });
    }
    return makeDiffNode(nodeA, 'MODIFIED', {
      valueA: nodeA.value, valueB: nodeB.value,
      arrayDiff: { added, removed, unchanged }
    });
  }

  // Section/container: compare children recursively
  const matchResult = matchChildren(nodeA.children || [], nodeB.children || []);
  const diffChildren = [];

  // Matched pairs -> recurse
  for (const { a, b } of matchResult.matched) {
    diffChildren.push(diffTrees(a, b));
  }

  // Only in A -> REMOVED
  for (const node of matchResult.onlyA) {
    diffChildren.push(makeDiffNode(node, 'REMOVED', { valueA: node.value, nodeA: node }));
  }

  // Only in B -> ADDED
  for (const node of matchResult.onlyB) {
    diffChildren.push(makeDiffNode(node, 'ADDED', { valueB: node.value, nodeB: node }));
  }

  // Determine parent status
  const hasChanges = diffChildren.some(c =>
    c.status !== 'UNCHANGED'
  );

  const status = hasChanges ? 'CHILDREN_MODIFIED' : 'UNCHANGED';

  return {
    key: nodeA.key,
    type: nodeA.type,
    identity: nodeA.identity,
    status,
    valueA: nodeA.value,
    valueB: nodeB.value,
    sourceLine: nodeA.sourceLine,
    children: diffChildren
  };
}

function makeDiffNode(node, status, extras = {}) {
  const children = extras.children || [];
  
  // If we're marking a whole section/block as ADDED or REMOVED,
  // we may want to include its children in the diff tree
  // so the user can inspect what exactly was added/removed.
  if (status === 'ADDED' && extras.nodeB && extras.nodeB.children) {
    for (const child of extras.nodeB.children) {
        children.push(makeDiffNode(child, 'ADDED', { valueB: child.value, nodeB: child }));
    }
  } else if (status === 'REMOVED' && extras.nodeA && extras.nodeA.children) {
    for (const child of extras.nodeA.children) {
        children.push(makeDiffNode(child, 'REMOVED', { valueA: child.value, nodeA: child }));
    }
  }

  return {
    key: node.key,
    type: node.type,
    identity: node.identity,
    status,
    sourceLine: node.sourceLine,
    children,
    valueA: extras.valueA,
    valueB: extras.valueB,
    arrayDiff: extras.arrayDiff
  };
}

/**
 * Count diff statistics from a diff tree.
 * @param {DiffNode} diffTree
 * @returns {{ modified, added, removed, unchanged, total }}
 */
export function countDiffStats(diffTree) {
  const stats = { modified: 0, added: 0, removed: 0, unchanged: 0, total: 0 };
  walkDiffTree(diffTree, (node) => {
    if (node.children && node.children.length > 0) {
        // Don't count intermediate section nodes as total elements,
        // unless they are empty containers maybe? Let's just count leaves and direct added/removed blocks.
        if (node.status === 'ADDED' || node.status === 'REMOVED') {
            // Count the block itself
            stats.total++;
            if (node.status === 'ADDED') stats.added++;
            else if (node.status === 'REMOVED') stats.removed++;
        }
    } else {
        // Leaves
        stats.total++;
        if (node.status === 'MODIFIED') stats.modified++;
        else if (node.status === 'ADDED') stats.added++;
        else if (node.status === 'REMOVED') stats.removed++;
        else if (node.status === 'UNCHANGED') stats.unchanged++;
        else if (node.status === 'CHILDREN_MODIFIED') stats.modified++; // should not happen for leaves
    }
  });
  return stats;
}

function walkDiffTree(node, callback) {
  callback(node);
  // Do not recurse into children of ADDED/REMOVED if we already counted them at block level?
  // Actually, we want to walk all for complete stats. 
  // Let's just do a normal walk. If a whole block is ADDED, its children are also ADDED
  // and counted toward the total ADDED stats.
  if (node.children) {
    for (const child of node.children) {
      walkDiffTree(child, callback);
    }
  }
}
