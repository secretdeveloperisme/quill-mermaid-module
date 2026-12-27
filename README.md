# Quill Mermaid Module

A Quill.js module for inserting, editing, and viewing Mermaid diagrams directly inside a Quill editor.

## Features

- **Toolbar Template Picker**: Insert starter diagrams (Mindmap, Flowchart, Sequence, Gantt, Pie, Class, ER, User Journey) with customizable templates.
- **Auto-Conversion**: Automatically turns `mermaid` code blocks into interactive Mermaid diagram containers while leaving other languages untouched.
- **Code & Preview Modes**: Toggle seamlessly between editable Mermaid source code and rendered SVG previews.
- **Interactive Preview**: Zoom in, zoom out, fit to screen, drag-to-pan, fullscreen/lightbox inspection, and one-click copy.
- **Read-Only Friendly**: Preserves viewing, zoom/pan, fullscreen, and copy actions when the editor is read-only.
- **Safe & Round-Trippable**: Uses a custom Parchment `BlockEmbed` with clean Delta/HTML serialization and strict Mermaid security defaults.

## Documentation

- [High-Level Requirements](docs/REQUIREMENTS.md) — UI layout, functional requirements, clipboard behavior, read-only mode, and accessibility.
- [Architecture & Implementation](docs/ARCHITECTURE.md) — Parchment data model, Mermaid rendering lifecycle, module structure, implementation plan, packaging, and testing strategy.

## Configuration & Public API

```ts
import Quill from 'quill';
import MermaidModule from 'quill-mermaid-module';
import 'quill-mermaid-module/dist/quill-mermaid-style.css';

Quill.register('modules/mermaid', MermaidModule);

const quill = new Quill('#editor', {
  theme: 'snow',
  modules: {
    toolbar: [['bold', 'italic'], ['mermaid']],
    mermaid: {
      mermaidConfig: {
        theme: 'default',
        securityLevel: 'strict',
      },
      defaultMode: 'preview', // 'preview' | 'code'
      zoom: {
        min: 0.25,
        max: 4,
        step: 0.25,
      },
      templates: {
        // Optional overrides or additional custom templates
      },
    },
  },
});
```

## Tech Stack

- **Quill.js**: v2+ (`peerDependency`)
- **Mermaid**: v10+ (`peerDependency`)
- **TypeScript**: Strict mode with generated `.d.ts` type declarations
- **Bundler**: Webpack (ESM, CJS, UMD bundles, `.d.ts` types, and standalone CSS)

## References

- https://quilljs.com/docs/guides/building-a-custom-module
- https://quilljs.com/docs/guides/cloning-medium-with-parchment