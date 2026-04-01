# Design: Performance Optimization & LLM RAG Integration

## Background

The vSPGW Diff Tool is a Vanilla JS + Vite SPA that compares large telecom config files (up to ~10 MB, ~100k+ nodes) using a tree-aware diff engine. Two improvements are required:

1. **Performance:** Expanding a tree node causes a multi-second freeze because the entire flat node list is rebuilt from scratch on every click.
2. **LLM RAG:** Users need to upload vendor documentation and get AI-powered explanations of config parameters, scoped to the correct system type (GGSN-VHT, GGSN-Ericsson, IMS, MSC, etc.).

---

## Part 1: Tree Performance Optimization

### Problem

`toggleExpand()` currently:
1. Rebuilds `flatNodes[]` by traversing the **entire tree** from root — O(total nodes)
2. Hands the full array to VirtualScroller which clears and re-renders DOM

With 100k+ nodes, step 1 alone takes 2–5 seconds and blocks the main thread.

### Solution: Incremental Splice

Replace full-rebuild with targeted in-place mutation of `flatNodes[]`:

**On expand (node at index `i`, depth `d`):**
```
rows = flattenSubtree(node.children, d+1, path)   // only the direct subtree
flatNodes.splice(i + 1, 0, ...rows)               // insert after parent
scroller.setItems(flatNodes)
```

**On collapse (node at index `i`, depth `d`):**
```
count = number of consecutive rows after i where row.depth > d  // all descendants
flatNodes.splice(i + 1, count)                    // remove them
scroller.setItems(flatNodes)
```

This reduces expand/collapse from **O(total nodes)** to **O(subtree children)** — effectively instant for real-world usage patterns where users open one branch at a time.

### Files Changed

#### `src/ui/tree-view.js`
- Add `flattenSubtree(children, depth, basePath)` — a pure function that returns an array of `{node, depth, path, hasChildren, isExpanded}` rows for a subtree, without modifying `this.flatNodes`.
- Refactor `toggleExpand(path)`:
  - Find the node's current index in `flatNodes` by path.
  - Either splice in children (expand) or splice out descendants (collapse).
  - Call `scroller.setItems(flatNodes)` directly — no full `update()`.
- Keep `update()` (full rebuild) only for:
  - Initial render
  - `toggleDiffMode()` (changes which nodes are visible globally)
  - `setDiffTree()` (new diff loaded)

#### `src/ui/virtual-scroll.js`
- No changes needed.

---

## Part 2: LLM RAG Integration

### Architecture Overview

```
[Knowledge Base Management]        [Config Comparison Session]
  Upload PDF / TXT / DOCX            Upload File A + B
  Select System Type                 Select System Type
       ↓                                   ↓
  Chunk text (512 tokens)           Click a tree node
  Call Embedding API                     ↓
  Store {chunk, vector} in          Embed param name
  IndexedDB[system_type]            Cosine similarity search
                                    Top-3 matching chunks
                                         ↓
                                    Build prompt → LLM API
                                    Display explanation in Detail Panel
```

### System Types

The following system types are supported initially. Users cannot add new types in v1.

| Code | Display Name |
|---|---|
| `ggsn-vht` | GGSN (VHT) |
| `ggsn-ericsson` | GGSN (Ericsson) |
| `ims-vht` | IMS (VHT) |
| `ims-ericsson` | IMS (Ericsson) |
| `msc` | MSC |

### LLM Providers

Configurable via Settings screen:

| Field | Description |
|---|---|
| Provider | `openai` \| `gemini` \| `custom` |
| API Key | Bearer token |
| Base URL | Only for `custom` — e.g., `http://internal-llm.company.vn/v1` |
| Chat Model | e.g., `gpt-4o`, `gemini-2.0-flash`, `llama3` |
| Embedding Model | e.g., `text-embedding-3-small`, `text-embedding-004` |

For `custom` endpoints, the app targets the OpenAI-compatible REST format (`/v1/embeddings`, `/v1/chat/completions`).

