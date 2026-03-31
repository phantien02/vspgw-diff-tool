/**
 * Build a tree structure from tokenized vSPGW config.
 *
 * Uses indent levels to determine parent-child relationships and
 * ! separators to detect sibling named blocks.
 *
 * @param {Array<{type: string, indent: number, key: string, value: any, line: number}>} tokens
 * @returns {TreeNode} Root node of the config tree
 */
export function buildTree(tokens) {
  if (tokens.length === 0) {
    return createNode('root', 'section', 0, 0);
  }

  const root = createNode(tokens[0].key, 'section', tokens[0].indent, tokens[0].line);

  // Stack of { node, indent } to track current parent chain
  const stack = [{ node: root, indent: tokens[0].indent }];

  let i = 1;
  while (i < tokens.length) {
    const token = tokens[i];

    // Check if this starts a named-block sequence:
    // A "name: xxx" token that is followed by more properties at same indent,
    // possibly separated by ! for multiple blocks.
    if (token.type === 'KEY_VALUE' && token.key === 'name') {
      // Find the correct parent for this indent level
      popStackToParent(stack, token.indent);
      const parent = stack[stack.length - 1].node;

      // Consume all named blocks at this indent level
      i = consumeNamedBlocks(tokens, i, parent, stack);
      continue;
    }

    if (token.type === 'SEPARATOR') {
      i++;
      continue;
    }

    // Pop stack to find the correct parent
    popStackToParent(stack, token.indent);
    const parent = stack[stack.length - 1].node;

    const node = createNodeFromToken(token);
    parent.children.push(node);

    // Sections can have children, push onto stack
    if (token.type === 'SECTION') {
      stack.push({ node, indent: token.indent });
    }

    i++;
  }

  return root;
}

/**
 * Consume a sequence of named blocks starting at position i.
 * Named blocks are sequences of properties (starting with name:)
 * separated by ! at the same indent level.
 *
 * @returns {number} Next token index after all named blocks consumed
 */
function consumeNamedBlocks(tokens, startIdx, parent, outerStack) {
  let i = startIdx;
  const blockIndent = tokens[i].indent;

  while (i < tokens.length) {
    const token = tokens[i];

    // If we've moved to a lower indent (parent level), stop
    if (token.indent < blockIndent) break;

    // If same indent but not name: and not !, it's a sibling section, stop
    if (token.indent === blockIndent && token.type !== 'KEY_VALUE' && 
        token.type !== 'ARRAY' && token.type !== 'SEPARATOR' &&
        token.key !== 'name') {
      break;
    }

    // Skip separators between blocks
    if (token.type === 'SEPARATOR') {
      i++;
      continue;
    }

    // Start a new named block (must begin with name:)
    if (token.type === 'KEY_VALUE' && token.key === 'name') {
      const block = createNode(token.value, 'named-block', token.indent, token.line);
      block.identity = token.value;
      block.properties = {};

      // Add name as first property
      block.properties['name'] = token.value;
      block.children.push(createNodeFromToken(token));
      i++;

      // Consume all properties and sub-sections of this block
      while (i < tokens.length) {
        const prop = tokens[i];

        // Separator at block indent = end of this block
        if (prop.type === 'SEPARATOR' && prop.indent === blockIndent) {
          break;
        }

        // Token at same or lower indent than block = end of block
        if (prop.indent <= blockIndent && prop.type !== 'SEPARATOR') {
          // If it's a name: at same indent, it's the next block (no ! separator)
          if (prop.indent === blockIndent && prop.key === 'name') break;
          // Otherwise it's a different section at parent level
          if (prop.indent < blockIndent) break;
          // Same indent, not name → still part of this block's properties
        }

        if (prop.type === 'KEY_VALUE') {
          block.properties[prop.key] = prop.value;
          block.children.push(createNodeFromToken(prop));
          i++;
        } else if (prop.type === 'ARRAY') {
          block.properties[prop.key] = prop.value;
          block.children.push(createNodeFromToken(prop));
          i++;
        } else if (prop.type === 'SECTION') {
          // Sub-section within a named block (e.g., apn-list inside spgwdp-instance)
          const subSection = createNodeFromToken(prop);
          block.children.push(subSection);
          
          // Push to handle nested content
          const subStack = [{ node: subSection, indent: prop.indent }];
          i++;
          
          // Process sub-section children
          while (i < tokens.length) {
            const sub = tokens[i];
            if (sub.indent <= prop.indent) break;
            
            // Handle nested named blocks within sub-section
            if (sub.type === 'KEY_VALUE' && sub.key === 'name') {
              popStackToParent(subStack, sub.indent);
              const subParent = subStack[subStack.length - 1].node;
              i = consumeNamedBlocks(tokens, i, subParent, subStack);
              continue;
            }
            
            if (sub.type === 'SEPARATOR') {
              i++;
              continue;
            }
            
            popStackToParent(subStack, sub.indent);
            const subParent = subStack[subStack.length - 1].node;
            const subNode = createNodeFromToken(sub);
            subParent.children.push(subNode);
            
            if (sub.type === 'SECTION') {
              subStack.push({ node: subNode, indent: sub.indent });
            }
            i++;
          }
        } else {
          i++;
        }
      }

      parent.children.push(block);
      continue;
    }

    // Property at block indent but not name: — shouldn't happen in well-formed config
    // but handle gracefully
    i++;
  }

  return i;
}

/**
 * Pop stack entries until we find a suitable parent for the given indent.
 */
function popStackToParent(stack, indent) {
  while (stack.length > 1 && stack[stack.length - 1].indent >= indent) {
    stack.pop();
  }
}

/**
 * Create a new tree node.
 */
function createNode(key, type, indent, line) {
  return {
    key,
    type,
    indent,
    sourceLine: line,
    identity: null,
    value: null,
    children: [],
    properties: null
  };
}

/**
 * Create a tree node from a token.
 */
function createNodeFromToken(token) {
  const typeMap = {
    'KEY_VALUE': 'key-value',
    'ARRAY': 'array',
    'SECTION': 'section'
  };

  return {
    key: token.key,
    type: typeMap[token.type] || 'unknown',
    indent: token.indent,
    sourceLine: token.line,
    identity: null,
    value: token.value,
    children: [],
    properties: null
  };
}
