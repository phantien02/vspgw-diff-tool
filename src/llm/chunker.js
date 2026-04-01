// src/llm/chunker.js

/**
 * Split raw text into overlapping chunks suitable for embedding.
 *
 * Strategy: split on paragraph boundaries (\n\n) first, then on
 * sentence boundaries (. ! ?) to stay under targetChars.
 * Overlap is achieved by re-including the last `overlapChars` of the
 * previous chunk at the start of the next.
 *
 * @param {string} text - raw document text
 * @param {{ targetChars?: number, overlapChars?: number }} options
 * @returns {string[]} array of chunk strings
 */
export function chunkText(text, { targetChars = 1500, overlapChars = 200 } = {}) {
  // Normalise line endings
  const normalised = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  // Split into paragraphs first
  const paragraphs = normalised.split(/\n{2,}/).map(p => p.trim()).filter(Boolean);

  const chunks = [];
  let current = '';

  for (const para of paragraphs) {
    if ((current + '\n\n' + para).length <= targetChars) {
      current = current ? current + '\n\n' + para : para;
    } else {
      // Current chunk is full — save it
      if (current) {
        chunks.push(current.trim());
        // Start next chunk with overlap from end of current
        const overlap = current.slice(-overlapChars);
        current = overlap + '\n\n' + para;
      } else {
        // Single paragraph bigger than targetChars — split by sentence
        const sentences = para.match(/[^.!?]+[.!?]+/g) || [para];
        for (const sentence of sentences) {
          if ((current + ' ' + sentence).length <= targetChars) {
            current = current ? current + ' ' + sentence : sentence;
          } else {
            if (current) chunks.push(current.trim());
            current = current.slice(-overlapChars) + ' ' + sentence;
          }
        }
      }
    }
  }

  if (current.trim()) chunks.push(current.trim());

  return chunks;
}
