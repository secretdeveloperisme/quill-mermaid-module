import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { initializeMock, renderMock } = vi.hoisted(() => ({
  initializeMock: vi.fn(),
  renderMock: vi.fn(),
}));

vi.mock('mermaid', () => ({
  default: {
    initialize: initializeMock,
    render: renderMock,
  },
}));

import Quill from 'quill';
import MermaidModule, {
  CSS_CLASSES,
  DATA_MERMAID_ATTR,
  formatMermaidAsMarkdown,
  isMermaidLanguageToken,
  parseMarkdownMermaidSegments,
} from '../../src/index';

Quill.register('modules/mermaid', MermaidModule);

if (typeof Range !== 'undefined') {
  if (!Range.prototype.getBoundingClientRect) {
    Range.prototype.getBoundingClientRect = () =>
      ({
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        top: 0,
        right: 0,
        bottom: 0,
        left: 0,
        toJSON: () => ({}),
      }) as DOMRect;
  }
  if (!Range.prototype.getClientRects) {
    Range.prototype.getClientRects = () =>
      ({
        length: 0,
        item: () => null,
        [Symbol.iterator]: function* () {},
      }) as unknown as DOMRectList;
  }
}

async function flushMicrotasks(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

function createEditor(options: { readOnly?: boolean; theme?: 'snow' | 'bubble' } = {}): {
  quill: Quill;
  container: HTMLDivElement;
  module: MermaidModule;
} {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const quill = new Quill(container, {
    theme: options.theme ?? 'snow',
    readOnly: options.readOnly ?? false,
    modules: {
      toolbar: [['code-block'], ['mermaid']],
      mermaid: {},
    },
  });
  return {
    quill,
    container,
    module: quill.getModule('mermaid') as MermaidModule,
  };
}

function dispatchPasteEvent(
  quill: Quill,
  payload: { html?: string; text?: string },
): void {
  const event = new Event('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'clipboardData', {
    value: {
      getData: (type: string) => {
        if (type === 'text/html') return payload.html ?? '';
        if (type === 'text/plain') return payload.text ?? '';
        return '';
      },
      files: [],
    },
  });
  quill.root.dispatchEvent(event);
}

