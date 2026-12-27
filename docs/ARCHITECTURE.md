# Architecture & Implementation

This document describes the technical architecture, Parchment data model, Mermaid rendering lifecycle, build setup, and testing strategy for the Quill Mermaid Module.

## System Overview

```mermaid
flowchart LR
    Toolbar[Toolbar Template Picker] --> Module[MermaidModule]
    Clipboard[Clipboard / Paste Matchers] --> Module
    CodeBlock[mermaid Code Block Detector] --> Module
    Module --> Blot[MermaidBlot BlockEmbed]
    Blot --> EditorUI[Code Editor View]
    Blot --> PreviewUI[Preview / Zoom / Fullscreen View]
    PreviewUI --> Renderer[Async Mermaid Renderer]
```

The module integrates with Quill v2 through four extension points:
1. **Parchment Blot (`MermaidBlot`)**: Owns the DOM container, Delta serialization, and per-block interactive UI.
2. **Quill Module (`MermaidModule`)**: Wires up configuration, toolbar handlers, `code-block` auto-conversion, clipboard matchers, and read-only state synchronization.
3. **Mermaid Renderer Service**: Wraps Mermaid v10+ async rendering with unique ID generation, config isolation, and error cleanup.
4. **Scoped Stylesheet**: Provides layout, floating toolbar, modal/fullscreen, and `snow`/`bubble` theme styling.

## Data Model & Parchment Design

- **Blot Type**: Implemented as a custom Parchment `BlockEmbed` (`blotName = 'mermaid'`, `tagName = 'div'`, `className = 'mermaid'`). Using `BlockEmbed` isolates the Mermaid SVG DOM and interactive controls from Quill's `MutationObserver` and text selection logic.
- **Delta Format**:
  ```json
  { "insert": { "mermaid": "graph TD\n  A[Start] --> B[End]" } }
  ```
- **HTML Serialization & Round-Tripping**:
  - `MermaidBlot.create(code)` stores the raw Mermaid source in a data attribute (e.g., `data-mermaid`) or fallback `<pre class="mermaid">` node inside the container.
  - `MermaidBlot.value(domNode)` extracts the raw source string back into Delta so `getContents()`, `getSemanticHTML()`, and re-hydration never lose source code or persist stale SVG markup.
- **Undo / Redo (`history` module)**:
  - Committing a code edit replaces or updates the blot value through Quill's API (`updateContents` / blot replacement) so the change enters Quill's `history` stack cleanly.
  - Transient UI state (active Code/Preview mode, zoom factor, pan coordinates, fullscreen modal open state) lives purely in memory/DOM state outside Delta so it does not create undo entries.

## Mermaid Rendering Lifecycle & Isolation

- **Initialization**: Configure Mermaid with `mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', ...mermaidConfig })` to prevent Mermaid from scanning and mutating arbitrary `.mermaid` nodes outside Quill's control.
- **Async Rendering**: Call `const { svg, bindFunctions } = await mermaid.render(uniqueId, code)` (Mermaid v10+ async API). Guard against stale renders (e.g., track a render sequence counter if the user edits rapidly or deletes the blot before the promise resolves).
- **Unique Render IDs**: Generate a collision-free ID per render (e.g., `quill-mermaid-${instanceId}-${counter}`) so multiple diagrams in the same document or multiple Quill editors on one page never overwrite each other's SVG definitions.
- **Error Handling & DOM Cleanup**:
  - Catch syntax/parse errors from `mermaid.render()` and display a non-destructive inline error banner while keeping the source code editable.
  - Remove any orphan error container elements that Mermaid appends to `document.body` on failed renders.
- **Security**: Default `securityLevel` to `'strict'`; allow host apps to override via `mermaidConfig` if they explicitly need interactive click callbacks.

## Module Configuration Interface

```ts
export interface MermaidZoomOptions {
  min?: number;  // default: 0.25
  max?: number;  // default: 4
  step?: number; // default: 0.25
}

export interface MermaidModuleOptions {
  mermaidConfig?: Record<string, unknown>; // passed to mermaid.initialize
  defaultMode?: 'preview' | 'code';        // default: 'preview'
  zoom?: MermaidZoomOptions;
  templates?: Record<string, string>;      // overrides or adds template entries
}
```

## Clipboard & Auto-Conversion Flow

1. **Internal Copy / Paste**: Clipboard matcher recognizes the module's container (`div.mermaid[data-mermaid]`) and emits `{ insert: { mermaid: code } }`.
2. **External HTML Paste**: Matcher recognizes `<div class="mermaid">` and `<pre><code class="language-mermaid">` elements and converts their text content into a `mermaid` embed.
3. **Markdown Fenced Paste**: Text matcher detects fenced ```` ```mermaid ... ``` ```` blocks on paste and converts them into `mermaid` embeds.
4. **Live `code-block` Conversion**: Listens for Quill text/format changes where a `code-block` has language `"mermaid"` and converts it into a `MermaidBlot`, leaving all other code-block languages untouched.

## Implementation Plan

1. Scaffold the TypeScript project and Webpack library build targeting Quill v2+ and Mermaid v10+.
2. Implement `MermaidBlot` (`BlockEmbed`):
   - `create(value)` to build the container DOM and bind UI controls.
   - `value(domNode)` to serialize the raw Mermaid source back to Delta.
   - Clean teardown when a blot is detached/deleted.
3. Implement the async Mermaid renderer service (unique IDs, stale-render guard, inline syntax error UI, `document.body` cleanup).
4. Implement clipboard matchers (internal embeds, HTML, Markdown fenced blocks) and `mermaid` code-block auto-conversion.
5. Implement the Quill toolbar button and template dropdown (`snow` and `bubble` theme support).
6. Implement Code ↔ Preview mode switching, keyboard shortcuts (`Ctrl/Cmd + Enter`, `Tab` indentation), focus management, and `history` integration.
7. Implement Preview interactions: zoom in, zoom out, fit to screen, drag-to-pan, and fullscreen/lightbox modal.
8. Implement Copy to clipboard (with visual feedback) and read-only mode synchronization.
9. Add unit tests and a local demo playground served via `html-webpack-plugin` (`webpack-dev-server`).

## Packaging & Build Outputs

- **Peer Dependencies**: Declare `quill` (`>=2.0.0`) and `mermaid` (`>=10.0.0`) as `peerDependencies` so host applications control versions and avoid duplicate bundles.
- **Artifacts**:
  - ESM, CJS, and UMD JavaScript bundles
  - TypeScript declaration files (`.d.ts`)
  - Standalone scoped CSS bundle (`dist/quill-mermaid-style.css`)

## Testing & Verification Strategy

- **Unit Tests**: Blot creation & `value()` extraction, Delta/HTML round-tripping, clipboard matchers, unique ID generation, stale-render handling, and invalid syntax error cleanup.
- **Demo Playground (`html-webpack-plugin`)**: Local demo page built and served with `html-webpack-plugin` (and `webpack-dev-server`) for interactive manual verification of `snow` and `bubble` themes, toolbar template insertion, `mermaid` code-block auto-conversion, Code ↔ Preview toggle, zoom/pan/fit-to-screen/fullscreen, copy feedback, undo/redo history isolation, multiple editor instances, and read-only mode.