### Storage Schema (IndexedDB)

**Database:** `vspgw-llm-db`

**Object Store: `settings`**
```
{
  id: 'config',          // single record
  provider: string,
  apiKey: string,
  baseUrl: string,
  chatModel: string,
  embeddingModel: string
}
```

**Object Store: `knowledge_chunks`**
```
{
  id: auto-increment,
  system_type: string,   // 'ggsn-vht', 'ims-ericsson', etc.
  source_file: string,   // original filename
  chunk_index: number,
  text: string,          // the raw chunk text (512 token target)
  vector: Float32Array   // embedding vector
}
```

Indexed by `system_type` for efficient per-system queries.

### Components

#### New: `src/llm/` module

| File | Responsibility |
|---|---|
| `llm-client.js` | Wraps fetch calls to LLM API (chat + embeddings). Reads settings from IndexedDB. |
| `chunker.js` | Splits raw text into overlapping chunks (~512 tokens, 50-token overlap). |
| `embedder.js` | Calls embedding API for a list of chunks; returns `Float32Array[]`. |
| `vector-store.js` | IndexedDB CRUD for `knowledge_chunks`. `search(query_vector, system_type, top_k)` returns top-k chunks by cosine similarity. |

#### New: `src/ui/knowledge-base-screen.js`

Screen accessible from toolbar. Features:
- List indexed system types with chunk counts.
- Upload button: accepts `.txt`, `.pdf` (if PDF.js added), `.docx` (text extraction).
- System type selector dropdown.
- Progress indicator during chunking + embedding.
- Delete button per system type.

> **Note:** PDF parsing requires `pdf.js` library. DOCX requires `mammoth.js`. These are added as devDependencies. If complexity is a concern, v1 can support `.txt` only and add PDF/DOCX in a follow-up.

#### Modified: `src/ui/file-upload.js`

Add a **System Type** dropdown for each uploaded file. The selected value is passed to `App` and stored in session state. If no knowledge base exists for the selected type, LLM features are disabled (greyed out) with a tooltip.

#### New: `src/ui/settings-screen.js`

Accessible from toolbar. A form with all LLM provider fields. Saves to IndexedDB on submit. Includes a **Test Connection** button that calls `/v1/models` or a simple embedding probe.

#### Modified: `src/ui/detail-panel.js`

- Add **"✨ Explain"** button below the parameter name/value display.
- On click: show a loading spinner.
- On result: render a styled explanation card below the existing diff view.
- Explanation card shows: LLM response text + source chunk reference (file name, chunk index).
- If LLM is not configured, button shows "Configure LLM" and opens settings.

#### Modified: `src/ui/app.js`

- Add routing/navigation between: Upload screen, Main diff screen, Knowledge Base screen, Settings screen.
- Pass `system_type` selection through to `DetailPanel`.

### RAG Prompt Template

```
You are a technical assistant for telecom network configuration.
The user is inspecting a config parameter from a {system_type} system.

Parameter: {key}
Current value: {value}

Context from vendor documentation:
---
{chunk_1}
---
{chunk_2}
---
{chunk_3}
---

Explain what this parameter does, its typical values, and any
implications of the current value shown. Be concise (3–5 sentences).
Reply in Vietnamese.
```

---

## Verification Plan

### Performance
- Load a 10 MB config file.
- Expand a top-level section → response must be < 100ms (perceptually instant).
- Expand deeply nested nodes repeatedly → no freeze, no jank.
- Toggle diff-mode → acceptable rebuild time (full rebuild still used here, acceptable since it's not a hot path).

### LLM RAG
- Upload a sample `.txt` doc for `ggsn-vht`.
- Select `GGSN (VHT)` when loading a config file.
- Click a known parameter → explanation matches documentation content.
- Switch to `ims-vht` system type → LLM searches IMS knowledge base, not GGSN.
- Test with custom endpoint URL pointing to company's internal LLM.
- Disconnect internet → confirm previously-indexed knowledge base still searchable; only LLM call fails gracefully with error message.