describe('Mermaid Clipboard & Paste Support', () => {
  beforeEach(() => {
    initializeMock.mockReset();
    renderMock.mockReset();
    renderMock.mockImplementation(async (id: string, code: string) => ({
      svg: `<svg data-id="${id}" data-code="${code.replace(/"/g, '&quot;')}"><rect /></svg>`,
    }));
    document.body.innerHTML = '';
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  describe('Pure helpers', () => {
    it('matches only exact mermaid language tokens (case-insensitive)', () => {
      expect(isMermaidLanguageToken('mermaid')).toBe(true);
      expect(isMermaidLanguageToken('Mermaid')).toBe(true);
      expect(isMermaidLanguageToken('language-mermaid')).toBe(true);
      expect(isMermaidLanguageToken('lang-mermaid')).toBe(true);
      expect(isMermaidLanguageToken('language-javascript')).toBe(false);
      expect(isMermaidLanguageToken('language-mermaid-config')).toBe(false);
      expect(isMermaidLanguageToken('')).toBe(false);
      expect(isMermaidLanguageToken(null)).toBe(false);
    });

    it('formats Mermaid source as fenced Markdown using a safe fence length', () => {
      expect(formatMermaidAsMarkdown('graph TD\n  A --> B')).toBe(
        '```mermaid\ngraph TD\n  A --> B\n```',
      );
      expect(formatMermaidAsMarkdown('graph TD\n  A["```note```"] --> B')).toBe(
        '````mermaid\ngraph TD\n  A["```note```"] --> B\n````',
      );
    });

    it('parses standalone, mixed, tilde, non-mermaid, nested, and unclosed fences accurately', () => {
      const mixed = [
        'Intro',
        '```mermaid',
        'flowchart TD',
        '  A --> B',
        '```',
        '```ts',
        'const x = 1;',
        '```',
        '~~~mermaid',
        'pie title Pets',
        '  "Dogs" : 10',
        '~~~',
        'Outro',
      ].join('\n');

      const segments = parseMarkdownMermaidSegments(mixed);
      expect(segments.map((s) => (s.type === 'mermaid' ? { m: s.code } : { t: s.value }))).toEqual([
        { t: 'Intro\n' },
        { m: 'flowchart TD\n  A --> B' },
        { t: '```ts\nconst x = 1;\n```\n' },
        { m: 'pie title Pets\n  "Dogs" : 10' },
        { t: 'Outro' },
      ]);

      // Nested mermaid fence inside an outer markdown fence must NOT convert
      const nested = '````markdown\n```mermaid\nA --> B\n```\n````';
      expect(parseMarkdownMermaidSegments(nested)).toEqual([
        { type: 'text', value: nested, start: 0, end: nested.length },
      ]);

      // Unclosed mermaid fence must stay raw text
      const unclosed = '```mermaid\ngraph TD\n  A --> B';
      expect(parseMarkdownMermaidSegments(unclosed)).toEqual([
        { type: 'text', value: unclosed, start: 0, end: unclosed.length },
      ]);
    });
  });

  describe('Internal copy & paste (same editor and cross-editor)', () => {
    it('copies semantic HTML + Markdown fenced plain text and round-trips across Quill instances', async () => {
      const editorA = createEditor({ theme: 'snow' });
      const editorB = createEditor({ theme: 'bubble' });

      const diagramCode = 'flowchart TD\n  A[Start] --> B[End]';
      editorA.quill.setContents([
        { insert: 'Before\n' },
        { insert: { mermaid: diagramCode } },
        { insert: 'After\n' },
      ]);
      await flushMicrotasks();

      const copied = editorA.quill.clipboard.onCopy(
        {
          index: 0,
          length: editorA.quill.getLength() - 1,
        },
        false,
      );

      expect(copied.html).toContain('class="mermaid"');
      expect(copied.html).toContain(DATA_MERMAID_ATTR);
      expect(copied.text).toBe(
        `Before\n\`\`\`mermaid\n${diagramCode}\n\`\`\`\nAfter`,
      );

      // Paste HTML into editor B (cross-editor round-trip)
      editorB.quill.setSelection(0, 0, Quill.sources.SILENT);
      dispatchPasteEvent(editorB.quill, { html: copied.html, text: copied.text });
      await flushMicrotasks();

      const opsB = editorB.quill.getContents().ops;
      expect(opsB).toEqual([
        { insert: 'Before\n' },
        { insert: { mermaid: diagramCode } },
        { insert: 'After\n' },
      ]);
      expect(
        editorB.container.querySelector(`.${CSS_CLASSES.svg} svg`)?.getAttribute('data-code'),
      ).toBe(diagramCode);

      // Paste plain-text only (Paste as plain text) into editor A also round-trips cleanly
      editorA.quill.setContents([{ insert: '\n' }]);
      editorA.quill.setSelection(0, 0, Quill.sources.SILENT);
      dispatchPasteEvent(editorA.quill, { html: '', text: copied.text });
      await flushMicrotasks();

      expect(editorA.quill.getContents().ops).toEqual([
        { insert: 'Before\n' },
        { insert: { mermaid: diagramCode } },
        { insert: 'After\n' },
      ]);

      editorA.module.destroy();
      editorB.module.destroy();
    });

    it('does not alter onCopy output when selection contains no Mermaid blocks', () => {
      const { quill, module } = createEditor();
      quill.setText('Just regular text\n');

      const copied = quill.clipboard.onCopy({ index: 0, length: 17 }, false);
      expect(copied.text).toBe('Just regular text');
      expect(copied.html).toBe(quill.getSemanticHTML(0, 17));

      module.destroy();
    });
  });

  describe('External HTML paste', () => {
    it('converts <div class="mermaid"> (raw text, <br>, and data-mermaid) into Mermaid embeds', async () => {
      const { quill, module } = createEditor();

      // Raw <div class="mermaid"> with <br> line breaks
      const deltaBr = quill.clipboard.convert({
        html: '<div class="mermaid">graph TD<br>  A --&gt; B</div>',
      });
      expect(deltaBr.ops).toEqual([
        { insert: { mermaid: 'graph TD\n  A --> B' } },
      ]);

      // <div class="mermaid" data-mermaid="..."> ignores inner rendered SVG/toolbar noise
      const deltaAttr = quill.clipboard.convert({
        html: '<div class="mermaid ql-mermaid-block" data-mermaid="sequenceDiagram\n  A->>B: Hi"><div class="ql-mermaid-toolbar"><button>Copy</button></div><svg><text>SVG Noise</text></svg></div>',
      });
      expect(deltaAttr.ops).toEqual([
        { insert: { mermaid: 'sequenceDiagram\n  A->>B: Hi' } },
      ]);

      // Already-rendered <div class="mermaid"><svg>...</svg></div> with NO data-mermaid is skipped safely
      const deltaSvgOnly = quill.clipboard.convert({
        html: '<div class="mermaid"><svg><text>Rendered only</text></svg></div>',
      });
      expect(deltaSvgOnly.ops).toEqual([]);

      module.destroy();
    });

    it('converts <pre><code class="language-mermaid"> and variants while leaving other languages as code-blocks', async () => {
      const { quill, module } = createEditor();

      const variants = [
        '<pre><code class="language-mermaid">flowchart LR\n  A --&gt; B</code></pre>',
        '<pre><code class="lang-mermaid">flowchart LR\n  A --&gt; B</code></pre>',
        '<pre class="mermaid">flowchart LR\n  A --&gt; B</pre>',
        '<pre data-language="mermaid">flowchart LR\n  A --&gt; B</pre>',
      ];

      for (const html of variants) {
        const delta = quill.clipboard.convert({ html });
        expect(delta.ops).toEqual([
          { insert: { mermaid: 'flowchart LR\n  A --> B' } },
        ]);
      }

      // Non-mermaid <pre><code> remains a regular Quill code-block
      const jsDelta = quill.clipboard.convert({
        html: '<pre><code class="language-javascript">const x = 1;</code></pre>',
      });
      expect(
        jsDelta.ops.some(
          (op) => typeof op.insert === 'object' && op.insert !== null && 'mermaid' in op.insert,
        ),
      ).toBe(false);
      expect(jsDelta.ops.some((op) => op.attributes?.['code-block'])).toBe(true);

      // Similar-looking non-mermaid token does NOT match
      const configDelta = quill.clipboard.convert({
        html: '<pre><code class="language-mermaid-config">{"theme":"dark"}</code></pre>',
      });
      expect(
        configDelta.ops.some(
          (op) => typeof op.insert === 'object' && op.insert !== null && 'mermaid' in op.insert,
        ),
      ).toBe(false);

      // Works via dangerouslyPasteHTML end-to-end
      quill.clipboard.dangerouslyPasteHTML(
        0,
        '<p>Intro</p><pre><code class="language-mermaid">graph TD\n  X --&gt; Y</code></pre><p>Outro</p>',
      );
      await flushMicrotasks();

      expect(quill.getContents().ops).toEqual([
        { insert: 'Intro\n' },
        { insert: { mermaid: 'graph TD\n  X --> Y' } },
        { insert: 'Outro\n' },
      ]);

      module.destroy();
    });

    it('converts Quill syntax .ql-code-block-container with data-language="mermaid" only', () => {
      const { quill, module } = createEditor();

      const mermaidSyntaxHtml = [
        '<div class="ql-code-block-container">',
        '  <div class="ql-code-block" data-language="mermaid">graph TD</div>',
        '  <div class="ql-code-block" data-language="mermaid">  A --&gt; B</div>',
        '</div>',
      ].join('');

      expect(quill.clipboard.convert({ html: mermaidSyntaxHtml }).ops).toEqual([
        { insert: { mermaid: 'graph TD\n  A --> B' } },
      ]);

      const pythonSyntaxHtml = [
        '<div class="ql-code-block-container">',
        '  <div class="ql-code-block" data-language="python">print("hi")</div>',
        '</div>',
      ].join('');

      expect(
        quill.clipboard
          .convert({ html: pythonSyntaxHtml })
          .ops.some(
            (op) =>
              typeof op.insert === 'object' && op.insert !== null && 'mermaid' in op.insert,
          ),
      ).toBe(false);

      module.destroy();
    });
  });

  describe('Markdown fenced paste', () => {
    it('converts plain-text Markdown fenced blocks with CRLF and preserves inline formatting on HTML-wrapped Markdown', async () => {
      const { quill, module } = createEditor();

      // Plain-text CRLF paste
      quill.setSelection(0, 0, Quill.sources.SILENT);
      dispatchPasteEvent(quill, {
        text: 'Title\r\n```mermaid\r\ngraph LR\r\n  A --> B\r\n```\r\nFooter',
      });
      await flushMicrotasks();

      expect(quill.getContents().ops).toEqual([
        { insert: 'Title\n' },
        { insert: { mermaid: 'graph LR\n  A --> B' } },
        { insert: 'Footer\n' },
      ]);

      // HTML-wrapped Markdown paste with bold text before & italic text after
      const htmlWrapped =
        '<p><strong>Bold</strong></p><p>```mermaid</p><p>graph TD</p><p>A --&gt; C</p><p>```</p><p><em>Italic</em></p>';
      const converted = quill.clipboard.convert({ html: htmlWrapped });
      expect(converted.ops).toEqual([
        { insert: 'Bold', attributes: { bold: true } },
        { insert: '\n' },
        { insert: { mermaid: 'graph TD\nA --> C' } },
        { insert: 'Italic', attributes: { italic: true } },
      ]);

      module.destroy();
    });

    it('does not convert fenced Markdown when pasting inside an active Quill code-block', async () => {
      const { quill, module } = createEditor();
      quill.setContents([{ insert: '\n', attributes: { 'code-block': true } }]);
      quill.setSelection(0, 0, Quill.sources.SILENT);

      const fenced = '```mermaid\ngraph TD\n  A --> B\n```';
      dispatchPasteEvent(quill, { text: fenced });
      await flushMicrotasks();

      const ops = quill.getContents().ops;
      expect(
        ops.some(
          (op) => typeof op.insert === 'object' && op.insert !== null && 'mermaid' in op.insert,
        ),
      ).toBe(false);
      expect(quill.getText()).toContain('```mermaid');

      module.destroy();
    });
  });

  describe('Teardown & Read-Only', () => {
    it('restores original clipboard methods and removes matchers on MermaidModule.destroy()', () => {
      const { quill, module } = createEditor();
      module.destroy();

      // After destroy, fenced plain-text paste is no longer converted
      const mdDelta = quill.clipboard.convert({
        text: '```mermaid\ngraph TD\n  A --> B\n```',
      });
      expect(mdDelta.ops).toEqual([
        { insert: '```mermaid\ngraph TD\n  A --> B\n```' },
      ]);

      // After destroy, <pre><code class="language-mermaid"> falls back to normal code-block
      const preDelta = quill.clipboard.convert({
        html: '<pre><code class="language-mermaid">graph TD\n  A --&gt; B</code></pre>',
      });
      expect(
        preDelta.ops.some(
          (op) => typeof op.insert === 'object' && op.insert !== null && 'mermaid' in op.insert,
        ),
      ).toBe(false);
    });

    it('allows copy in read-only mode while Quill blocks paste', async () => {
      const { quill, module } = createEditor({ readOnly: true });
      const code = 'graph TD\n  RO --> OK';
      quill.setContents([{ insert: { mermaid: code } }, { insert: '\n' }]);
      await flushMicrotasks();

      const copied = quill.clipboard.onCopy({ index: 0, length: 1 }, false);
      expect(copied.text).toBe(`\`\`\`mermaid\n${code}\n\`\`\``);

      dispatchPasteEvent(quill, {
        text: '```mermaid\ngraph LR\n  Blocked --> Paste\n```',
      });
      await flushMicrotasks();

      expect(quill.getContents().ops).toEqual([
        { insert: { mermaid: code } },
        { insert: '\n' },
      ]);

      module.destroy();
    });
  });
});
