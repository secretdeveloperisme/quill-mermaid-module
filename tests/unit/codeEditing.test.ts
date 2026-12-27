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
import MermaidModule, { CSS_CLASSES, DATA_MERMAID_ATTR } from '../../src/index';

Quill.register('modules/mermaid', MermaidModule);

async function flushMicrotasks(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

function createEditor(options: {
  readOnly?: boolean;
  defaultMode?: 'preview' | 'code';
  theme?: 'snow' | 'bubble';
} = {}): { quill: Quill; container: HTMLDivElement; module: MermaidModule } {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const quill = new Quill(container, {
    theme: options.theme ?? 'snow',
    readOnly: options.readOnly ?? false,
    modules: {
      toolbar: [['mermaid']],
      mermaid: {
        defaultMode: options.defaultMode ?? 'preview',
      },
    },
  });
  return {
    quill,
    container,
    module: quill.getModule('mermaid') as MermaidModule,
  };
}

describe('Mermaid Code Editing & History Integration', () => {
  beforeEach(() => {
    initializeMock.mockReset();
    renderMock.mockReset();
    renderMock.mockImplementation(async (id: string, code: string) => ({
      svg: `<svg data-render-id="${id}" data-code="${code.replace(/"/g, '&quot;')}"><rect /></svg>`,
    }));
    document.body.innerHTML = '';
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('toggles Preview -> Code -> Preview via Switch Mode button, updates Delta, and restores focus', async () => {
    const { quill, container, module } = createEditor();
    const initialCode = 'flowchart TD\n  A --> B';
    const updatedCode = 'flowchart LR\n  Start --> Finish';

    quill.insertEmbed(0, 'mermaid', initialCode, Quill.sources.USER);
    await flushMicrotasks();

    const blockEl = container.querySelector<HTMLElement>(`.${CSS_CLASSES.block}`)!;
    const modeBtn = blockEl.querySelector<HTMLButtonElement>(`.${CSS_CLASSES.btnMode}`)!;
    const previewEl = blockEl.querySelector<HTMLElement>(`.${CSS_CLASSES.preview}`)!;
    const codeEl = blockEl.querySelector<HTMLElement>(`.${CSS_CLASSES.code}`)!;
    const textarea = blockEl.querySelector<HTMLTextAreaElement>(`.${CSS_CLASSES.textarea}`)!;

    expect(blockEl.getAttribute('data-mode')).toBe('preview');
    expect(modeBtn.getAttribute('aria-pressed')).toBe('false');
    expect(modeBtn.getAttribute('aria-label')).toBe('Edit Mermaid code');
    expect(codeEl.hidden).toBe(true);

    // Switch to Code mode
    modeBtn.click();
    expect(blockEl.getAttribute('data-mode')).toBe('code');
    expect(modeBtn.getAttribute('aria-pressed')).toBe('true');
    expect(modeBtn.getAttribute('aria-label')).toBe('Preview Mermaid diagram');
    expect(previewEl.hidden).toBe(true);
    expect(codeEl.hidden).toBe(false);
    expect(textarea.value).toBe(initialCode);
    expect(document.activeElement).toBe(textarea);

    // Edit code and click Switch Mode to commit & return to Preview
    textarea.value = updatedCode;
    modeBtn.click();
    await flushMicrotasks();

    const replacedBlock = container.querySelector<HTMLElement>(`.${CSS_CLASSES.block}`)!;
    const replacedModeBtn = replacedBlock.querySelector<HTMLButtonElement>(
      `.${CSS_CLASSES.btnMode}`,
    )!;

    expect(replacedBlock.getAttribute('data-mode')).toBe('preview');
    expect(replacedBlock.getAttribute(DATA_MERMAID_ATTR)).toBe(updatedCode);
    expect(quill.getContents().ops[0]).toEqual({ insert: { mermaid: updatedCode } });
    expect(document.activeElement).toBe(replacedModeBtn);
    expect(
      replacedBlock.querySelector(`.${CSS_CLASSES.svg} svg`)?.getAttribute('data-code'),
    ).toBe(updatedCode);

    module.destroy();
  });

  it('integrates committed edits cleanly with Quill Undo / Redo history', async () => {
    const { quill, container, module } = createEditor();
    const v1 = 'graph TD\n  A --> B';
    const v2 = 'graph TD\n  A --> C';

    quill.setContents([{ insert: { mermaid: v1 } }, { insert: '\n' }]);
    quill.history.clear();
    await flushMicrotasks();

    const blockEl = container.querySelector<HTMLElement>(`.${CSS_CLASSES.block}`)!;
    const modeBtn = blockEl.querySelector<HTMLButtonElement>(`.${CSS_CLASSES.btnMode}`)!;
    modeBtn.click();

    const textarea = blockEl.querySelector<HTMLTextAreaElement>(`.${CSS_CLASSES.textarea}`)!;
    textarea.value = v2;
    modeBtn.click();
    await flushMicrotasks();

    expect(quill.getContents().ops[0]).toEqual({ insert: { mermaid: v2 } });
    expect(quill.history.stack.undo.length).toBe(1);

    const newModeBtn = container.querySelector<HTMLButtonElement>(`.${CSS_CLASSES.btnMode}`)!;
    expect(document.activeElement).toBe(newModeBtn);

    // Undo restores v1 and re-renders
    quill.history.undo();
    await flushMicrotasks();
    expect(quill.getContents().ops[0]).toEqual({ insert: { mermaid: v1 } });
    expect(
      container.querySelector(`.${CSS_CLASSES.svg} svg`)?.getAttribute('data-code'),
    ).toBe(v1);

    // Redo restores v2 and re-renders
    quill.history.redo();
    await flushMicrotasks();
    expect(quill.getContents().ops[0]).toEqual({ insert: { mermaid: v2 } });
    expect(
      container.querySelector(`.${CSS_CLASSES.svg} svg`)?.getAttribute('data-code'),
    ).toBe(v2);

    module.destroy();
  });

  it('does not pollute Quill Undo history when toggling modes without changes', async () => {
    const { quill, container, module } = createEditor();
    const v1 = 'graph TD\n  A --> B';

    quill.setContents([{ insert: { mermaid: v1 } }, { insert: '\n' }]);
    quill.history.clear();
    await flushMicrotasks();

    const blockEl = container.querySelector<HTMLElement>(`.${CSS_CLASSES.block}`)!;
    const modeBtn = blockEl.querySelector<HTMLButtonElement>(`.${CSS_CLASSES.btnMode}`)!;

    // Toggle Code -> Preview with no edit
    modeBtn.click();
    modeBtn.click();
    expect(blockEl.getAttribute('data-mode')).toBe('preview');
    expect(quill.history.stack.undo.length).toBe(0);
    expect(document.activeElement).toBe(modeBtn);

    module.destroy();
  });

  it('commits draft silently on blur without leaving Code mode or stealing focus', async () => {
    const { quill, container, module } = createEditor();
    const v1 = 'graph TD\n  A --> B';
    const v2 = 'graph TD\n  A --> Blurred';

    const outsideButton = document.createElement('button');
    outsideButton.type = 'button';
    outsideButton.textContent = 'Outside';
    document.body.appendChild(outsideButton);

    quill.setContents([{ insert: { mermaid: v1 } }, { insert: '\n' }]);
    quill.history.clear();
    await flushMicrotasks();

    const blockEl = container.querySelector<HTMLElement>(`.${CSS_CLASSES.block}`)!;
    blockEl.querySelector<HTMLButtonElement>(`.${CSS_CLASSES.btnMode}`)!.click();

    const textarea = blockEl.querySelector<HTMLTextAreaElement>(`.${CSS_CLASSES.textarea}`)!;
    textarea.value = v2;

    outsideButton.focus();
    textarea.dispatchEvent(
      new FocusEvent('blur', { relatedTarget: outsideButton }),
    );
    await flushMicrotasks();

    const updatedBlock = container.querySelector<HTMLElement>(`.${CSS_CLASSES.block}`)!;
    const updatedTextarea = updatedBlock.querySelector<HTMLTextAreaElement>(
      `.${CSS_CLASSES.textarea}`,
    )!;

    // Delta & Undo history updated, block remains in Code mode, focus stays outside
    expect(quill.getContents().ops[0]).toEqual({ insert: { mermaid: v2 } });
    expect(quill.history.stack.undo.length).toBe(1);
    expect(updatedBlock.getAttribute('data-mode')).toBe('code');
    expect(updatedTextarea.value).toBe(v2);
    expect(document.activeElement).toBe(outsideButton);

    module.destroy();
  });

  it('isolates Backspace, Enter, Delete, and paste events inside textarea from Quill', async () => {
    const { quill, container, module } = createEditor();
    const code = 'graph TD\n  A --> B';
    quill.setContents([
      { insert: 'Before\n' },
      { insert: { mermaid: code } },
      { insert: '\nAfter\n' },
    ]);
    await flushMicrotasks();

    const blockEl = container.querySelector<HTMLElement>(`.${CSS_CLASSES.block}`)!;
    blockEl.querySelector<HTMLButtonElement>(`.${CSS_CLASSES.btnMode}`)!.click();
    const textarea = blockEl.querySelector<HTMLTextAreaElement>(`.${CSS_CLASSES.textarea}`)!;

    const rootKeydownSpy = vi.fn();
    const rootPasteSpy = vi.fn();
    quill.root.addEventListener('keydown', rootKeydownSpy);
    quill.root.addEventListener('paste', rootPasteSpy);

    textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true }));
    textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true }));
    textarea.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    textarea.dispatchEvent(new Event('paste', { bubbles: true }));

    expect(rootKeydownSpy).not.toHaveBeenCalled();
    expect(rootPasteSpy).not.toHaveBeenCalled();
    expect(container.querySelector(`.${CSS_CLASSES.block}`)).not.toBeNull();

    module.destroy();
  });

  it('respects defaultMode: "code" on insert while staying in Preview after switching mode', async () => {
    const { container, module } = createEditor({ defaultMode: 'code' });
    module.insertMermaid('graph TD\n  X --> Y');
    await flushMicrotasks();

    const blockEl = container.querySelector<HTMLElement>(`.${CSS_CLASSES.block}`)!;
    expect(blockEl.getAttribute('data-mode')).toBe('code');

    const textarea = blockEl.querySelector<HTMLTextAreaElement>(`.${CSS_CLASSES.textarea}`)!;
    textarea.value = 'graph TD\n  X --> Z';
    blockEl.querySelector<HTMLButtonElement>(`.${CSS_CLASSES.btnMode}`)!.click();
    await flushMicrotasks();

    const replacedBlock = container.querySelector<HTMLElement>(`.${CSS_CLASSES.block}`)!;
    expect(replacedBlock.getAttribute('data-mode')).toBe('preview');
    expect(replacedBlock.getAttribute(DATA_MERMAID_ATTR)).toBe('graph TD\n  X --> Z');

    module.destroy();
  });

  it('handles committing empty code and invalid syntax non-destructively', async () => {
    const { quill, container, module } = createEditor();
    quill.setContents([{ insert: { mermaid: 'graph TD\n  A --> B' } }, { insert: '\n' }]);
    await flushMicrotasks();

    // Commit empty code -> empty state placeholder shown, zoom controls hidden
    let blockEl = container.querySelector<HTMLElement>(`.${CSS_CLASSES.block}`)!;
    blockEl.querySelector<HTMLButtonElement>(`.${CSS_CLASSES.btnMode}`)!.click();
    let textarea = blockEl.querySelector<HTMLTextAreaElement>(`.${CSS_CLASSES.textarea}`)!;
    textarea.value = '';
    blockEl.querySelector<HTMLButtonElement>(`.${CSS_CLASSES.btnMode}`)!.click();
    await flushMicrotasks();

    blockEl = container.querySelector<HTMLElement>(`.${CSS_CLASSES.block}`)!;
    expect(blockEl.querySelector<HTMLElement>(`.${CSS_CLASSES.empty}`)?.hidden).toBe(false);
    expect(blockEl.querySelector<HTMLElement>(`.${CSS_CLASSES.controls}`)?.hidden).toBe(true);

    // Commit invalid syntax -> error banner shown, code preserved & editable
    renderMock.mockRejectedValueOnce(new Error('Syntax error at line 1'));
    blockEl.querySelector<HTMLButtonElement>(`.${CSS_CLASSES.btnMode}`)!.click();
    textarea = blockEl.querySelector<HTMLTextAreaElement>(`.${CSS_CLASSES.textarea}`)!;
    textarea.value = 'flowchart TD\n  A --> -->';
    blockEl.querySelector<HTMLButtonElement>(`.${CSS_CLASSES.btnMode}`)!.click();
    await flushMicrotasks();

    blockEl = container.querySelector<HTMLElement>(`.${CSS_CLASSES.block}`)!;
    expect(blockEl.querySelector<HTMLElement>(`.${CSS_CLASSES.error}`)?.hidden).toBe(false);
    expect(blockEl.getAttribute(DATA_MERMAID_ATTR)).toBe('flowchart TD\n  A --> -->');
    expect(blockEl.querySelector<HTMLElement>(`.${CSS_CLASSES.controls}`)?.hidden).toBe(true);

    // Can re-enter Code mode to fix broken syntax
    blockEl.querySelector<HTMLButtonElement>(`.${CSS_CLASSES.btnMode}`)!.click();
    expect(blockEl.getAttribute('data-mode')).toBe('code');
    expect(blockEl.querySelector<HTMLElement>(`.${CSS_CLASSES.error}`)?.hidden).toBe(true);

    module.destroy();
  });
});
