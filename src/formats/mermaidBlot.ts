import Quill from 'quill';
import type { EmbedBlot, ScrollBlot } from 'parchment';
import {
  COPY_FEEDBACK_DURATION_MS,
  CSS_CLASSES,
  DATA_MERMAID_ATTR,
  DEFAULT_ZOOM_OPTIONS,
  MERMAID_BLOT_NAME,
  MERMAID_CLASS_NAME,
} from '../constants';
import { extractCodeFromElement } from '../clipboard/mermaidClipboard';
import {
  getEditorContext,
  type MermaidEditorContext,
} from '../context/editorContext';
import {
  getEditorRenderer,
  type MermaidRenderer,
} from '../renderer/mermaidRenderer';
import type {
  CommitCodeOptions,
  MermaidFocusTarget,
  MermaidMode,
  PanZoomState,
} from '../types';
import { copyTextToClipboard } from '../ui/clipboard';
import {
  ICON_CHECK,
  ICON_CODE,
  ICON_COPY,
  ICON_EXPAND,
  ICON_FIT_SCREEN,
  ICON_PREVIEW,
  ICON_ZOOM_IN,
  ICON_ZOOM_OUT,
} from '../ui/icons';
import { PanZoomController } from '../ui/panZoomController';

const BlockEmbed = Quill.import('blots/block/embed') as typeof EmbedBlot;

