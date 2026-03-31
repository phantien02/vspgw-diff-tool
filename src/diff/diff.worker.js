import { diffTrees, countDiffStats } from './tree-diff.js';

self.onmessage = function(e) {
  try {
    const { treeA, treeB } = e.data;
    const diffResult = diffTrees(treeA, treeB);
    const stats = countDiffStats(diffResult);
    self.postMessage({ type: 'success', diffResult, stats });
  } catch (err) {
    self.postMessage({ type: 'error', error: err.message });
  }
};
