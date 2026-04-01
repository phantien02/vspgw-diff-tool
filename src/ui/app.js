// src/ui/app.js
import { renderUploadScreen } from './file-upload.js';
import { parseConfig } from '../parser/parser.js';
import { diffTrees, countDiffStats } from '../diff/tree-diff.js';
import { TreeView } from './tree-view.js';
import { DetailPanel } from './detail-panel.js';
import { exportJSON, exportCSV } from '../export/exports.js';
import { SettingsScreen } from './settings-screen.js';
import { KnowledgeBaseScreen } from './knowledge-base-screen.js';
import { searchKnowledgeBase } from '../llm/vector-store.js';
import { chat } from '../llm/llm-client.js';

export class App {
  constructor(rootElement) {
    this.root = rootElement;
    this.init();
  }

  showModal(screenClass) {
    const overlay = document.createElement('div');
    overlay.className = 'modal-overlay';
    Object.assign(overlay.style, {
      position: 'fixed', top: 0, left: 0, width: '100%', height: '100%',
      backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 9999,
      display: 'flex', alignItems: 'center', justifyContent: 'center'
    });
    
    const content = document.createElement('div');
    content.className = 'modal-content';
    Object.assign(content.style, {
      background: 'var(--bg-primary)',
      padding: '24px',
      borderRadius: '8px',
      width: '80%', maxWidth: '800px',
      maxHeight: '90vh', overflow: 'auto',
      position: 'relative',
      boxShadow: '0 4px 12px rgba(0,0,0,0.15)'
    });

    const closeBtn = document.createElement('button');
    closeBtn.textContent = '✕';
    Object.assign(closeBtn.style, {
      position: 'absolute', top: '16px', right: '16px',
      background: 'none', border: 'none', fontSize: '1.2em', cursor: 'pointer',
      color: 'var(--text-secondary)'
    });
    closeBtn.onclick = () => overlay.remove();
    
    content.appendChild(closeBtn);
    
    const viewContainer = document.createElement('div');
    content.appendChild(viewContainer);
    
    new screenClass(viewContainer);
    
    overlay.appendChild(content);
    document.body.appendChild(overlay);
  }

  renderGlobalNav(container) {
    const nav = document.createElement('div');
    nav.style.cssText = 'position: absolute; top: 16px; right: 16px; display: flex; gap: 8px; z-index: 100;';
    nav.innerHTML = `
      <button id="btn-kb" class="secondary-btn" style="padding: 6px 12px; cursor: pointer;">📚 Knowledge Base</button>
      <button id="btn-settings" class="secondary-btn" style="padding: 6px 12px; cursor: pointer;">⚙️ Settings</button>
    `;
    container.appendChild(nav);
    nav.querySelector('#btn-kb').onclick = () => this.showModal(KnowledgeBaseScreen);
    nav.querySelector('#btn-settings').onclick = () => this.showModal(SettingsScreen);
  }

  init() {
    this.root.innerHTML = '';
    
    const uploadContainer = document.createElement('div');
    uploadContainer.style.height = '100%';
    this.root.appendChild(uploadContainer);

    this.renderGlobalNav(this.root);

    renderUploadScreen(uploadContainer, this.handleFilesLoaded.bind(this));
  }

  handleFilesLoaded(dataA, dataB, systemType) {
    this.systemType = systemType || 'ggsn-vht';

    this.root.innerHTML = `
      <div class="app-loading">
        <h1>Processing Configurations...</h1>
        <p id="progress-text">Parsing File A (Base)...</p>
      </div>
    `;

    const progressEl = this.root.querySelector('#progress-text');

    const parserWorkerA = new Worker(new URL('../parser/parser.worker.js', import.meta.url), { type: 'module' });
    const parserWorkerB = new Worker(new URL('../parser/parser.worker.js', import.meta.url), { type: 'module' });
    const diffWorker = new Worker(new URL('../diff/diff.worker.js', import.meta.url), { type: 'module' });

    let treeA = null;
    let treeB = null;

    const onParseComplete = () => {
        if (treeA && treeB) {
            progressEl.textContent = 'Diffing configurations...';
            diffWorker.postMessage({ treeA, treeB });
        }
    };

    parserWorkerA.onmessage = (e) => {
        if (e.data.type === 'success') {
            treeA = e.data.tree;
            progressEl.textContent = 'Parsing File B (Target)...';
            onParseComplete();
        } else {
            alert('Error parsing File A: ' + e.data.error);
            this.init();
        }
        parserWorkerA.terminate();
    };

    parserWorkerB.onmessage = (e) => {
        if (e.data.type === 'success') {
            treeB = e.data.tree;
            onParseComplete();
        } else {
            alert('Error parsing File B: ' + e.data.error);
            this.init();
        }
        parserWorkerB.terminate();
    };

    diffWorker.onmessage = (e) => {
        if (e.data.type === 'success') {
            progressEl.textContent = 'Rendering UI...';
            setTimeout(() => {
                this.buildMainUI(dataA.name, dataB.name, e.data.diffResult, e.data.stats);
                diffWorker.terminate();
            }, 50);
        } else {
            alert('Error diffing: ' + e.data.error);
            this.init();
        }
    };

    // Start Parse
    parserWorkerA.postMessage({ text: dataA.content, fileId: 'A' });
    parserWorkerB.postMessage({ text: dataB.content, fileId: 'B' });
  }

