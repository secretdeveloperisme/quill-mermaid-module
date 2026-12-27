import Quill from 'quill';
import type { EmbedBlot, ScrollBlot } from 'parchment';
import {
  CSS_CLASSES,
  DATA_MERMAID_ATTR,
  MERMAID_BLOT_NAME,
  MERMAID_CLASS_NAME,
} from '../constants';
import { getEditorRenderer, type MermaidRenderer } from '../renderer/mermaidRenderer';

const BlockEmbed = Quill.import('blots/block/embed') as typeof EmbedBlot;

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtmlAttr(text: string): string {
  return escapeHtml(text)
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function extractRawCode(domNode: HTMLElement): string {
  const codeNode = domNode.querySelector('pre.mermaid, pre code.language-mermaid, pre');
  if (codeNode) {
    return (codeNode.textContent ?? '').trim();
  }
  return (domNode.textContent ?? '').trim();
}

interface BlotElements {
  previewEl: HTMLElement;
  svgEl: HTMLElement;
  emptyEl: HTMLElement;
  errorEl: HTMLElement;
  errorMessageEl: HTMLElement;
}

function buildContainerDom(node: HTMLElement): BlotElements {
  const previewEl = document.createElement('div');
  previewEl.className = CSS_CLASSES.preview;

  const svgEl = document.createElement('div');
  svgEl.className = CSS_CLASSES.svg;

  const emptyEl = document.createElement('div');
  emptyEl.className = CSS_CLASSES.empty;
  emptyEl.textContent = 'Empty Mermaid diagram';
  emptyEl.hidden = true;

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

  previewEl.appendChild(svgEl);
  previewEl.appendChild(emptyEl);

  node.appendChild(previewEl);
  node.appendChild(errorEl);

  return { previewEl, svgEl, emptyEl, errorEl, errorMessageEl };
}

function queryOrBuildElements(node: HTMLElement): BlotElements {
  const previewEl = node.querySelector<HTMLElement>(`.${CSS_CLASSES.preview}`);
  const svgEl = node.querySelector<HTMLElement>(`.${CSS_CLASSES.svg}`);
  const emptyEl = node.querySelector<HTMLElement>(`.${CSS_CLASSES.empty}`);
  const errorEl = node.querySelector<HTMLElement>(`.${CSS_CLASSES.error}`);
  const errorMessageEl = node.querySelector<HTMLElement>(`.${CSS_CLASSES.errorMessage}`);

  if (previewEl && svgEl && emptyEl && errorEl && errorMessageEl) {
    return { previewEl, svgEl, emptyEl, errorEl, errorMessageEl };
  }

  node.innerHTML = '';
  return buildContainerDom(node);
}

export class MermaidBlot extends BlockEmbed {
  static blotName = MERMAID_BLOT_NAME;
  static tagName = 'div';
  static className = MERMAID_CLASS_NAME;

  private readonly elements: BlotElements;
  private renderSeq = 0;
  private isDetached = false;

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
    void this.renderDiagram();
  }

  public getCode(): string {
    return MermaidBlot.value(this.domNode as HTMLElement);
  }

  public async renderDiagram(rendererOverride?: MermaidRenderer): Promise<void> {
    const seq = ++this.renderSeq;
    const code = this.getCode();
    const { svgEl, emptyEl, errorEl, errorMessageEl } = this.elements;

    if (code.trim().length === 0) {
      svgEl.innerHTML = '';
      svgEl.hidden = true;
      errorEl.hidden = true;
      emptyEl.hidden = false;
      return;
    }

    emptyEl.hidden = true;
    errorEl.hidden = true;

    const editorRoot = (this.scroll?.domNode as HTMLElement | undefined) ?? null;
    const renderer = rendererOverride ?? getEditorRenderer(editorRoot);

    try {
      const { svg, bindFunctions } = await renderer.render(code);
      if (seq !== this.renderSeq || this.isDetached) {
        return;
      }
      svgEl.innerHTML = svg;
      svgEl.hidden = false;
      errorEl.hidden = true;
      emptyEl.hidden = true;
      bindFunctions?.(svgEl);
    } catch (error) {
      if (seq !== this.renderSeq || this.isDetached) {
        return;
      }
      svgEl.innerHTML = '';
      svgEl.hidden = true;
      emptyEl.hidden = true;
      errorMessageEl.textContent =
        error instanceof Error ? error.message : String(error);
      errorEl.hidden = false;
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
    super.detach();
  }
}
