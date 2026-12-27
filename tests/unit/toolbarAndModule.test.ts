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
  DEFAULT_TEMPLATES,
  MERMAID_ICON_SVG,
  resolveTemplates,
} from '../../src/index';

Quill.register('modules/mermaid', MermaidModule);

async function flushMicrotasks(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

describe('MermaidModule & ToolbarPicker', () => {
  beforeEach(() => {
    initializeMock.mockReset();
    renderMock.mockReset();
    renderMock.mockResolvedValue({ svg: '<svg><rect /></svg>' });
    document.body.innerHTML = '';
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('auto-registers formats/mermaid and ui/icons["mermaid"] via Quill.register', () => {
    expect(Quill.import('formats/mermaid')).toBeDefined();
    const icons = Quill.import('ui/icons') as Record<string, string>;
    expect(icons.mermaid).toBe(MERMAID_ICON_SVG);
  });

  it('resolves all 8 built-in templates and supports overrides, additions, and removals', () => {
    const defaults = resolveTemplates();
    expect(defaults.map((t) => t.key)).toEqual([
      'mindmap',
      'flowchart',
      'sequence',
      'gantt',
      'pie',
      'class',
      'er',
      'journey',
    ]);

    const customized = resolveTemplates({
      flowchart: 'flowchart LR\n  CustomA --> CustomB',
      gantt: '',
      stateDiagram: 'stateDiagram-v2\n  [*] --> Active',
    });

    expect(customized.find((t) => t.key === 'gantt')).toBeUndefined();
    expect(customized.find((t) => t.key === 'flowchart')).toEqual({
      key: 'flowchart',
      label: 'Flowchart',
      code: 'flowchart LR\n  CustomA --> CustomB',
    });
    expect(customized.find((t) => t.key === 'stateDiagram')).toEqual({
      key: 'stateDiagram',
      label: 'State diagram',
      code: 'stateDiagram-v2\n  [*] --> Active',
    });
  });

  it('opens template popover on toolbar button click and inserts selected template into Delta', async () => {
    const wrapper = document.createElement('div');
    const editorEl = document.createElement('div');
    wrapper.appendChild(editorEl);
    document.body.appendChild(wrapper);

    const quill = new Quill(editorEl, {
      theme: 'snow',
      modules: {
        toolbar: [['bold'], ['mermaid']],
        mermaid: {},
      },
    });

    const toolbarBtn = wrapper.querySelector<HTMLButtonElement>('button.ql-mermaid');
    expect(toolbarBtn).not.toBeNull();
    expect(toolbarBtn?.getAttribute('aria-label')).toBe('Insert Mermaid diagram');
    expect(toolbarBtn?.getAttribute('aria-haspopup')).toBe('menu');
    expect(toolbarBtn?.getAttribute('aria-expanded')).toBe('false');

    toolbarBtn?.click();

    const menu = document.body.querySelector<HTMLElement>(`.${CSS_CLASSES.picker}`);
    expect(menu).not.toBeNull();
    expect(menu?.classList.contains(CSS_CLASSES.pickerSnow)).toBe(true);
    expect(toolbarBtn?.getAttribute('aria-expanded')).toBe('true');

    const items = menu?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]');
    expect(items?.length).toBe(8);

    const sequenceBtn = menu?.querySelector<HTMLButtonElement>(
      '[data-template-key="sequence"]',
    );
    expect(sequenceBtn?.textContent).toBe('Sequence diagram');
    sequenceBtn?.click();

    await flushMicrotasks();

    // Popover closes after selection
    expect(document.body.querySelector(`.${CSS_CLASSES.picker}`)).toBeNull();
    expect(toolbarBtn?.getAttribute('aria-expanded')).toBe('false');

    // Delta contains the inserted sequence template
    const delta = quill.getContents();
    const mermaidOp = delta.ops.find(
      (op) => typeof op.insert === 'object' && op.insert !== null && 'mermaid' in op.insert,
    );
    expect(mermaidOp).toEqual({
      insert: { mermaid: DEFAULT_TEMPLATES.sequence },
    });
  });

  it('applies bubble theme styling on the popover in bubble theme', () => {
    const editorEl = document.createElement('div');
    document.body.appendChild(editorEl);

    const quill = new Quill(editorEl, {
      theme: 'bubble',
      modules: {
        toolbar: [['bold'], ['mermaid']],
        mermaid: {},
      },
    });

    const mod = quill.getModule('mermaid') as MermaidModule;
    const picker = mod.getToolbarPicker();
    expect(picker).not.toBeNull();
    expect(picker?.getMenuElement().classList.contains(CSS_CLASSES.pickerBubble)).toBe(
      true,
    );

    mod.destroy();
  });

  it('supports keyboard navigation (ArrowDown/ArrowUp/Escape) and restores focus on Escape', () => {
    const wrapper = document.createElement('div');
    const editorEl = document.createElement('div');
    wrapper.appendChild(editorEl);
    document.body.appendChild(wrapper);

    const quill = new Quill(editorEl, {
      theme: 'snow',
      modules: {
        toolbar: [['mermaid']],
        mermaid: {},
      },
    });

    const toolbarBtn = wrapper.querySelector<HTMLButtonElement>('button.ql-mermaid')!;
    toolbarBtn.click();

    const menu = document.body.querySelector<HTMLElement>(`.${CSS_CLASSES.picker}`)!;
    const items = Array.from(
      menu.querySelectorAll<HTMLButtonElement>('[role="menuitem"]'),
    );

    expect(document.activeElement).toBe(items[0]);

    menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.activeElement).toBe(items[1]);

    menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    expect(document.activeElement).toBe(items[items.length - 1]);

    menu.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    expect(document.activeElement).toBe(items[0]);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(document.body.querySelector(`.${CSS_CLASSES.picker}`)).toBeNull();
    expect(document.activeElement).toBe(toolbarBtn);

    (quill.getModule('mermaid') as MermaidModule).destroy();
  });

  it('blocks insertion when the editor is in read-only mode', () => {
    const wrapper = document.createElement('div');
    const editorEl = document.createElement('div');
    wrapper.appendChild(editorEl);
    document.body.appendChild(wrapper);

    const quill = new Quill(editorEl, {
      theme: 'snow',
      readOnly: true,
      modules: {
        toolbar: [['mermaid']],
        mermaid: {},
      },
    });

    const mod = quill.getModule('mermaid') as MermaidModule;
    const toolbarBtn = wrapper.querySelector<HTMLButtonElement>('button.ql-mermaid')!;
    toolbarBtn.click();

    expect(document.body.querySelector(`.${CSS_CLASSES.picker}`)).toBeNull();

    mod.insertMermaid(DEFAULT_TEMPLATES.pie);
    expect(quill.getContents().ops).toEqual([{ insert: '\n' }]);

    mod.destroy();
  });
});
