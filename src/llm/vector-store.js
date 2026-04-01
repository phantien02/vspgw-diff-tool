// src/llm/vector-store.js
import { saveChunks, getChunksBySystemType, deleteChunksBySystemType } from './db.js';
import { embedBatch } from './llm-client.js';
import { chunkText } from './chunker.js';

/**
 * Compute cosine similarity between two Float32Arrays.
 * @param {Float32Array} a
 * @param {Float32Array} b
 * @returns {number} similarity in [-1, 1]
 */
export function cosineSimilarity(a, b) {
  let dot = 0, magA = 0, magB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    magA += a[i] * a[i];
    magB += b[i] * b[i];
  }
  const mag = Math.sqrt(magA) * Math.sqrt(magB);
  return mag === 0 ? 0 : dot / mag;
}

/**
 * Find top-k most similar chunks to a query vector.
 * @param {Float32Array} queryVector
 * @param {Array<{text: string, vector: Float32Array, [key: string]: any}>} chunks
 * @param {number} k
 * @returns {Array} top-k chunks sorted by similarity descending
 */
export function findTopK(queryVector, chunks, k = 3) {
  const scored = chunks.map(chunk => ({
    ...chunk,
    score: cosineSimilarity(queryVector, chunk.vector),
  }));
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, k);
}

/**
 * Index a document: chunk, embed, and save to IndexedDB.
 * @param {string} system_type - e.g. 'ggsn-vht'
 * @param {string} source_file - filename for reference
 * @param {string} rawText - full document text
 * @param {(done: number, total: number) => void} [onProgress]
 */
export async function indexDocument(system_type, source_file, rawText, onProgress) {
  const textChunks = chunkText(rawText);
  const vectors = await embedBatch(textChunks, onProgress);

  const records = textChunks.map((text, i) => ({
    system_type,
    source_file,
    chunk_index: i,
    text,
    vector: vectors[i],
  }));

  await saveChunks(records);
  return records.length;
}

/**
 * Search the knowledge base for a given system type.
 * @param {string} queryText - the parameter name or short description to look up
 * @param {string} system_type
 * @param {number} k - number of results
 * @returns {Promise<Array>} top-k chunk objects with score
 */
export async function searchKnowledgeBase(queryText, system_type, k = 3) {
  const { embedText } = await import('./llm-client.js');
  const queryVector = await embedText(queryText);
  const allChunks = await getChunksBySystemType(system_type);

  if (allChunks.length === 0) {
    throw new Error(`No knowledge base found for system type "${system_type}". Please upload documentation first.`);
  }

  return findTopK(queryVector, allChunks, k);
}

/** Delete all indexed documents for a system type. */
export { deleteChunksBySystemType as clearKnowledgeBase };