  buildMainUI(nameA, nameB, diffTree, stats) {
    this.root.innerHTML = `
      <div class="app-container">
        <!-- Toolbar -->
        <header class="toolbar">
            <div>
                <strong>vSPGW Diff Tool</strong>
            </div>
            <div>
                File A: <span style="margin-right:16px">${nameA}</span>
                File B: <span>${nameB}</span>
            </div>
            <div style="display: flex; gap: 8px;" id="toolbar-actions">
                <button id="btn-toggle-view" class="btn-primary" style="padding: 4px 12px; cursor: pointer;">Toggle Diff Only</button>
                <button id="btn-export-json" class="btn-primary" style="padding: 4px 12px; background: var(--bg-hover); cursor: pointer;">Export JSON</button>
                <button id="btn-export-csv" class="btn-primary" style="padding: 4px 12px; background: var(--bg-hover); cursor: pointer;">Export CSV</button>
            </div>
        </header>
        
        <!-- Main Layout -->
        <div class="main-content">
            <!-- Sidebar -->
            <aside class="sidebar">
                <div style="padding: 16px;">
                    <h3>Summary</h3>
                    <div style="margin-top: 16px; font-size: 14px; line-height: 2;">
                        <div>Total Elements: ${stats.total}</div>
                        <div style="color: var(--color-modified);">Modified: ${stats.modified}</div>
                        <div style="color: var(--color-added);">Added: ${stats.added}</div>
                        <div style="color: var(--color-removed);">Removed: ${stats.removed}</div>
                        <div style="color: var(--text-secondary);">Unchanged: ${stats.unchanged}</div>
                    </div>
                </div>
            </aside>
            
            <!-- Diff Area -->
            <div class="diff-area">
                <!-- Tree Panel -->
                <main id="tree-panel" class="tree-panel">
                </main>
                
                <!-- Detail Panel -->
                <footer class="detail-panel">
                </footer>
            </div>
        </div>
      </div>
    `;
    
    // Nav in Main UI
    const toolbarActions = this.root.querySelector('#toolbar-actions');
    const kbBtn = document.createElement('button');
    kbBtn.className = 'secondary-btn';
    kbBtn.style.padding = '4px 12px';
    kbBtn.style.cursor = 'pointer';
    kbBtn.textContent = '📚 K.B.';
    kbBtn.onclick = () => this.showModal(KnowledgeBaseScreen);
    
    const settingsBtn = document.createElement('button');
    settingsBtn.className = 'secondary-btn';
    settingsBtn.style.padding = '4px 12px';
    settingsBtn.style.cursor = 'pointer';
    settingsBtn.textContent = '⚙️ Settings';
    settingsBtn.onclick = () => this.showModal(SettingsScreen);
    
    toolbarActions.appendChild(kbBtn);
    toolbarActions.appendChild(settingsBtn);
    
    // Init Panels
    const treeContainer = this.root.querySelector('#tree-panel');
    const treeView = new TreeView(treeContainer, diffTree);
    
    const detailContainer = this.root.querySelector('.detail-panel');
    // Set up LLM Explain Request handler
    const detailPanel = new DetailPanel(detailContainer, async (key) => {
      try {
        const chunks = await searchKnowledgeBase(key, this.systemType, 3);
        const contextText = chunks.map(c => c.text).join('\\n---\\n');
        
        const prompt = \`You are a telecom configuration expert analyzing a parameter in a \${this.systemType} system.
Please explain the following configuration parameter: "\${key}"

Use the following context from the vendor documentation if relevant:
\${contextText}

Provide a concise, direct explanation of what this parameter does and any important notes. Format with markdown.\`;

        const reply = await chat([{ role: 'user', content: prompt }]);
        // Naive markdown bold rendering to HTML
        const htmlReply = reply.replace(/\\*\\*(.*?)\\*\\*/g, '<strong>$1</strong>').replace(/\\n/g, '<br/>');
        detailPanel.showExplanation('<strong>💡 AI Explanation:</strong><br/>' + htmlReply);
      } catch (err) {
        detailPanel.showExplanation(\`<span style="color:var(--color-removed)">❌ Error generating explanation: \${err.message}</span>\`);
      }
    });
    
    // Connect them
    treeView.onNodeSelected = (node, pathLabels) => {
        detailPanel.showNode(node, pathLabels);
    };
    
    // Wire up toolbar buttons
    this.root.querySelector('#btn-toggle-view').addEventListener('click', () => {
        treeView.toggleDiffMode();
    });
    
    this.root.querySelector('#btn-export-json').addEventListener('click', () => {
        exportJSON(diffTree, stats, nameA, nameB);
    });
    
    this.root.querySelector('#btn-export-csv').addEventListener('click', () => {
        exportCSV(diffTree, nameB);
    });
  }
}
