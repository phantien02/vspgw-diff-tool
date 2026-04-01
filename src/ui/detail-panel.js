export class DetailPanel {
  constructor(container, onExplainRequested) {
    this.container = container;
    this.onExplainRequested = onExplainRequested;
    this.container.innerHTML = `
      <div class="detail-header" style="padding: 12px 16px; border-bottom: 1px solid var(--border-default); background: var(--bg-tertiary); display: flex; justify-content: space-between; align-items: center;">
        <span id="detail-path" style="font-family: var(--font-mono); font-size: var(--text-sm);">Select a node to view details</span>
        <button id="btn-explain" class="secondary-btn" style="display:none; padding: 4px 8px; font-size: 0.9em; cursor: pointer;">✨ Explain</button>
      </div>
      <div class="detail-content" style="padding: 16px; flex: 1; overflow: auto; display: flex; flex-direction: column; gap: 16px;">
        <div style="display: flex; gap: 16px;">
          <div id="detail-old" style="flex: 1; font-family: var(--font-mono); white-space: pre-wrap; color: var(--color-removed);"></div>
          <div id="detail-new" style="flex: 1; font-family: var(--font-mono); white-space: pre-wrap; color: var(--color-added);"></div>
        </div>
        <div id="detail-llm-result" style="display:none; padding: 12px; background: var(--bg-secondary); border: 1px solid var(--border-default); border-radius: 4px; font-family: sans-serif; line-height: 1.5; font-size: 0.9em;"></div>
      </div>
    `;
    
    this.pathEl = this.container.querySelector('#detail-path');
    this.oldEl = this.container.querySelector('#detail-old');
    this.newEl = this.container.querySelector('#detail-new');
    this.explainBtn = this.container.querySelector('#btn-explain');
    this.llmResultEl = this.container.querySelector('#detail-llm-result');

    this.currentNodeKey = null;
    this.explainBtn.addEventListener('click', () => {
      if (this.onExplainRequested && this.currentNodeKey) {
         this.showExplanation('<i>Loading explanation...</i>');
         this.onExplainRequested(this.currentNodeKey);
      }
    });
  }

  showExplanation(htmlStr) {
    this.llmResultEl.style.display = 'block';
    this.llmResultEl.innerHTML = htmlStr;
  }

  showNode(node, fullPathLabels) {
    this.pathEl.textContent = fullPathLabels.join(' > ');
    this.llmResultEl.style.display = 'none';
    this.llmResultEl.innerHTML = '';
    
    // Clear
    this.oldEl.textContent = '';
    this.newEl.textContent = '';

    if (node.key) {
        this.currentNodeKey = node.key;
        this.explainBtn.style.display = 'block';
    } else {
        this.currentNodeKey = null;
        this.explainBtn.style.display = 'none';
    }
    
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