const ISOLATED_TEXTAREA_EVENTS = [
  'keydown',
  'keyup',
  'keypress',
  'paste',
  'copy',
  'cut',
  'input',
  'beforeinput',
  'compositionstart',
  'compositionend',
  'drop',
] as const;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtmlAttr(text: string): string {
  return escapeHtml(text).replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function extractRawCode(domNode: HTMLElement): string {
  const codeNode = domNode.querySelector<HTMLElement>(
    'pre.mermaid, pre code.language-mermaid, pre code.lang-mermaid, pre',
  );
  if (codeNode) {
    return extractCodeFromElement(codeNode);
  }
  return extractCodeFromElement(domNode);
}

interface BlotElements {
  toolbarEl: HTMLDivElement;
  modeBtn: HTMLButtonElement;
  expandBtn: HTMLButtonElement;
  copyBtn: HTMLButtonElement;
  previewEl: HTMLDivElement;
  viewportEl: HTMLDivElement;
  svgEl: HTMLDivElement;
  emptyEl: HTMLDivElement;
  controlsEl: HTMLDivElement;
  zoomOutBtn: HTMLButtonElement;
  zoomLevelEl: HTMLSpanElement;
  zoomInBtn: HTMLButtonElement;
  zoomFitBtn: HTMLButtonElement;
  codeEl: HTMLDivElement;
  textareaEl: HTMLTextAreaElement;
  errorEl: HTMLDivElement;
  errorMessageEl: HTMLPreElement;
}

function buildContainerDom(node: HTMLElement): BlotElements {
  // Top floating toolbar
  const toolbarEl = document.createElement('div');
  toolbarEl.className = CSS_CLASSES.toolbar;
  toolbarEl.setAttribute('role', 'toolbar');
  toolbarEl.setAttribute('aria-label', 'Mermaid diagram actions');

  const modeBtn = document.createElement('button');
  modeBtn.type = 'button';
  modeBtn.className = `${CSS_CLASSES.btn} ${CSS_CLASSES.btnMode}`;
  modeBtn.setAttribute('aria-label', 'Edit Mermaid code');
  modeBtn.setAttribute('title', 'Edit code');
  modeBtn.setAttribute('aria-pressed', 'false');
  modeBtn.innerHTML = ICON_CODE;

  const expandBtn = document.createElement('button');
  expandBtn.type = 'button';
  expandBtn.className = `${CSS_CLASSES.btn} ${CSS_CLASSES.btnExpand}`;
  expandBtn.setAttribute('aria-label', 'Open diagram in fullscreen');
  expandBtn.setAttribute('title', 'Fullscreen');
  expandBtn.innerHTML = ICON_EXPAND;

  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = `${CSS_CLASSES.btn} ${CSS_CLASSES.btnCopy}`;
  copyBtn.setAttribute('aria-label', 'Copy Mermaid code');
  copyBtn.setAttribute('title', 'Copy code');
  copyBtn.innerHTML = ICON_COPY;

  toolbarEl.appendChild(modeBtn);
  toolbarEl.appendChild(expandBtn);
  toolbarEl.appendChild(copyBtn);

  // Preview stage
  const previewEl = document.createElement('div');
  previewEl.className = CSS_CLASSES.preview;

  const viewportEl = document.createElement('div');
  viewportEl.className = CSS_CLASSES.viewport;

  const svgEl = document.createElement('div');
  svgEl.className = CSS_CLASSES.svg;

  const emptyEl = document.createElement('div');
  emptyEl.className = CSS_CLASSES.empty;
  emptyEl.textContent = 'Empty Mermaid diagram';
  emptyEl.hidden = true;

  viewportEl.appendChild(svgEl);
  viewportEl.appendChild(emptyEl);

  // Bottom floating zoom controls
  const controlsEl = document.createElement('div');
  controlsEl.className = CSS_CLASSES.controls;
  controlsEl.setAttribute('role', 'toolbar');
  controlsEl.setAttribute('aria-label', 'Diagram zoom controls');
  controlsEl.hidden = true;

  const zoomOutBtn = document.createElement('button');
  zoomOutBtn.type = 'button';
  zoomOutBtn.className = `${CSS_CLASSES.btn} ${CSS_CLASSES.zoomOut}`;
  zoomOutBtn.setAttribute('aria-label', 'Zoom out');
  zoomOutBtn.setAttribute('title', 'Zoom out');
  zoomOutBtn.innerHTML = ICON_ZOOM_OUT;

  const zoomLevelEl = document.createElement('span');
  zoomLevelEl.className = CSS_CLASSES.zoomLevel;
  zoomLevelEl.textContent = '100%';

  const zoomInBtn = document.createElement('button');
  zoomInBtn.type = 'button';
  zoomInBtn.className = `${CSS_CLASSES.btn} ${CSS_CLASSES.zoomIn}`;
  zoomInBtn.setAttribute('aria-label', 'Zoom in');
  zoomInBtn.setAttribute('title', 'Zoom in');
  zoomInBtn.innerHTML = ICON_ZOOM_IN;

  const zoomFitBtn = document.createElement('button');
  zoomFitBtn.type = 'button';
  zoomFitBtn.className = `${CSS_CLASSES.btn} ${CSS_CLASSES.zoomFit}`;
  zoomFitBtn.setAttribute('aria-label', 'Fit diagram to screen');
  zoomFitBtn.setAttribute('title', 'Fit to screen');
  zoomFitBtn.innerHTML = ICON_FIT_SCREEN;

  controlsEl.appendChild(zoomOutBtn);
  controlsEl.appendChild(zoomLevelEl);
  controlsEl.appendChild(zoomInBtn);
  controlsEl.appendChild(zoomFitBtn);

  previewEl.appendChild(viewportEl);
  previewEl.appendChild(controlsEl);

  // Code editor stage
  const codeEl = document.createElement('div');
  codeEl.className = CSS_CLASSES.code;
  codeEl.hidden = true;

  const textareaEl = document.createElement('textarea');
  textareaEl.className = CSS_CLASSES.textarea;
  textareaEl.setAttribute('spellcheck', 'false');
  textareaEl.setAttribute('autocomplete', 'off');
  textareaEl.setAttribute('autocapitalize', 'off');
  textareaEl.setAttribute('aria-label', 'Mermaid diagram source code');
  textareaEl.rows = 6;

  codeEl.appendChild(textareaEl);

  // Inline syntax error banner
  const errorEl = document.createElement('div');
  errorEl.className = CSS_CLASSES.error;
  errorEl.setAttribute('role', 'alert');
  errorEl.hidden = true;

  const errorTitleEl = document.createElement('div');
  errorTitleEl.className = CSS_CLASSES.errorTitle;
  errorTitleEl.textContent = 'Mermaid syntax error';

  const errorMessageEl = document.createElement('pre');
  errorMessageEl.className = CSS_CLASSES.errorMessage;

  errorEl.appendChild(errorTitleEl);
  errorEl.appendChild(errorMessageEl);

  node.appendChild(toolbarEl);
  node.appendChild(previewEl);
  node.appendChild(codeEl);
  node.appendChild(errorEl);

  return {
    toolbarEl,
    modeBtn,
    expandBtn,
    copyBtn,
    previewEl,
    viewportEl,
    svgEl,
    emptyEl,
    controlsEl,
    zoomOutBtn,
    zoomLevelEl,
    zoomInBtn,
    zoomFitBtn,
    codeEl,
    textareaEl,
    errorEl,
    errorMessageEl,
  };
}

function queryOrBuildElements(node: HTMLElement): BlotElements {
  const toolbarEl = node.querySelector<HTMLDivElement>(`.${CSS_CLASSES.toolbar}`);
  const modeBtn = node.querySelector<HTMLButtonElement>(`.${CSS_CLASSES.btnMode}`);
  const expandBtn = node.querySelector<HTMLButtonElement>(`.${CSS_CLASSES.btnExpand}`);
  const copyBtn = node.querySelector<HTMLButtonElement>(`.${CSS_CLASSES.btnCopy}`);
  const previewEl = node.querySelector<HTMLDivElement>(`.${CSS_CLASSES.preview}`);
  const viewportEl = node.querySelector<HTMLDivElement>(`.${CSS_CLASSES.viewport}`);
  const svgEl = node.querySelector<HTMLDivElement>(`.${CSS_CLASSES.svg}`);
  const emptyEl = node.querySelector<HTMLDivElement>(`.${CSS_CLASSES.empty}`);
  const controlsEl = node.querySelector<HTMLDivElement>(`.${CSS_CLASSES.controls}`);
  const zoomOutBtn = node.querySelector<HTMLButtonElement>(`.${CSS_CLASSES.zoomOut}`);
  const zoomLevelEl = node.querySelector<HTMLSpanElement>(`.${CSS_CLASSES.zoomLevel}`);
  const zoomInBtn = node.querySelector<HTMLButtonElement>(`.${CSS_CLASSES.zoomIn}`);
  const zoomFitBtn = node.querySelector<HTMLButtonElement>(`.${CSS_CLASSES.zoomFit}`);
  const codeEl = node.querySelector<HTMLDivElement>(`.${CSS_CLASSES.code}`);
  const textareaEl = node.querySelector<HTMLTextAreaElement>(`.${CSS_CLASSES.textarea}`);
  const errorEl = node.querySelector<HTMLDivElement>(`.${CSS_CLASSES.error}`);
  const errorMessageEl = node.querySelector<HTMLPreElement>(
    `.${CSS_CLASSES.errorMessage}`,
  );

  if (
    toolbarEl &&
    modeBtn &&
    expandBtn &&
    copyBtn &&
    previewEl &&
    viewportEl &&
    svgEl &&
    emptyEl &&
    controlsEl &&
    zoomOutBtn &&
    zoomLevelEl &&
    zoomInBtn &&
    zoomFitBtn &&
    codeEl &&
    textareaEl &&
    errorEl &&
    errorMessageEl
  ) {
    return {
      toolbarEl,
      modeBtn,
      expandBtn,
      copyBtn,
      previewEl,
      viewportEl,
      svgEl,
      emptyEl,
      controlsEl,
      zoomOutBtn,
      zoomLevelEl,
      zoomInBtn,
      zoomFitBtn,
      codeEl,
      textareaEl,
      errorEl,
      errorMessageEl,
    };
  }

  node.innerHTML = '';
  return buildContainerDom(node);
}

export class MermaidBlot extends BlockEmbed {
  static blotName = MERMAID_BLOT_NAME;
  static tagName = 'div';
  static className = MERMAID_CLASS_NAME;

  private readonly elements: BlotElements;
  private readonly panZoom: PanZoomController;

  private mode: MermaidMode = 'preview';
  private readOnly = false;
  private hasUserSetMode = false;
  private hasRenderError = false;
  private renderSeq = 0;
  private isDetached = false;
  private copyTimer: ReturnType<typeof setTimeout> | null = null;
  private listenersBound = false;

  static create(value: unknown): HTMLElement {
    const node = super.create(value) as HTMLElement;
    const code = typeof value === 'string' ? value : '';
    node.classList.add(CSS_CLASSES.block);
    node.setAttribute(DATA_MERMAID_ATTR, code);
    node.setAttribute('contenteditable', 'false');
    buildContainerDom(node);
    return node;
  }

  static value(domNode: HTMLElement): string {
    if (domNode.hasAttribute(DATA_MERMAID_ATTR)) {
      return domNode.getAttribute(DATA_MERMAID_ATTR) ?? '';
    }
    return extractRawCode(domNode);
  }

  constructor(scroll: ScrollBlot, domNode: HTMLElement) {
    super(scroll, domNode);

    if (!domNode.hasAttribute(DATA_MERMAID_ATTR)) {
      const rawCode = extractRawCode(domNode);
      domNode.setAttribute(DATA_MERMAID_ATTR, rawCode);
    }

    domNode.classList.add(MERMAID_CLASS_NAME, CSS_CLASSES.block);
    domNode.setAttribute('contenteditable', 'false');

    this.elements = queryOrBuildElements(domNode);

    const context = this.getContext();
    const zoomOptions = context?.zoom ?? DEFAULT_ZOOM_OPTIONS;

    this.panZoom = new PanZoomController({
      viewportEl: this.elements.viewportEl,
      contentEl: this.elements.svgEl,
      zoom: zoomOptions,
      fitMode: 'inline',
      onChange: this.handlePanZoomChange,
    });

    this.bindEvents();

    const initialReadOnly = context?.isReadOnly() ?? false;
    this.setReadOnly(initialReadOnly);

    const pendingInit = context?.consumePendingInit() ?? null;
    if (pendingInit) {
      this.hasUserSetMode = true;
      const targetMode = initialReadOnly ? 'preview' : pendingInit.mode;
      this.setMode(targetMode, { focus: false });
    } else {
      const initialMode = initialReadOnly
        ? 'preview'
        : (context?.defaultMode ?? 'preview');
      this.setMode(initialMode, { focus: false });
    }

    void this.renderDiagram();
  }

  public getCode(): string {
    return MermaidBlot.value(this.domNode as HTMLElement);
  }

  public getDraftCode(): string {
    return this.mode === 'code'
      ? this.elements.textareaEl.value
      : this.getCode();
  }

  public getMode(): MermaidMode {
    return this.mode;
  }

  public isReadOnly(): boolean {
    return this.readOnly;
  }

  public getZoomState(): PanZoomState {
    return this.panZoom.getState();
  }

  public zoomIn(): void {
    this.panZoom.zoomIn();
  }

  public zoomOut(): void {
    this.panZoom.zoomOut();
  }

  public fitToScreen(): void {
    this.panZoom.fitToScreen();
  }

  public setMode(
    nextMode: MermaidMode,
    options: { focus?: boolean } = {},
  ): void {
    const resolvedMode: MermaidMode =
      this.readOnly && nextMode === 'code' ? 'preview' : nextMode;

    this.mode = resolvedMode;

    const root = this.domNode as HTMLElement;
    root.setAttribute('data-mode', resolvedMode);
    root.classList.toggle(CSS_CLASSES.blockCode, resolvedMode === 'code');
    root.classList.toggle(CSS_CLASSES.blockPreview, resolvedMode === 'preview');

    const { modeBtn, previewEl, codeEl, textareaEl, errorEl } = this.elements;

    if (resolvedMode === 'code') {
      textareaEl.value = this.getCode();
      this.resizeTextarea();
      previewEl.hidden = true;
      errorEl.hidden = true;
      codeEl.hidden = false;

      modeBtn.innerHTML = ICON_PREVIEW;
      modeBtn.setAttribute('aria-label', 'Preview Mermaid diagram');
      modeBtn.setAttribute('title', 'Preview diagram');
      modeBtn.setAttribute('aria-pressed', 'true');

      if (options.focus) {
        this.focusTarget('textarea');
      }
    } else {
      codeEl.hidden = true;
      previewEl.hidden = false;
      errorEl.hidden = !this.hasRenderError;

      modeBtn.innerHTML = ICON_CODE;
      modeBtn.setAttribute('aria-label', 'Edit Mermaid code');
      modeBtn.setAttribute('title', 'Edit code');
      modeBtn.setAttribute('aria-pressed', 'false');

      this.panZoom.refresh();

      if (options.focus) {
        this.focusTarget('mode-button');
      }
    }
  }

  public setReadOnly(readOnly: boolean): void {
    this.readOnly = readOnly;

    const root = this.domNode as HTMLElement;
    root.setAttribute('data-readonly', readOnly ? 'true' : 'false');
    root.classList.toggle(CSS_CLASSES.blockReadOnly, readOnly);

    const { modeBtn, textareaEl } = this.elements;
    modeBtn.hidden = readOnly;
    modeBtn.disabled = readOnly;

    if (readOnly && this.mode === 'code') {
      textareaEl.value = this.getCode();
      this.setMode('preview', { focus: false });
    }
  }

  public focusTarget(target: MermaidFocusTarget = 'none'): void {
    if (this.isDetached || target === 'none') {
      return;
    }

    if (target === 'textarea') {
      const { textareaEl } = this.elements;
      if (!this.elements.codeEl.hidden && typeof textareaEl.focus === 'function') {
        textareaEl.focus();
      }
      return;
    }

    if (target === 'mode-button') {
      const { modeBtn } = this.elements;
      if (!modeBtn.hidden && !modeBtn.disabled && typeof modeBtn.focus === 'function') {
        modeBtn.focus();
      }
    }
  }

  public syncWithContext(): void {
    const context = this.getContext();
    if (!context) {
      return;
    }

    this.panZoom.updateZoomOptions(context.zoom);
    const isReadOnly = context.isReadOnly();
    this.setReadOnly(isReadOnly);

    if (!this.hasUserSetMode) {
      this.setMode(isReadOnly ? 'preview' : context.defaultMode, {
        focus: false,
      });
    }

    void this.renderDiagram(context.renderer);
  }

  public async renderDiagram(rendererOverride?: MermaidRenderer): Promise<void> {
    const seq = ++this.renderSeq;
    const code = this.getCode();
    const { svgEl, emptyEl, errorEl, errorMessageEl, controlsEl } = this.elements;

    if (code.trim().length === 0) {
      this.hasRenderError = false;
      svgEl.innerHTML = '';
      svgEl.hidden = true;
      errorEl.hidden = true;
      controlsEl.hidden = true;
      emptyEl.hidden = false;
      this.panZoom.reset();
      return;
    }

    emptyEl.hidden = true;
    errorEl.hidden = true;

    const editorRoot = (this.scroll?.domNode as HTMLElement | undefined) ?? null;
    const renderer =
      rendererOverride ??
      this.getContext()?.renderer ??
      getEditorRenderer(editorRoot);

    try {
      const { svg, bindFunctions } = await renderer.render(code);
      if (seq !== this.renderSeq || this.isDetached) {
        return;
      }
      this.hasRenderError = false;
      svgEl.innerHTML = svg;
      svgEl.hidden = false;
      errorEl.hidden = true;
      emptyEl.hidden = true;
      controlsEl.hidden = false;
      bindFunctions?.(svgEl);
      this.panZoom.refresh();
    } catch (error) {
      if (seq !== this.renderSeq || this.isDetached) {
        return;
      }
      this.hasRenderError = true;
      svgEl.innerHTML = '';
      svgEl.hidden = true;
      emptyEl.hidden = true;
      controlsEl.hidden = true;
      errorMessageEl.textContent =
        error instanceof Error ? error.message : String(error);
      errorEl.hidden = this.mode === 'code';
    }
  }

  public html(): string {
    const code = this.getCode();
    return `<div class="${MERMAID_CLASS_NAME}" ${DATA_MERMAID_ATTR}="${escapeHtmlAttr(code)}">${escapeHtml(code)}</div>`;
  }

  public attach(): void {
    this.isDetached = false;
    super.attach();
  }

  public detach(): void {
    this.isDetached = true;
    this.renderSeq += 1;
    this.clearCopyTimer();
    this.unbindEvents();
    this.panZoom.destroy();
    super.detach();
  }

  private getContext(): MermaidEditorContext | null {
    const editorRoot = (this.scroll?.domNode as HTMLElement | undefined) ?? null;
    return getEditorContext(editorRoot);
  }

  private bindEvents(): void {
    if (this.listenersBound) {
      return;
    }
    this.listenersBound = true;

    const {
      modeBtn,
      expandBtn,
      copyBtn,
      zoomOutBtn,
      zoomInBtn,
      zoomFitBtn,
      textareaEl,
    } = this.elements;

    const buttons = [
      modeBtn,
      expandBtn,
      copyBtn,
      zoomOutBtn,
      zoomInBtn,
      zoomFitBtn,
    ];

    for (const btn of buttons) {
      btn.addEventListener('mousedown', this.handleButtonMouseDown);
      btn.addEventListener('keydown', this.handleStopPropagation);
    }

    modeBtn.addEventListener('click', this.handleModeClick);
    expandBtn.addEventListener('click', this.handleExpandClick);
    copyBtn.addEventListener('click', this.handleCopyClick);
    zoomOutBtn.addEventListener('click', this.handleZoomOutClick);
    zoomInBtn.addEventListener('click', this.handleZoomInClick);
    zoomFitBtn.addEventListener('click', this.handleZoomFitClick);

    textareaEl.addEventListener('input', this.handleTextareaInput);
    textareaEl.addEventListener('blur', this.handleTextareaBlur);

    for (const eventName of ISOLATED_TEXTAREA_EVENTS) {
      textareaEl.addEventListener(eventName, this.handleStopPropagation);
    }
  }

  private unbindEvents(): void {
    if (!this.listenersBound) {
      return;
    }
    this.listenersBound = false;

    const {
      modeBtn,
      expandBtn,
      copyBtn,
      zoomOutBtn,
      zoomInBtn,
      zoomFitBtn,
      textareaEl,
    } = this.elements;

    const buttons = [
      modeBtn,
      expandBtn,
      copyBtn,
      zoomOutBtn,
      zoomInBtn,
      zoomFitBtn,
    ];

    for (const btn of buttons) {
      btn.removeEventListener('mousedown', this.handleButtonMouseDown);
      btn.removeEventListener('keydown', this.handleStopPropagation);
    }

    modeBtn.removeEventListener('click', this.handleModeClick);
    expandBtn.removeEventListener('click', this.handleExpandClick);
    copyBtn.removeEventListener('click', this.handleCopyClick);
    zoomOutBtn.removeEventListener('click', this.handleZoomOutClick);
    zoomInBtn.removeEventListener('click', this.handleZoomInClick);
    zoomFitBtn.removeEventListener('click', this.handleZoomFitClick);

    textareaEl.removeEventListener('input', this.handleTextareaInput);
    textareaEl.removeEventListener('blur', this.handleTextareaBlur);

    for (const eventName of ISOLATED_TEXTAREA_EVENTS) {
      textareaEl.removeEventListener(eventName, this.handleStopPropagation);
    }
  }

  private commitDraft(nextCode: string, options: CommitCodeOptions): void {
    if (this.readOnly || this.isDetached) {
      return;
    }

    this.hasUserSetMode = true;
    const context = this.getContext();
    if (context) {
      context.commitCode(this, nextCode, options);
      return;
    }

    // Standalone fallback when mounted outside MermaidModule
    const changed = nextCode !== this.getCode();
    if (changed) {
      (this.domNode as HTMLElement).setAttribute(DATA_MERMAID_ATTR, nextCode);
      void this.renderDiagram();
    }
    this.setMode(options.targetMode, { focus: false });
    this.focusTarget(options.restoreFocus);
  }

  private resizeTextarea(): void {
    const { textareaEl } = this.elements;
    const lineCount = textareaEl.value.split('\n').length;
    textareaEl.rows = Math.max(4, Math.min(24, lineCount + 1));
    textareaEl.style.height = 'auto';
    if (textareaEl.scrollHeight > 0) {
      textareaEl.style.height = `${Math.min(480, textareaEl.scrollHeight)}px`;
    }
  }

  private clearCopyTimer(): void {
    if (this.copyTimer !== null) {
      clearTimeout(this.copyTimer);
      this.copyTimer = null;
    }
  }

  private resetCopyButton(): void {
    this.clearCopyTimer();
    const { copyBtn } = this.elements;
    copyBtn.classList.remove(CSS_CLASSES.btnCopied);
    copyBtn.removeAttribute('data-copied');
    copyBtn.setAttribute('aria-label', 'Copy Mermaid code');
    copyBtn.setAttribute('title', 'Copy code');
    copyBtn.innerHTML = ICON_COPY;
  }

  private handlePanZoomChange = (state: PanZoomState): void => {
    const { zoomLevelEl, zoomInBtn, zoomOutBtn } = this.elements;
    zoomLevelEl.textContent = `${Math.round(state.scale * 100)}%`;
    zoomInBtn.disabled = !state.canZoomIn;
    zoomOutBtn.disabled = !state.canZoomOut;
  };

  private handleStopPropagation = (event: Event): void => {
    event.stopPropagation();
  };

  private handleButtonMouseDown = (event: MouseEvent): void => {
    // Prevent blurring the code textarea or shifting Quill selection before click executes.
    event.preventDefault();
  };

  private handleModeClick = (event: MouseEvent): void => {
    event.preventDefault();
    event.stopPropagation();

    if (this.readOnly) {
      return;
    }

    this.hasUserSetMode = true;

    if (this.mode === 'preview') {
      this.setMode('code', { focus: true });
      return;
    }

    this.commitDraft(this.elements.textareaEl.value, {
      targetMode: 'preview',
      restoreFocus: 'mode-button',
    });
  };

  private handleExpandClick = (event: MouseEvent): void => {
    event.preventDefault();
    event.stopPropagation();

    const context = this.getContext();
    context?.openFullscreen(this.getDraftCode(), this.elements.expandBtn);
  };

  private handleCopyClick = async (event: MouseEvent): Promise<void> => {
    event.preventDefault();
    event.stopPropagation();

    const copied = await copyTextToClipboard(this.getDraftCode());
    if (!copied || this.isDetached) {
      return;
    }

    this.clearCopyTimer();
    const { copyBtn } = this.elements;
    copyBtn.classList.add(CSS_CLASSES.btnCopied);
    copyBtn.setAttribute('data-copied', 'true');
    copyBtn.setAttribute('aria-label', 'Copied Mermaid code');
    copyBtn.setAttribute('title', 'Copied!');
    copyBtn.innerHTML = ICON_CHECK;

    this.copyTimer = setTimeout(() => {
      this.copyTimer = null;
      if (!this.isDetached) {
        this.resetCopyButton();
      }
    }, COPY_FEEDBACK_DURATION_MS);
  };

  private handleZoomOutClick = (event: MouseEvent): void => {
    event.preventDefault();
    event.stopPropagation();
    this.panZoom.zoomOut();
  };

  private handleZoomInClick = (event: MouseEvent): void => {
    event.preventDefault();
    event.stopPropagation();
    this.panZoom.zoomIn();
  };

  private handleZoomFitClick = (event: MouseEvent): void => {
    event.preventDefault();
    event.stopPropagation();
    this.panZoom.fitToScreen();
  };

  private handleTextareaInput = (): void => {
    this.resizeTextarea();
  };

  private handleTextareaBlur = (event: FocusEvent): void => {
    if (this.isDetached || this.readOnly || this.mode !== 'code') {
      return;
    }

    const relatedTarget = event.relatedTarget as Node | null;
    if (relatedTarget && this.domNode.contains(relatedTarget)) {
      return;
    }

    const draft = this.elements.textareaEl.value;
    if (draft !== this.getCode()) {
      this.commitDraft(draft, {
        targetMode: 'code',
        restoreFocus: 'none',
      });
    }
  };
}
