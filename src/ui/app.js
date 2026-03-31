import { renderUploadScreen } from './file-upload.js';
import { parseConfig } from '../parser/parser.js';
import { diffTrees, countDiffStats } from '../diff/tree-diff.js';
import { TreeView } from './tree-view.js';
import { DetailPanel } from './detail-panel.js';
import { exportJSON, exportCSV } from '../export/exports.js';

export class App {
  constructor(rootElement) {
    this.root = rootElement;
    this.init();
  }

  init() {
    renderUploadScreen(this.root, this.handleFilesLoaded.bind(this));
  }

  handleFilesLoaded(dataA, dataB) {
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
            <div style="display: flex; gap: 8px;">
                <button id="btn-toggle-view" class="btn-primary" style="padding: 4px 12px;">Toggle Diff Only</button>
                <button id="btn-export-json" class="btn-primary" style="padding: 4px 12px; background: var(--bg-hover);">Export JSON</button>
                <button id="btn-export-csv" class="btn-primary" style="padding: 4px 12px; background: var(--bg-hover);">Export CSV</button>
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
                    <div style="padding: 16px; color: var(--text-secondary);">
                        Detail Panel UI goes here (Task 9)
                    </div>
                </footer>
            </div>
        </div>
      </div>
    `;
    
    // Init Panels
    const treeContainer = this.root.querySelector('#tree-panel');
    const treeView = new TreeView(treeContainer, diffTree);
    
    const detailContainer = this.root.querySelector('.detail-panel');
    const detailPanel = new DetailPanel(detailContainer);
    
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
