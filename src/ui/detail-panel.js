export class DetailPanel {
  constructor(container) {
    this.container = container;
    this.container.innerHTML = `
      <div class="detail-header" style="padding: 12px 16px; border-bottom: 1px solid var(--border-default); background: var(--bg-tertiary); font-family: var(--font-mono); font-size: var(--text-sm);">
        <span id="detail-path">Select a node to view details</span>
      </div>
      <div class="detail-content" style="padding: 16px; flex: 1; overflow: auto; display: flex; gap: 16px;">
        <div id="detail-old" style="flex: 1; font-family: var(--font-mono); white-space: pre-wrap; color: var(--color-removed);"></div>
        <div id="detail-new" style="flex: 1; font-family: var(--font-mono); white-space: pre-wrap; color: var(--color-added);"></div>
      </div>
    `;
    
    this.pathEl = this.container.querySelector('#detail-path');
    this.oldEl = this.container.querySelector('#detail-old');
    this.newEl = this.container.querySelector('#detail-new');
  }

  showNode(node, fullPathLabels) {
    this.pathEl.textContent = fullPathLabels.join(' > ');
    
    // Clear
    this.oldEl.textContent = '';
    this.newEl.textContent = '';
    
    if (node.type === 'key-value' || node.type === 'section' || node.type === 'named-block') {
        if (node.status === 'REMOVED') {
            this.oldEl.textContent = node.valueA !== null ? String(node.valueA) : '(Removed Block)';
        } else if (node.status === 'ADDED') {
            this.newEl.textContent = node.valueB !== null ? String(node.valueB) : '(Added Block)';
        } else if (node.status === 'MODIFIED') {
            this.oldEl.textContent = String(node.valueA);
            this.newEl.textContent = String(node.valueB);
        } else {
            this.oldEl.textContent = String(node.valueA !== null ? node.valueA : '');
            this.newEl.textContent = String(node.valueB !== null ? node.valueB : '');
            this.oldEl.style.color = 'var(--text-primary)';
            this.newEl.style.color = 'var(--text-primary)';
        }
    } else if (node.type === 'array') {
        if (node.arrayDiff) {
            this.oldEl.textContent = node.valueA ? node.valueA.join('\n') : '';
            this.newEl.textContent = node.valueB ? node.valueB.join('\n') : '';
        }
    }
  }
}
