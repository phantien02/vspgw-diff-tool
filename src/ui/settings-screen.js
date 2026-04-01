// src/ui/settings-screen.js
import { loadSettings, saveSettings } from '../llm/db.js';

export class SettingsScreen {
  constructor(container) {
    this.container = container;
    this.render();
  }

  async render() {
    const settings = (await loadSettings()) || {
      provider: 'openai',
      apiKey: '',
      baseUrl: '',
      chatModel: '',
      embeddingModel: ''
    };

    this.container.innerHTML = `
      <div class="settings-screen">
        <h2>LLM Settings</h2>
        <p>Configure the LLM for RAG-based documentation explanations.</p>
        
        <form id="settings-form">
          <div class="form-group">
            <label>Provider</label>
            <select id="settings-provider">
              <option value="openai" ${settings.provider==='openai'?'selected':''}>OpenAI</option>
              <option value="gemini" ${settings.provider==='gemini'?'selected':''}>Gemini API (via OpenAI compat)</option>
              <option value="custom" ${settings.provider==='custom'?'selected':''}>Custom / Self-hosted</option>
            </select>
          </div>

          <div class="form-group">
            <label>API Key</label>
            <input type="password" id="settings-api-key" value="${settings.apiKey}" placeholder="sk-..." required />
          </div>

          <div id="custom-settings" style="display: ${settings.provider==='custom'?'block':'none'}">
            <div class="form-group">
              <label>Base URL</label>
              <input type="text" id="settings-base-url" value="${settings.baseUrl}" placeholder="http://localhost:11434/v1" />
            </div>
            <div class="form-group">
              <label>Chat Model Name</label>
              <input type="text" id="settings-chat-model" value="${settings.chatModel}" placeholder="llama3" />
            </div>
            <div class="form-group">
              <label>Embedding Model Name</label>
              <input type="text" id="settings-embedding-model" value="${settings.embeddingModel}" placeholder="nomic-embed-text" />
            </div>
          </div>

          <button type="submit" class="primary-btn">Save Settings</button>
          <span id="settings-status"></span>
        </form>
      </div>
    `;

    const form = this.container.querySelector('#settings-form');
    const providerSelect = this.container.querySelector('#settings-provider');
    const customDiv = this.container.querySelector('#custom-settings');

    providerSelect.addEventListener('change', () => {
      customDiv.style.display = providerSelect.value === 'custom' ? 'block' : 'none';
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = form.querySelector('button');
      const status = this.container.querySelector('#settings-status');
      
      btn.disabled = true;
      status.textContent = 'Saving...';

      try {
        await saveSettings({
          provider: providerSelect.value,
          apiKey: this.container.querySelector('#settings-api-key').value,
          baseUrl: this.container.querySelector('#settings-base-url').value,
          chatModel: this.container.querySelector('#settings-chat-model').value,
          embeddingModel: this.container.querySelector('#settings-embedding-model').value,
        });
        status.textContent = '✅ Saved';
        setTimeout(() => { status.textContent = ''; }, 2000);
      } catch (err) {
        status.textContent = '❌ Error saving: ' + err.message;
      } finally {
        btn.disabled = false;
      }
    });
  }
}
