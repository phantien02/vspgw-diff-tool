import { parseConfig } from './parser.js';

self.onmessage = function(e) {
  try {
    const { text, fileId } = e.data;
    const tree = parseConfig(text);
    self.postMessage({ type: 'success', fileId, tree });
  } catch (err) {
    self.postMessage({ type: 'error', error: err.message, fileId });
  }
};
