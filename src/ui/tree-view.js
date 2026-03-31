import { VirtualScroller } from './virtual-scroll.js';
import '../styles/tree.css';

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
    if (this.expandedPaths.has(path)) {
        this.expandedPaths.delete(path);
    } else {
        this.expandedPaths.add(path);
    }
    this.update();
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
      this.flatNodes = [];
      this.flattenTree(this.diffTree, 0, '0');
      this.scroller.setItems(this.flatNodes);
  }
  
  /**
   * Traverse the tree and create a flat list of visible rows
   */
  flattenTree(node, depth, path) {
      // Diff-only filter: skip UNCHANGED blocks
      if (this.showDiffOnly && node.status === 'UNCHANGED') {
          return;
      }
      
      const hasChildren = node.children && node.children.length > 0;
      const isExpanded = this.expandedPaths.has(path);
      
      this.flatNodes.push({
          node,
          depth,
          path,
          hasChildren,
          isExpanded
      });
      
      if (hasChildren && isExpanded) {
          // Specific rule for array diff hints (simplified visualization)
          if (node.type === 'array' && node.arrayDiff) {
              const { added, removed } = node.arrayDiff;
              // Just show them inline for arrays instead of nested nodes
          } else {
              node.children.forEach((child, idx) => {
                  this.flattenTree(child, depth + 1, `${path}-${idx}`);
              });
          }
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
