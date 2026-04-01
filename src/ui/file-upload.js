import { SYSTEM_TYPES } from '../llm/system-types.js';

export function renderUploadScreen(container, onFilesReady) {
  let fileA = null;
  let fileB = null;

  container.innerHTML = `
    <div class="upload-screen">
      <div class="upload-header">
        <h1>vSPGW Config Diff Tool</h1>
        <p>Compare telecom configuration trees structurally, immune to formatting changes</p>
      </div>

      <div class="system-select-wrapper" style="text-align: center; margin-bottom: 20px;">
        <label><strong>System Type:</strong></label>
        <select id="diff-system-select" style="padding: 5px; margin-left: 10px;">
          ${SYSTEM_TYPES.map(s => `<option value="${s.id}">${s.label}</option>`).join('')}
        </select>
      </div>

      <div class="upload-zones">
        <!-- Zone A -->
        <div class="upload-zone" id="zone-a">
          <div class="upload-icon">📄</div>
          <h3>File A (Old/Base)</h3>
          <p>Drag file here or click to browse</p>
          <input type="file" id="input-a" accept=".txt,.log,.cfg">
          <div id="info-a" class="file-info" style="display: none;">
             <span class="file-name" id="name-a"></span>
             <span class="file-meta" id="meta-a"></span>
          </div>
        </div>

        <!-- Zone B -->
        <div class="upload-zone" id="zone-b">
          <div class="upload-icon">📄</div>
          <h3>File B (New/Target)</h3>
          <p>Drag file here or click to browse</p>
          <input type="file" id="input-b" accept=".txt,.log,.cfg">
          <div id="info-b" class="file-info" style="display: none;">
             <span class="file-name" id="name-b"></span>
             <span class="file-meta" id="meta-b"></span>
          </div>
        </div>
      </div>

      <button id="btn-compare" class="btn-primary" disabled>Compare configs</button>
    </div>
  `;

  const btnCompare = container.querySelector('#btn-compare');

  function updateCompareButton() {
    btnCompare.disabled = !(fileA && fileB);
  }

  function formatBytes(bytes) {
    if (bytes < 1024) return bytes + " B";
    else if (bytes < 1048576) return (bytes / 1024).toFixed(1) + " KB";
    else return (bytes / 1048576).toFixed(2) + " MB";
  }

  function handleFileSelection(file, zoneId) {
    const isA = (zoneId === 'a');
    if (isA) fileA = file;
    else fileB = file;

    // Read basic info
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target.result;
      const lines = text.split(/\r\n|\r|\n/).length;

      const infoContainer = container.querySelector(`#info-${zoneId}`);
      infoContainer.style.display = 'flex';
      container.querySelector(`#name-${zoneId}`).textContent = file.name;
      container.querySelector(`#meta-${zoneId}`).textContent = `${formatBytes(file.size)} • ${lines} lines`;

      updateCompareButton();
    };
    reader.readAsText(file);
  }

  function setupZone(zoneId) {
    const zone = container.querySelector(`#zone-${zoneId}`);
    const input = container.querySelector(`#input-${zoneId}`);

    zone.addEventListener('click', () => input.click());

    zone.addEventListener('dragover', (e) => {
      e.preventDefault();
      zone.classList.add('drag-over');
    });

    zone.addEventListener('dragleave', (e) => {
      e.preventDefault();
      zone.classList.remove('drag-over');
    });

    zone.addEventListener('drop', (e) => {
      e.preventDefault();
      zone.classList.remove('drag-over');

      if (e.dataTransfer.files.length > 0) {
        handleFileSelection(e.dataTransfer.files[0], zoneId);
      }
    });

    input.addEventListener('change', (e) => {
      if (e.target.files.length > 0) {
        handleFileSelection(e.target.files[0], zoneId);
      }
    });
  }

  setupZone('a');
  setupZone('b');

  btnCompare.addEventListener('click', () => {
    btnCompare.textContent = "Loading...";
    btnCompare.disabled = true;

    // Read texts and pass back
    Promise.all([
      new Promise((res) => {
        const r = new FileReader();
        r.onload = e => res({name: fileA.name, content: e.target.result});
        r.readAsText(fileA);
      }),
      new Promise((res) => {
        const r = new FileReader();
        r.onload = e => res({name: fileB.name, content: e.target.result});
        r.readAsText(fileB);
      })
    ]).then(([dataA, dataB]) => {
      const systemType = container.querySelector('#diff-system-select').value;
      onFilesReady(dataA, dataB, systemType);
    });
  });
}
