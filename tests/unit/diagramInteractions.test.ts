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
  COPY_FEEDBACK_DURATION_MS,
  CSS_CLASSES,
} from '../../src/index';

Quill.register('modules/mermaid', MermaidModule);

async function flushMicrotasks(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 0));
}

function dispatchPointerEvent(
  target: EventTarget,
  type: string,
  init: { clientX?: number; clientY?: number; button?: number; pointerId?: number; pointerType?: string } = {},
): void {
  const EventCtor =
    typeof PointerEvent !== 'undefined' ? PointerEvent : MouseEvent;
  const event = new EventCtor(type, {
    bubbles: true,
    cancelable: true,
    clientX: init.clientX ?? 0,
    clientY: init.clientY ?? 0,
    button: init.button ?? 0,
  });
  Object.defineProperty(event, 'pointerId', { value: init.pointerId ?? 1 });
  Object.defineProperty(event, 'pointerType', { value: init.pointerType ?? 'mouse' });
  target.dispatchEvent(event);
}

describe('Mermaid Diagram Interactions, Fullscreen, Copy & Read-Only', () => {
  beforeEach(() => {
    initializeMock.mockReset();
    renderMock.mockReset();
    renderMock.mockImplementation(async (id: string) => ({
      svg: `<svg id="${id}" width="400" height="200"><rect width="400" height="200" /></svg>`,
    }));
    document.body.innerHTML = '';
    document.body.style.overflow = '';
  });

  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
    document.body.style.overflow = '';
  });

  it('supports zoom in, zoom out, min/max clamping, fit to screen, and drag-to-pan without history pollution', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const quill = new Quill(container, {
      theme: 'snow',
      modules: {
        mermaid: {
          zoom: { min: 0.5, max: 1.5, step: 0.5 },
        },
      },
    });
    const mod = quill.getModule('mermaid') as MermaidModule;

    quill.setContents([{ insert: { mermaid: 'graph TD\n  A --> B' } }, { insert: '\n' }]);
    quill.history.clear();
    await flushMicrotasks();

    const blockEl = container.querySelector<HTMLElement>(`.${CSS_CLASSES.block}`)!;
    const viewportEl = blockEl.querySelector<HTMLElement>(`.${CSS_CLASSES.viewport}`)!;
    const svgEl = blockEl.querySelector<HTMLElement>(`.${CSS_CLASSES.svg}`)!;
    const zoomInBtn = blockEl.querySelector<HTMLButtonElement>(`.${CSS_CLASSES.zoomIn}`)!;
    const zoomOutBtn = blockEl.querySelector<HTMLButtonElement>(`.${CSS_CLASSES.zoomOut}`)!;
    const zoomFitBtn = blockEl.querySelector<HTMLButtonElement>(`.${CSS_CLASSES.zoomFit}`)!;
    const zoomLevelEl = blockEl.querySelector<HTMLElement>(`.${CSS_CLASSES.zoomLevel}`)!;

    expect(zoomLevelEl.textContent).toBe('100%');
    expect(zoomInBtn.disabled).toBe(false);
    expect(zoomOutBtn.disabled).toBe(false);

    // Zoom in to max (150%)
    zoomInBtn.click();
    expect(zoomLevelEl.textContent).toBe('150%');
    expect(zoomInBtn.disabled).toBe(true);
    expect(svgEl.style.transform).toContain('scale(1.5)');
    expect(viewportEl.classList.contains(CSS_CLASSES.viewportPannable)).toBe(true);

    // Drag to pan while zoomed in
    dispatchPointerEvent(viewportEl, 'pointerdown', { clientX: 100, clientY: 100 });
    expect(viewportEl.classList.contains(CSS_CLASSES.viewportPanning)).toBe(true);
    dispatchPointerEvent(window, 'pointermove', { clientX: 140, clientY: 125 });
    expect(svgEl.style.transform).toBe('translate3d(40px, 25px, 0) scale(1.5)');
    dispatchPointerEvent(window, 'pointerup', { clientX: 140, clientY: 125 });
    expect(viewportEl.classList.contains(CSS_CLASSES.viewportPanning)).toBe(false);

    // Fit to screen resets pan & scale
    zoomFitBtn.click();
    expect(zoomLevelEl.textContent).toBe('100%');
    expect(svgEl.style.transform).toBe('');

    // Zoom out to min (50%)
    zoomOutBtn.click();
    expect(zoomLevelEl.textContent).toBe('50%');
    expect(zoomOutBtn.disabled).toBe(true);

    // Verify wheel event is not prevented (does not hijack page scrolling)
    const wheelEvent = new WheelEvent('wheel', { deltaY: 100, bubbles: true, cancelable: true });
    viewportEl.dispatchEvent(wheelEvent);
    expect(wheelEvent.defaultPrevented).toBe(false);

    // None of these UI interactions pollute Undo history
    expect(quill.history.stack.undo.length).toBe(0);

    mod.destroy();
  });

  it('copies raw code (and live draft in Code mode) with temporary Copied feedback', async () => {
    vi.useFakeTimers();
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const quill = new Quill(container, {
      theme: 'snow',
      modules: { mermaid: {} },
    });
    const mod = quill.getModule('mermaid') as MermaidModule;

    const source = 'pie title Pets\n  "Dogs" : 60\n  "Cats" : 40';
    quill.setContents([{ insert: { mermaid: source } }, { insert: '\n' }]);
    await vi.advanceTimersByTimeAsync(1);

    const blockEl = container.querySelector<HTMLElement>(`.${CSS_CLASSES.block}`)!;
    const copyBtn = blockEl.querySelector<HTMLButtonElement>(`.${CSS_CLASSES.btnCopy}`)!;

    copyBtn.click();
    await Promise.resolve();
    await Promise.resolve();

    expect(writeTextMock).toHaveBeenCalledWith(source);
    expect(copyBtn.classList.contains(CSS_CLASSES.btnCopied)).toBe(true);
    expect(copyBtn.getAttribute('data-copied')).toBe('true');

    // Feedback resets after duration
    await vi.advanceTimersByTimeAsync(COPY_FEEDBACK_DURATION_MS + 10);
    expect(copyBtn.classList.contains(CSS_CLASSES.btnCopied)).toBe(false);
    expect(copyBtn.getAttribute('data-copied')).toBeNull();

    // In Code mode, Copy copies the live draft
    blockEl.querySelector<HTMLButtonElement>(`.${CSS_CLASSES.btnMode}`)!.click();
    const textarea = blockEl.querySelector<HTMLTextAreaElement>(`.${CSS_CLASSES.textarea}`)!;
    textarea.value = 'pie title Updated\n  "Birds" : 100';

    copyBtn.click();
    await Promise.resolve();
    await Promise.resolve();
    expect(writeTextMock).toHaveBeenLastCalledWith('pie title Updated\n  "Birds" : 100');

    mod.destroy();
  });

  it('opens fullscreen modal with a fresh unique render ID, supports zoom/close, and restores focus', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const quill = new Quill(container, {
      theme: 'bubble',
      modules: { mermaid: {} },
    });
    const mod = quill.getModule('mermaid') as MermaidModule;

    quill.setContents([{ insert: { mermaid: 'graph TD\n  A --> B' } }, { insert: '\n' }]);
    await flushMicrotasks();

    const inlineRenderId = renderMock.mock.calls[0]?.[0];
    const blockEl = container.querySelector<HTMLElement>(`.${CSS_CLASSES.block}`)!;
    const expandBtn = blockEl.querySelector<HTMLButtonElement>(`.${CSS_CLASSES.btnExpand}`)!;

    expandBtn.click();
    await flushMicrotasks();

    const modalEl = document.body.querySelector<HTMLElement>(`.${CSS_CLASSES.modal}`);
    expect(modalEl).not.toBeNull();
    expect(modalEl?.classList.contains(CSS_CLASSES.modalOpen)).toBe(true);
    expect(modalEl?.classList.contains(CSS_CLASSES.modalBubble)).toBe(true);
    expect(document.body.style.overflow).toBe('hidden');

    // Rendered with a fresh unique ID (no duplicate SVG ID collision with inline diagram)
    const modalRenderId = renderMock.mock.calls[renderMock.mock.calls.length - 1]?.[0];
    expect(modalRenderId).toBeDefined();
    expect(modalRenderId).not.toBe(inlineRenderId);
    expect(modalEl?.querySelector(`.${CSS_CLASSES.modalSvg}`)?.innerHTML).toContain(
      modalRenderId,
    );

    // Zoom inside modal works independently of inline diagram
    const modalZoomIn = modalEl!.querySelector<HTMLButtonElement>(`.${CSS_CLASSES.zoomIn}`)!;
    const modalZoomLevel = modalEl!.querySelector<HTMLElement>(`.${CSS_CLASSES.zoomLevel}`)!;
    modalZoomIn.click();
    expect(modalZoomLevel.textContent).toBe('125%');
    expect(
      blockEl.querySelector<HTMLElement>(`.${CSS_CLASSES.zoomLevel}`)?.textContent,
    ).toBe('100%');

    // Close with Escape restores body overflow and focus to Expand button
    document.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }),
    );
    expect(document.body.querySelector(`.${CSS_CLASSES.modal}`)).toBeNull();
    expect(document.body.style.overflow).toBe('');
    expect(document.activeElement).toBe(expandBtn);

    // Reopen and close via backdrop click
    expandBtn.click();
    await flushMicrotasks();
    document.body
      .querySelector<HTMLElement>(`.${CSS_CLASSES.modalBackdrop}`)!
      .click();
    expect(document.body.querySelector(`.${CSS_CLASSES.modal}`)).toBeNull();

    mod.destroy();
  });

  it('synchronizes read-only mode (initial & runtime disable/enable) while preserving view, zoom, fullscreen, and copy', async () => {
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    const container = document.createElement('div');
    document.body.appendChild(container);
    const quill = new Quill(container, {
      theme: 'snow',
      modules: { mermaid: {} },
    });
    const mod = quill.getModule('mermaid') as MermaidModule;

    const code = 'graph LR\n  Read --> Only';
    quill.setContents([{ insert: { mermaid: code } }, { insert: '\n' }]);
    await flushMicrotasks();

    const blockEl = container.querySelector<HTMLElement>(`.${CSS_CLASSES.block}`)!;
    const modeBtn = blockEl.querySelector<HTMLButtonElement>(`.${CSS_CLASSES.btnMode}`)!;
    const expandBtn = blockEl.querySelector<HTMLButtonElement>(`.${CSS_CLASSES.btnExpand}`)!;
    const copyBtn = blockEl.querySelector<HTMLButtonElement>(`.${CSS_CLASSES.btnCopy}`)!;
    const zoomInBtn = blockEl.querySelector<HTMLButtonElement>(`.${CSS_CLASSES.zoomIn}`)!;
    const zoomLevelEl = blockEl.querySelector<HTMLElement>(`.${CSS_CLASSES.zoomLevel}`)!;

    // Enter Code mode before switching editor to read-only
    modeBtn.click();
    expect(blockEl.getAttribute('data-mode')).toBe('code');

    // Disable editor at runtime
    quill.disable();
    await flushMicrotasks();

    // Automatically exits Code mode and hides Switch Mode button
    expect(blockEl.getAttribute('data-readonly')).toBe('true');
    expect(blockEl.getAttribute('data-mode')).toBe('preview');
    expect(modeBtn.hidden).toBe(true);
    expect(modeBtn.disabled).toBe(true);

    // View interactions still work in read-only mode
    zoomInBtn.click();
    expect(zoomLevelEl.textContent).toBe('125%');

    copyBtn.click();
    await Promise.resolve();
    expect(writeTextMock).toHaveBeenCalledWith(code);

    expandBtn.click();
    await flushMicrotasks();
    expect(document.body.querySelector(`.${CSS_CLASSES.modal}`)).not.toBeNull();
    mod.getFullscreenModal()?.close();

    // Re-enabling editor restores Switch Mode button
    quill.enable(true);
    await flushMicrotasks();
    expect(blockEl.getAttribute('data-readonly')).toBe('false');
    expect(modeBtn.hidden).toBe(false);
    expect(modeBtn.disabled).toBe(false);

    mod.destroy();
  });

  it('keeps multiple Quill editor instances isolated for read-only, zoom, and theme', async () => {
    const containerA = document.createElement('div');
    const containerB = document.createElement('div');
    document.body.appendChild(containerA);
    document.body.appendChild(containerB);

    const quillA = new Quill(containerA, {
      theme: 'snow',
      readOnly: true,
      modules: {
        mermaid: { zoom: { min: 0.5, max: 2, step: 0.5 } },
      },
    });
    const quillB = new Quill(containerB, {
      theme: 'bubble',
      readOnly: false,
      modules: {
        mermaid: { zoom: { min: 0.25, max: 4, step: 0.25 } },
      },
    });

    quillA.setContents([{ insert: { mermaid: 'graph TD\n  A --> B' } }, { insert: '\n' }]);
    quillB.setContents([{ insert: { mermaid: 'graph TD\n  C --> D' } }, { insert: '\n' }]);
    await flushMicrotasks();

    const blockA = containerA.querySelector<HTMLElement>(`.${CSS_CLASSES.block}`)!;
    const blockB = containerB.querySelector<HTMLElement>(`.${CSS_CLASSES.block}`)!;

    expect(blockA.getAttribute('data-readonly')).toBe('true');
    expect(blockB.getAttribute('data-readonly')).toBe('false');

    blockA.querySelector<HTMLButtonElement>(`.${CSS_CLASSES.zoomIn}`)!.click();
    blockB.querySelector<HTMLButtonElement>(`.${CSS_CLASSES.zoomIn}`)!.click();

    expect(blockA.querySelector(`.${CSS_CLASSES.zoomLevel}`)?.textContent).toBe('150%');
    expect(blockB.querySelector(`.${CSS_CLASSES.zoomLevel}`)?.textContent).toBe('125%');

    (quillA.getModule('mermaid') as MermaidModule).destroy();
    (quillB.getModule('mermaid') as MermaidModule).destroy();
  });
});
