// src/llm/llm-client.js
import { loadSettings } from './db.js';

const PROVIDERS = {
  openai: {
    baseUrl: 'https://api.openai.com/v1',
    defaultChatModel: 'gpt-4o-mini',
    defaultEmbeddingModel: 'text-embedding-3-small',
  },
  gemini: {
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultChatModel: 'gemini-2.0-flash',
    defaultEmbeddingModel: 'text-embedding-004',
  },
  custom: {
    baseUrl: '', // filled from settings
    defaultChatModel: '',
    defaultEmbeddingModel: '',
  },
};

async function getConfig() {
  const settings = await loadSettings();
  if (!settings) throw new Error('LLM not configured. Please open Settings and enter your API key.');

  const provider = PROVIDERS[settings.provider] || PROVIDERS.custom;
  const baseUrl = settings.provider === 'custom' ? settings.baseUrl : provider.baseUrl;

  return {
    baseUrl: baseUrl.replace(/\/$/, ''),
    apiKey: settings.apiKey,
    chatModel: settings.chatModel || provider.defaultChatModel,
    embeddingModel: settings.embeddingModel || provider.defaultEmbeddingModel,
  };
}

/**
 * Embed a single string. Returns Float32Array.
 * @param {string} text
 * @returns {Promise<Float32Array>}
 */
export async function embedText(text) {
  const { baseUrl, apiKey, embeddingModel } = await getConfig();
  const res = await fetch(`${baseUrl}/embeddings`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ model: embeddingModel, input: text }),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Embedding API error ${res.status}: ${err}`);
  }
  const json = await res.json();
  return new Float32Array(json.data[0].embedding);
}

/**
 * Embed a batch of strings. Returns Float32Array[].
 * Batches in groups of 20 to avoid API limits.
 * @param {string[]} texts
 * @param {(done: number, total: number) => void} [onProgress]
 * @returns {Promise<Float32Array[]>}
 */
export async function embedBatch(texts, onProgress) {
  const BATCH_SIZE = 20;
  const results = [];
  for (let i = 0; i < texts.length; i += BATCH_SIZE) {
    const batch = texts.slice(i, i + BATCH_SIZE);
    const { baseUrl, apiKey, embeddingModel } = await getConfig();
    const res = await fetch(`${baseUrl}/embeddings`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({ model: embeddingModel, input: batch }),
    });
    if (!res.ok) {
      const err = await res.text();
      throw new Error(`Embedding API error ${res.status}: ${err}`);
    }
    const json = await res.json();
    // API returns data sorted by index
    json.data.sort((a, b) => a.index - b.index);
    json.data.forEach(d => results.push(new Float32Array(d.embedding)));
    if (onProgress) onProgress(Math.min(i + BATCH_SIZE, texts.length), texts.length);
  }
  return results;
}

/**
 * Send a chat completion request.
 * @param {Array<{role: string, content: string}>} messages
 * @returns {Promise<string>} assistant reply text
 */
export async function chat(messages) {
  const { baseUrl, apiKey, chatModel } = await getConfig();
  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ model: chatModel, messages }),
  });
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`Chat API error ${res.status}: ${err}`);
  }
  const json = await res.json();
  return json.choices[0].message.content;
}
