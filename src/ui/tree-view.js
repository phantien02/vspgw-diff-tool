import { VirtualScroller } from './virtual-scroll.js';
import '../styles/tree.css';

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

export class TreeView {
  constructor(container, diffTree) {
    this.container = container;
    this.container.classList.add('tree-container');
    this.diffTree = diffTree;
    
    // State
    this.flatNodes = [];
    this.expandedPaths = new Set();
    this.showDiffOnly = false;
    
    // Default: expand root and first level
    this.expandedPaths.add('0'); // root
    if (this.diffTree.children) {
      this.diffTree.children.forEach((c, i) => this.expandedPaths.add(`0-${i}`));
    }
    
    // Scroller instance
    this.scroller = new VirtualScroller(this.container, this.renderRow.bind(this), 28);
    
    // Build and render
    this.update();
    
    // Global delegation for expand/collapse and select
    this.container.addEventListener('click', (e) => {
        const toggleBtn = e.target.closest('.tree-expand-icon');
        if (toggleBtn) {
            const path = toggleBtn.dataset.path;
            this.toggleExpand(path);
            e.stopPropagation(); // prevent row click
            return;
        }
        
        const row = e.target.closest('.tree-node-row');
        if (row) {
            const path = row.dataset.path;
            // Deselect old
            const oldSelected = this.container.querySelector('.tree-node-row.selected');
            if (oldSelected) oldSelected.classList.remove('selected');
            // Select new
            row.classList.add('selected');
            
            const item = this.flatNodes.find(n => n.path === path);
            if (item) {
                // Determine full path labels
                const pathLabels = this.getPathLabels(path);
                this.onNodeSelected(item.node, pathLabels);
            }
        }
    });
  }
  
  onNodeSelected(node, pathLabels) {
      // Stub to be overridden by App
      console.log('Selected', node, pathLabels);
  }
  
  getPathLabels(pathStr) {
      const parts = pathStr.split('-');
      const labels = [];
      let current = this.diffTree;
      for (let i = 1; i < parts.length; i++) {
          labels.push(current.key || current.identity || '?');
          const idx = parseInt(parts[i], 10);
          if (current.children) {
              current = current.children[idx];
          }
      }
      labels.push(current.key || current.identity || '?');
      return labels;
  }
  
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
  
  toggleDiffMode() {
      this.showDiffOnly = !this.showDiffOnly;
      // Auto-expand everything in diff mode, or reset to root in full mode
      if (this.showDiffOnly) {
          // Flatten all paths that have changes
          this.autoExpandChanges(this.diffTree, '0');
      }
      this.update();
  }
  
  autoExpandChanges(node, path) {
      if (node.status !== 'UNCHANGED' && node.children && node.children.length > 0) {
          this.expandedPaths.add(path);
          node.children.forEach((c, i) => this.autoExpandChanges(c, `${path}-${i}`));
      }
  }
  
  update() {
    // Full rebuild — only called on init, diff-mode change, or new diff load.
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
  
  renderRow(item, index, topPx) {
      const { node, depth, path, hasChildren, isExpanded } = item;
      
      const row = document.createElement('div');
      row.className = `tree-node-row status-${node.status.toLowerCase().replace('_', '-')}`;
      row.style.top = `${topPx}px`;
      row.dataset.path = path;
      
      // Build indents
      let indentHtml = '';
      for (let i = 0; i < depth; i++) {
          indentHtml += `<span class="indent-guide"></span>`;
      }
      
      // Expand arrow
      let expandHtml = '<span class="tree-expand-icon hidden"></span>';
      if (hasChildren) {
          expandHtml = `<span class="tree-expand-icon ${isExpanded ? 'expanded' : ''}" data-path="${path}">▶</span>`;
      }
      
      // Content visualization
      let contentHtml = `<span class="tree-key">${node.key}</span>`;
      
      if (node.identity) {
          // It's a named block (name: identity)
          contentHtml = `<span class="tree-key">${node.key}: </span><span class="tree-value">${node.identity}</span>`;
      } else if (node.type === 'key-value') {
          if (node.status === 'MODIFIED') {
              contentHtml = `<span class="tree-key">${node.key}:</span> <span class="tree-value value-old">${node.valueA}</span><span class="tree-value value-new">${node.valueB}</span>`;
          } else if (node.status === 'ADDED') {
              contentHtml = `<span class="tree-key">${node.key}:</span> <span class="tree-value value-new">${node.valueB}</span>`;
          } else if (node.status === 'REMOVED') {
              contentHtml = `<span class="tree-key">${node.key}:</span> <span class="tree-value value-old">${node.valueA}</span>`;
          } else {
              contentHtml = `<span class="tree-key">${node.key}:</span> <span class="tree-value">${node.valueA}</span>`;
          }
      } else if (node.type === 'array') {
          contentHtml = `<span class="tree-key">${node.key}</span>`;
          if (node.status === 'MODIFIED' && node.arrayDiff) {
              const { added, removed } = node.arrayDiff;
              if (added.length) contentHtml += `<span class="array-hint array-hint-add">+ [${added.join(' ')}]</span>`;
              if (removed.length) contentHtml += `<span class="array-hint array-hint-rem">- [${removed.join(' ')}]</span>`;
          }
      }
      
      row.innerHTML = `${indentHtml}${expandHtml}${contentHtml}`;
      return row;
  }
}
