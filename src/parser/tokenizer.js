/**
 * Tokenize vSPGW config text into structured tokens.
 *
 * Token types:
 * - SECTION:   section header (no colon with value, no bracket) e.g. "sgw"
 * - KEY_VALUE: key-value pair e.g. "qci-1: ef"
 * - ARRAY:     array value e.g. "shared-ip-pool [ item1 item2 ]"
 * - SEPARATOR: block separator "!"
 *
 * @param {string} text - Raw config file content
 * @returns {Array<{type: string, indent: number, key: string, value: any, line: number}>}
 */
export function tokenize(text) {
  const lines = text.split('\n');
  const tokens = [];

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i].replace(/\r$/, ''); // Strip \r from Windows line endings
    const lineNum = i + 1;

    // Skip blank lines
    if (rawLine.trim() === '') continue;

    // Skip header line: starts with [ and contains "show running-config"
    if (rawLine.trim().startsWith('[') && rawLine.includes('show running-config')) continue;

    // Count leading spaces for indent level
    const indent = rawLine.length - rawLine.trimStart().length;
    const content = rawLine.trim();

    // Separator: line is just "!"
    if (content === '!') {
      tokens.push({ type: 'SEPARATOR', indent, key: '!', value: null, line: lineNum });
      continue;
    }

    // Array: key followed by [ items ]
    const arrayMatch = content.match(/^(.+?)\s+\[\s*(.*?)\s*\]$/);
    if (arrayMatch) {
      const key = arrayMatch[1].trim();
      const rawItems = arrayMatch[2].trim();
      const items = rawItems === '' ? [] : rawItems.split(/\s+/);
      tokens.push({ type: 'ARRAY', indent, key, value: items, line: lineNum });
      continue;
    }

    // Key-Value: contains ":" followed by a value
    // Use first colon as separator (value can contain colons)
    const colonIdx = content.indexOf(':');
    if (colonIdx > 0 && colonIdx < content.length - 1) {
      const key = content.substring(0, colonIdx).trim();
      const value = content.substring(colonIdx + 1).trim();
      if (value.length > 0) {
        tokens.push({ type: 'KEY_VALUE', indent, key, value, line: lineNum });
        continue;
      }
    }

    // Section header: no colon with value, no bracket
    // Also handles "key:" with no value — treated as section
    const sectionKey = content.endsWith(':') ? content.slice(0, -1).trim() : content;
    tokens.push({ type: 'SECTION', indent, key: sectionKey, value: null, line: lineNum });
  }

  return tokens;
}
