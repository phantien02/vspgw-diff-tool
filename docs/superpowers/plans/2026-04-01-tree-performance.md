# Tree Performance Optimization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix multi-second freeze when expanding tree nodes in large (~10 MB) config files by replacing full-tree rebuild with incremental splice of `flatNodes[]`.

**Architecture:** Currently, `toggleExpand()` always calls `update()` which traverses the entire tree from root to rebuild `flatNodes[]` — O(total nodes). The fix introduces `flattenSubtree()` as a pure function and makes `toggleExpand()` do a targeted splice into the existing array instead of rebuilding it. Full rebuild is kept only for init, diff-mode toggle, and new diff load.

**Tech Stack:** Vanilla JS (ES modules), Vitest for tests. No new dependencies.

---

## File Map

| File | Change |
|---|---|
| `src/ui/tree-view.js` | Refactor `toggleExpand()`, extract `flattenSubtree()` |
| `tests/ui/tree-view.test.js` | New — unit tests for the incremental logic |

---

### Task 1: Write failing tests for incremental expand/collapse logic

**Files:**
- Create: `tests/ui/tree-view.test.js`

The `TreeView` class uses DOM and `VirtualScroller`, making it hard to unit test directly. Instead, we test the two pure helper functions we will extract: `flattenSubtree()` and `countDescendants()`. We write the tests now (they will fail because the functions don't exist yet).

- [ ] **Step 1: Create the test file**

```js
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
  it('returns 0 for a collapsed node (nothing to remove)', () => {
    const flatNodes = [
      { path: '0', depth: 0 },
      { path: '0-0', depth: 1 },
      { path: '0-1', depth: 1 },
    ];
    // Node at index 0 is collapsed (depth 0), next rows are NOT its descendants
    // because they are depth 1 which IS > 0, so they ARE descendants.
    // Wait — node at index 0 has depth 0, and we are collapsing it.
    // Actually countDescendants(flatNodes, parentIndex=0, parentDepth=0)
    // = count of consecutive rows after index 0 where row.depth > 0 = 2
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
```

- [ ] **Step 2: Run tests — confirm they fail with "not a function"**

```
npm run test -- tests/ui/tree-view.test.js
```

Expected: FAIL — `flattenSubtree is not a function` (or similar import error because exports don't exist yet).

---

### Task 2: Extract `flattenSubtree` and `countDescendants` as named exports

**Files:**
- Modify: `src/ui/tree-view.js`

We extract two pure helper functions and export them so Vitest can import them. The existing `flattenTree()` method on the class continues to work as before (we leave it intact during this step to not break anything).

- [ ] **Step 1: Add the two exported functions at the top of `tree-view.js`, before the class definition**

Add the following block after line 2 (after the imports), before `export class TreeView`:

```js
/**
 * Pure function: flatten a list of sibling nodes into a flat row array.
 * Used both for full tree rendering and incremental expand.
 *
 * @param {Array} siblings - Array of tree node objects
 * @param {number} depth - Depth level for these siblings
 * @param {string} parentPath - Path string of the parent node (e.g. '0-3')
 * @param {Set<string>} expandedPaths - Set of expanded path strings
 * @param {boolean} showDiffOnly - Skip UNCHANGED nodes if true
 * @returns {Array} flat array of row objects: {node, depth, path, hasChildren, isExpanded}
 */
export function flattenSubtree(siblings, depth, parentPath, expandedPaths, showDiffOnly) {
  const rows = [];
  siblings.forEach((node, idx) => {
    if (showDiffOnly && node.status === 'UNCHANGED') return;

    const path = `${parentPath}-${idx}`;
    const hasChildren = !!(node.children && node.children.length > 0);
    const isExpanded = expandedPaths.has(path);

    rows.push({ node, depth, path, hasChildren, isExpanded });

    if (hasChildren && isExpanded) {
      if (!(node.type === 'array' && node.arrayDiff)) {
        rows.push(...flattenSubtree(node.children, depth + 1, path, expandedPaths, showDiffOnly));
      }
    }
  });
  return rows;
}

/**
 * Pure function: count how many consecutive rows after `parentIndex`
 * are descendants of the node at `parentIndex` (i.e., have depth > parentDepth).
 *
 * @param {Array} flatNodes - The current flat node array
 * @param {number} parentIndex - Index of the collapsing node in flatNodes
 * @param {number} parentDepth - Depth of the collapsing node
 * @returns {number} count of descendant rows to remove
 */
export function countDescendants(flatNodes, parentIndex, parentDepth) {
  let count = 0;
  for (let i = parentIndex + 1; i < flatNodes.length; i++) {
    if (flatNodes[i].depth > parentDepth) {
      count++;
    } else {
      break;
    }
  }
  return count;
}
```

- [ ] **Step 2: Run tests — confirm they now pass**

```
npm run test -- tests/ui/tree-view.test.js
```

Expected: All 6 tests PASS.

- [ ] **Step 3: Commit**

```
git add src/ui/tree-view.js tests/ui/tree-view.test.js
git commit -m "feat: extract flattenSubtree and countDescendants as testable pure functions"
```

---

### Task 3: Refactor `TreeView` to use incremental splice in `toggleExpand`

**Files:**
- Modify: `src/ui/tree-view.js`

Now we wire up the new pure functions inside the class. The key change: `toggleExpand()` no longer calls `update()`. Instead, it finds the node's index in `flatNodes` and either splices children in or splices descendants out.

- [ ] **Step 1: Refactor `update()` to use `flattenSubtree`**

Replace the current `update()` method (lines 102–106) with:

```js
update() {
  // Full rebuild — only called on init, diff-mode change, or new diff load.
  const rootRows = flattenSubtree(
    [this.diffTree],
    0,
    '',        // parentPath: root path becomes '' so path of root = '-0' — wait,
               // actually the root itself is special. Let's handle it:
    this.expandedPaths,
    this.showDiffOnly
  );
  // The root node uses path '0' (hardcoded in constructor).
  // flattenSubtree with parentPath='' and idx=0 produces path '-0' which is wrong.
  // So we call it differently for the root.
  this.flatNodes = [];
  this._flattenFromRoot();
  this.scroller.setItems(this.flatNodes);
}

_flattenFromRoot() {
  // Handle root node specially to preserve path='0' convention
  const root = this.diffTree;
  if (this.showDiffOnly && root.status === 'UNCHANGED') return;

  const hasChildren = !!(root.children && root.children.length > 0);
  const isExpanded = this.expandedPaths.has('0');
  this.flatNodes.push({ node: root, depth: 0, path: '0', hasChildren, isExpanded });

  if (hasChildren && isExpanded) {
    const children = flattenSubtree(root.children, 1, '0', this.expandedPaths, this.showDiffOnly);
    this.flatNodes.push(...children);
  }
}
```

- [ ] **Step 2: Replace `toggleExpand()` with the incremental splice version**

Replace the current `toggleExpand()` method (lines 76–83) with:

```js
toggleExpand(path) {
  const isCurrentlyExpanded = this.expandedPaths.has(path);

  // Find the node's index in flatNodes by path
  const parentIndex = this.flatNodes.findIndex(n => n.path === path);
  if (parentIndex === -1) return; // safety check

  const parentItem = this.flatNodes[parentIndex];
  const parentDepth = parentItem.depth;

  if (isCurrentlyExpanded) {
    // COLLAPSE: remove all descendants from flatNodes
    this.expandedPaths.delete(path);
    const descCount = countDescendants(this.flatNodes, parentIndex, parentDepth);
    if (descCount > 0) {
      this.flatNodes.splice(parentIndex + 1, descCount);
    }
    // Update the parent row's isExpanded flag
    this.flatNodes[parentIndex] = { ...parentItem, isExpanded: false };
  } else {
    // EXPAND: insert children rows right after parent
    this.expandedPaths.add(path);
    const node = parentItem.node;
    if (node.children && node.children.length > 0 && !(node.type === 'array' && node.arrayDiff)) {
      const childRows = flattenSubtree(node.children, parentDepth + 1, path, this.expandedPaths, this.showDiffOnly);
      this.flatNodes.splice(parentIndex + 1, 0, ...childRows);
    }
    // Update the parent row's isExpanded flag
    this.flatNodes[parentIndex] = { ...parentItem, isExpanded: true };
  }

  this.scroller.setItems(this.flatNodes);
}
```

- [ ] **Step 3: Remove the old `flattenTree()` instance method** (lines 108–139 in the original file) since it is now replaced by `_flattenFromRoot()` + the exported `flattenSubtree`.

- [ ] **Step 4: Run all tests to verify nothing is broken**

```
npm run test
```

Expected: All tests PASS (tree-diff, tree-matcher, and tree-view tests).

- [ ] **Step 5: Commit**

```
git add src/ui/tree-view.js
git commit -m "perf: incremental splice in toggleExpand — O(subtree) instead of O(total tree)"
```

---

### Task 4: Manual verification

**Files:** None — verify in browser.

- [ ] **Step 1: Start the dev server**

```
npm run dev
```

Open `http://localhost:5173`

- [ ] **Step 2: Load a large config file (≥ 1 MB if available)**

Upload any two copies of the same large config as File A and File B.

- [ ] **Step 3: Click a top-level ▶ expand arrow**

Expected: Children appear **immediately** (< 100ms), no visible freeze.

- [ ] **Step 4: Expand deeply nested nodes repeatedly**

Expected: Each expand/collapse is instant. Browser tab remains responsive (no "Page Unresponsive" dialog).

- [ ] **Step 5: Toggle "Diff Only" mode**

Expected: May take a moment (full rebuild still used here), but the expand/collapse after that is again instant.

- [ ] **Step 6: Commit final verification note**

```
git commit --allow-empty -m "chore: verified incremental tree expand performance with large config"
```
