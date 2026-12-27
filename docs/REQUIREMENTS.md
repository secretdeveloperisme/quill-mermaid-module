# High-Level Requirements

This document defines the user-facing UI, functional requirements, and non-functional requirements for the Quill Mermaid Module.

## UI & Layout

When a user inserts a Mermaid diagram (from the toolbar or via a `mermaid` code block), the module renders it inside a dedicated Mermaid diagram container.

### Quill Toolbar
- Adds a Mermaid toolbar button with a template selector supporting the following starter templates (customizable via module options):
  - Mindmap
  - Flowchart
  - Sequence diagram
  - Gantt diagram
  - Pie chart
  - Class diagram
  - Entity relationship diagram
  - User journey map
- Compatible with Quill's `snow` and `bubble` themes, with scoped CSS to avoid style leakage.

### Mermaid Block Container
- **Top floating toolbar** (3 buttons):
  - **Switch mode**: Toggle between **Code** and **Preview** mode.
  - **Expand / Fullscreen**: Open the diagram in a fullscreen/lightbox modal for detailed inspection.
  - **Copy**: Copy the raw Mermaid source code to the clipboard with temporary visual feedback (e.g., `"Copied!"` tooltip/icon state).
- **Bottom floating preview controls** (visible in Preview mode):
  - **Zoom in**
  - **Zoom out**
  - **Fit to screen**
  - Supports drag-to-pan when zoomed in, configurable min/max zoom bounds (default `25%`–`400%`) and step (default `25%`), without hijacking normal page scrolling on mouse wheel.
- **Code mode**: Displays an editable code block for modifying the Mermaid source (with `Tab` key indentation support).
- **Preview mode**: Displays the rendered Mermaid SVG diagram.

## Functional Requirements

### Insert
- Inserting a template from the toolbar creates a Mermaid block at the current selection.
- When a user inserts a code block with the language set to `"mermaid"`, the module automatically converts it into a Mermaid diagram container, ignoring all other languages.
- The Mermaid diagram container is a block-level element with the class `mermaid` (plus scoped module classes for wrapper/controls).

### Edit
- Switching to **Code** mode displays the raw Mermaid source in an editable code view.
- Finishing edits (via the **Switch mode** button, `Ctrl/Cmd + Enter`, or optional blur behavior) re-renders the diagram and switches back to **Preview** mode.
- **Undo / Redo (`history` module)**: Changes to the Mermaid source code are recorded in Quill's undo stack; transient UI state (zoom level, pan position, code/preview mode) must **not** pollute undo history.
- **Empty state**: If all code is cleared, display an empty-state placeholder (or keep the block in Code mode) rather than breaking rendering.

### Delete
- Deleting a Mermaid diagram (via `Backspace`/`Delete` when the selection is on or adjacent to the block) cleanly removes the Mermaid embed from the Quill Delta and DOM.

### Read-Only Mode
- When Quill is in read-only mode (`readOnly: true` or `quill.disable()`), users can still view diagrams, zoom/pan, open fullscreen, fit to screen, and copy source code.
- Mode switching to Code, editing, and deletion controls are hidden or disabled in read-only mode.

### Clipboard & Paste
- Copying and pasting a Mermaid block within the same editor or across Quill instances preserves the Mermaid embed and raw source.
- Pasting HTML containing `<div class="mermaid">` or `<pre><code class="language-mermaid">` converts cleanly into a Mermaid embed.
- Pasting Markdown fenced code blocks (```` ```mermaid ... ``` ````) converts into a Mermaid embed.

## Non-Functional Requirements

### Error Handling & Security
- **Syntax error handling**: Invalid Mermaid syntax displays a non-destructive inline error banner (keeping the user's code intact and editable) rather than crashing the editor or losing user input.
- **XSS protection**: Defaults Mermaid `securityLevel` to `'strict'` (configurable by the host application).
- **Multi-instance safety**: Multiple diagrams in one editor and multiple Quill editors on the same page must render independently without ID or style collisions.

### Navigation & Accessibility
- Users can place the caret before or after a Mermaid block using arrow keys or pointer clicks.
- All toolbar and floating action buttons include descriptive `aria-label`s, are keyboard focusable, and restore focus appropriately when toggling between Code and Preview modes.
