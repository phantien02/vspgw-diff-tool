import mammoth from 'mammoth';
import { SYSTEM_TYPES } from '../llm/system-types.js';
import { countChunksPerSystemType } from '../llm/db.js';
import { indexDocument, clearKnowledgeBase } from '../llm/vector-store.js';

export class KnowledgeBaseScreen {
  constructor(container) {
    this.container = container;
    this.render();
  }

  async render() {
    this.container.innerHTML = `
      <div class="kb-screen">
        <h2>Knowledge Base Management</h2>
        <p>Upload vendor documentation (txt, md) to enable AI parameter explanations. Data stays local in your browser via IndexedDB.</p>
        
        <div class="upload-section">
          <h3>Add File to System</h3>
          <div class="form-group row">
            <select id="kb-system-select">
              ${SYSTEM_TYPES.map(s => `<option value="${s.id}">${s.label}</option>`).join('')}
            </select>
            <input type="file" id="kb-file-input" accept=".txt,.md,.csv,.log,.docx" />
            <button id="kb-upload-btn" class="primary-btn">Index File</button>
          </div>
          <div id="kb-progress" style="margin-top: 8px; font-size: 0.9em;"></div>
        </div>

        <div class="status-section" style="margin-top: 30px;">
          <h3>Current Index Status</h3>
          <table id="kb-status-table" class="status-table">
            <thead>
              <tr>
                <th>System Type</th>
                <th>Chunks Indexed</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              <tr><td colspan="3">Loading...</td></tr>
            </tbody>
          </table>
        </div>
      </div>
    `;

    this.bindEvents();
    this.refreshStatus();
  }

  bindEvents() {
    const uploadBtn = this.container.querySelector('#kb-upload-btn');
    const fileInput = this.container.querySelector('#kb-file-input');
    const systemSelect = this.container.querySelector('#kb-system-select');
    const progressDiv = this.container.querySelector('#kb-progress');

    uploadBtn.addEventListener('click', async () => {
      const file = fileInput.files[0];
      if (!file) {
        alert('Please select a file to upload.');
        return;
      }

      const systemId = systemSelect.value;
      uploadBtn.disabled = true;
      progressDiv.textContent = 'Reading file...';

      try {
        let text = '';
        if (file.name.toLowerCase().endsWith('.docx')) {
            progressDiv.textContent = 'Parsing Word document...';
            const arrayBuffer = await file.arrayBuffer();
            const result = await mammoth.extractRawText({ arrayBuffer });
            text = result.value;
        } else {
            text = await file.text();
        }

        progressDiv.textContent = 'Generating embeddings (this may take a while)...';
        
        const count = await indexDocument(systemId, file.name, text, (done, total) => {
          progressDiv.textContent = `Generating embeddings: ${done}/${total} chunks...`;
        });
        
        progressDiv.textContent = `✅ Successfully indexed ${count} chunks for ${systemId}.`;
        fileInput.value = ''; // Reset
        this.refreshStatus();
      } catch (err) {
        console.error(err);
        progressDiv.textContent = `❌ Error: ${err.message}`;
        if (err.message.includes('API key')) {
           progressDiv.textContent += ` (Make sure you configured settings first)`;
        }
      } finally {
        uploadBtn.disabled = false;
      }
    });

    // Handle clear buttons
    const tbody = this.container.querySelector('#kb-status-table tbody');
    tbody.addEventListener('click', async (e) => {
      const btn = e.target.closest('.clear-btn');
      if (btn) {
        const sys = btn.dataset.sys;
        if (confirm(`Are you sure you want to clear all data for ${sys}?`)) {
          btn.disabled = true;
          try {
            await clearKnowledgeBase(sys);
            await this.refreshStatus();
          } catch (err) {
            alert('Failed to clear: ' + err.message);
            btn.disabled = false;
          }
        }
      }
    });
  }

  async refreshStatus() {
    const tbody = this.container.querySelector('#kb-status-table tbody');
    try {
      const counts = await countChunksPerSystemType();
      
      let html = '';
      for (const sys of SYSTEM_TYPES) {
        const count = counts[sys.id] || 0;
        html += `
          <tr>
            <td>${sys.label}</td>
            <td>${count}</td>
            <td>
              <button class="clear-btn danger form-btn" data-sys="${sys.id}" ${count === 0 ? 'disabled' : ''}>Clear</button>
            </td>
          </tr>
        `;
      }
      tbody.innerHTML = html;
    } catch (err) {
      console.error('Failed to load DB stats', err);
      tbody.innerHTML = `<tr><td colspan="3">Failed to load status</td></tr>`;
    }
  }
}
