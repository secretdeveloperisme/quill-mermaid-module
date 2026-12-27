import { beforeEach, describe, expect, it, vi } from 'vitest';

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
import { CSS_CLASSES, DATA_MERMAID_ATTR } from '../../src/constants';
import { MermaidBlot } from '../../src/formats/mermaidBlot';
import MermaidModule from '../../src/index';

Quill.register('modules/mermaid', MermaidModule);

async function flushMicrotasks(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe('MermaidBlot', () => {
  beforeEach(() => {
    initializeMock.mockReset();
    renderMock.mockReset();
    document.body.innerHTML = '';
  });

  it('creates a div.mermaid.ql-mermaid-block with data-mermaid and extracts value cleanly', () => {
    const source = 'flowchart TD\n  A[Start] --> B[End]';
    const node = MermaidBlot.create(source);

    expect(node.tagName).toBe('DIV');
    expect(node.classList.contains('mermaid')).toBe(true);
    expect(node.classList.contains(CSS_CLASSES.block)).toBe(true);
    expect(node.getAttribute('contenteditable')).toBe('false');
    expect(node.getAttribute(DATA_MERMAID_ATTR)).toBe(source);
    expect(MermaidBlot.value(node)).toBe(source);
  });

  it('extracts fallback text from raw <div class="mermaid"> markup without data-mermaid', () => {
    const raw = document.createElement('div');
    raw.className = 'mermaid';
    raw.textContent = '  graph LR\n  X --> Y  ';

    expect(MermaidBlot.value(raw)).toBe('graph LR\n  X --> Y');
  });

  it('renders SVG asynchronously and produces clean semantic HTML without SVG markup', async () => {
    const bindFunctions = vi.fn();
    renderMock.mockResolvedValue({
      svg: '<svg class="rendered-diagram"><text>Hello</text></svg>',
      bindFunctions,
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const quill = new Quill(container, {
      modules: { mermaid: {} },
    });

    const code = 'flowchart TD\n  A --> B';
    quill.insertEmbed(0, 'mermaid', code, Quill.sources.USER);
    await flushMicrotasks();

    const blockEl = container.querySelector<HTMLElement>('.mermaid.ql-mermaid-block');
    expect(blockEl).not.toBeNull();
    expect(blockEl?.querySelector(`.${CSS_CLASSES.svg}`)?.innerHTML).toContain(
      'rendered-diagram',
    );
    expect(bindFunctions).toHaveBeenCalledTimes(1);

    // Delta round-trip preserves raw source
    const delta = quill.getContents();
    expect(delta.ops[0]).toEqual({ insert: { mermaid: code } });

    // Semantic HTML preserves raw source and excludes transient rendered SVG
    const semanticHtml = quill.getSemanticHTML();
    expect(semanticHtml).toContain('class="mermaid"');
    expect(semanticHtml).toContain('data-mermaid="flowchart TD');
    expect(semanticHtml).not.toContain('rendered-diagram');
  });

  it('displays an empty-state placeholder without invoking mermaid.render when source is empty', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const quill = new Quill(container, {
      modules: { mermaid: {} },
    });

    quill.insertEmbed(0, 'mermaid', '   ', Quill.sources.USER);
    await flushMicrotasks();

    expect(renderMock).not.toHaveBeenCalled();
    const emptyEl = container.querySelector<HTMLElement>(`.${CSS_CLASSES.empty}`);
    expect(emptyEl?.hidden).toBe(false);
  });

  it('shows a non-destructive inline syntax error banner while keeping data-mermaid intact', async () => {
    renderMock.mockRejectedValue(new Error('Parse error on line 2'));

    const container = document.createElement('div');
    document.body.appendChild(container);
    const quill = new Quill(container, {
      modules: { mermaid: {} },
    });

    const brokenCode = 'flowchart TD\n  A --> -->';
    quill.insertEmbed(0, 'mermaid', brokenCode, Quill.sources.USER);
    await flushMicrotasks();

    const blockEl = container.querySelector<HTMLElement>('.mermaid.ql-mermaid-block');
    const errorEl = container.querySelector<HTMLElement>(`.${CSS_CLASSES.error}`);
    const errorMessageEl = container.querySelector<HTMLElement>(
      `.${CSS_CLASSES.errorMessage}`,
    );

    expect(errorEl?.hidden).toBe(false);
    expect(errorMessageEl?.textContent).toContain('Parse error on line 2');
    expect(blockEl?.getAttribute(DATA_MERMAID_ATTR)).toBe(brokenCode);
    expect(quill.getContents().ops[0]).toEqual({ insert: { mermaid: brokenCode } });
  });

  it('discards stale renders when blot is detached before promise resolves', async () => {
    let resolveRender!: (value: { svg: string }) => void;
    renderMock.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveRender = resolve;
        }),
    );

    const container = document.createElement('div');
    document.body.appendChild(container);
    const quill = new Quill(container, {
      modules: { mermaid: {} },
    });

    quill.insertEmbed(0, 'mermaid', 'graph TD\nA-->B', Quill.sources.USER);
    const blockEl = container.querySelector<HTMLElement>('.mermaid.ql-mermaid-block');
    const svgEl = blockEl?.querySelector<HTMLElement>(`.${CSS_CLASSES.svg}`);

    // Wait one microtask so the queued mermaid.render() call is actively in flight
    await Promise.resolve();

    // Delete embed while render is still in flight
    quill.deleteText(0, 1, Quill.sources.USER);
    resolveRender({ svg: '<svg>stale</svg>' });
    await flushMicrotasks();

    expect(svgEl?.innerHTML).toBe('');
    expect(container.querySelector('.mermaid.ql-mermaid-block')).toBeNull();
  });
});
