/**
 * Match children nodes between two trees.
 * Phase 1: Match by identity (name)
 * Phase 2: Match unnamed by key + position
 * Phase 3: Remaining -> onlyA (removed) / onlyB (added)
 *
 * @param {TreeNode[]} childrenA
 * @param {TreeNode[]} childrenB
 * @returns {{ matched: {a, b}[], onlyA: TreeNode[], onlyB: TreeNode[] }}
 */
export function matchChildren(childrenA, childrenB) {
  const matched = [];
  const usedA = new Set();
  const usedB = new Set();

  // Phase 1: Match by identity
  for (let i = 0; i < childrenA.length; i++) {
    if (childrenA[i].identity == null) continue;
    for (let j = 0; j < childrenB.length; j++) {
      if (usedB.has(j)) continue;
      if (childrenB[j].identity === childrenA[i].identity) {
        matched.push({ a: childrenA[i], b: childrenB[j] });
        usedA.add(i);
        usedB.add(j);
        break;
      }
    }
  }

  // Phase 2: Match unnamed by key + position
  const unmatchedA = childrenA
    .map((c, i) => ({ node: c, idx: i }))
    .filter(x => !usedA.has(x.idx) && x.node.identity == null);
  const unmatchedB = childrenB
    .map((c, j) => ({ node: c, idx: j }))
    .filter(x => !usedB.has(x.idx) && x.node.identity == null);

  // Try to match by key first
  for (const itemA of unmatchedA) {
    if (usedA.has(itemA.idx)) continue;
    for (const itemB of unmatchedB) {
      if (usedB.has(itemB.idx)) continue;
      if (itemA.node.key === itemB.node.key) {
        matched.push({ a: itemA.node, b: itemB.node });
        usedA.add(itemA.idx);
        usedB.add(itemB.idx);
        break;
      }
    }
  }

  // Phase 3: Remaining -> positional fallback for truly unnamed
  const stillUnmatchedA = childrenA
    .map((c, i) => ({ node: c, idx: i }))
    .filter(x => !usedA.has(x.idx));
  const stillUnmatchedB = childrenB
    .map((c, j) => ({ node: c, idx: j }))
    .filter(x => !usedB.has(x.idx));

  const posLen = Math.min(stillUnmatchedA.length, stillUnmatchedB.length);
  for (let p = 0; p < posLen; p++) {
    matched.push({ a: stillUnmatchedA[p].node, b: stillUnmatchedB[p].node });
    usedA.add(stillUnmatchedA[p].idx);
    usedB.add(stillUnmatchedB[p].idx);
  }

  const onlyA = childrenA.filter((_, i) => !usedA.has(i));
  const onlyB = childrenB.filter((_, j) => !usedB.has(j));

  return { matched, onlyA, onlyB };
}
