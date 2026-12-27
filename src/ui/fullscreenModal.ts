import { COPY_FEEDBACK_DURATION_MS, CSS_CLASSES } from '../constants';
import type { MermaidRenderer } from '../renderer/mermaidRenderer';
import type {
  PanZoomState,
  QuillThemeName,
  ResolvedMermaidZoomOptions,
} from '../types';
import { copyTextToClipboard } from './clipboard';
import {
  ICON_CHECK,
  ICON_CLOSE,
  ICON_COPY,
  ICON_FIT_SCREEN,
  ICON_ZOOM_IN,
  ICON_ZOOM_OUT,
} from './icons';
import { PanZoomController } from './panZoomController';

export interface FullscreenModalOptions {
  renderer: MermaidRenderer;
  zoom: ResolvedMermaidZoomOptions;
  theme: QuillThemeName;
}

export class FullscreenModal {
  private readonly renderer: MermaidRenderer;
  private readonly zoom: ResolvedMermaidZoomOptions;
  private readonly theme: QuillThemeName;

  private readonly rootEl: HTMLDivElement;
  private readonly backdropEl: HTMLDivElement;
  private readonly dialogEl: HTMLDivElement;
  private readonly copyBtn: HTMLButtonElement;
  private readonly closeBtn: HTMLButtonElement;
  private readonly viewportEl: HTMLDivElement;
  private readonly svgEl: HTMLDivElement;
  private readonly emptyEl: HTMLDivElement;
  private readonly errorEl: HTMLDivElement;
  private readonly errorMessageEl: HTMLPreElement;
  private readonly controlsEl: HTMLDivElement;
  private readonly zoomOutBtn: HTMLButtonElement;
  private readonly zoomLevelEl: HTMLSpanElement;
  private readonly zoomInBtn: HTMLButtonElement;
  private readonly zoomFitBtn: HTMLButtonElement;

  private readonly panZoom: PanZoomController;

  private openState = false;
  private destroyed = false;
  private currentCode = '';
  private renderSeq = 0;
  private triggerEl: HTMLElement | null = null;
  private previousBodyOverflow: string | null = null;
  private copyTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(options: FullscreenModalOptions) {
    this.renderer = options.renderer;
    this.zoom = { ...options.zoom };
    this.theme = options.theme;

    this.rootEl = document.createElement('div');
    this.rootEl.className = [
      CSS_CLASSES.modal,
      this.theme === 'bubble' ? CSS_CLASSES.modalBubble : CSS_CLASSES.modalSnow,
    ].join(' ');
    this.rootEl.setAttribute('role', 'dialog');
    this.rootEl.setAttribute('aria-modal', 'true');
    this.rootEl.setAttribute('aria-label', 'Mermaid diagram fullscreen preview');

    this.backdropEl = document.createElement('div');
    this.backdropEl.className = CSS_CLASSES.modalBackdrop;

    this.dialogEl = document.createElement('div');
    this.dialogEl.className = CSS_CLASSES.modalDialog;

    const headerEl = document.createElement('div');
    headerEl.className = CSS_CLASSES.modalHeader;

    const titleEl = document.createElement('div');
    titleEl.className = CSS_CLASSES.modalTitle;
    titleEl.textContent = 'Mermaid diagram';

    const actionsEl = document.createElement('div');
    actionsEl.className = CSS_CLASSES.modalActions;

    this.copyBtn = document.createElement('button');
    this.copyBtn.type = 'button';
    this.copyBtn.className = `${CSS_CLASSES.btn} ${CSS_CLASSES.btnCopy}`;
    this.copyBtn.setAttribute('aria-label', 'Copy Mermaid code');
    this.copyBtn.setAttribute('title', 'Copy Mermaid code');
    this.copyBtn.innerHTML = ICON_COPY;

    this.closeBtn = document.createElement('button');
    this.closeBtn.type = 'button';
    this.closeBtn.className = `${CSS_CLASSES.btn} ${CSS_CLASSES.modalClose}`;
    this.closeBtn.setAttribute('aria-label', 'Close fullscreen preview');
    this.closeBtn.setAttribute('title', 'Close (Esc)');
    this.closeBtn.innerHTML = ICON_CLOSE;

    actionsEl.appendChild(this.copyBtn);
    actionsEl.appendChild(this.closeBtn);
    headerEl.appendChild(titleEl);
    headerEl.appendChild(actionsEl);

    const bodyEl = document.createElement('div');
    bodyEl.className = CSS_CLASSES.modalBody;

    this.viewportEl = document.createElement('div');
    this.viewportEl.className = `${CSS_CLASSES.viewport} ${CSS_CLASSES.modalViewport}`;

    this.svgEl = document.createElement('div');
    this.svgEl.className = `${CSS_CLASSES.svg} ${CSS_CLASSES.modalSvg}`;

    this.emptyEl = document.createElement('div');
    this.emptyEl.className = CSS_CLASSES.empty;
    this.emptyEl.textContent = 'Empty Mermaid diagram';
    this.emptyEl.hidden = true;

    this.errorEl = document.createElement('div');
    this.errorEl.className = CSS_CLASSES.error;
    this.errorEl.setAttribute('role', 'alert');
    this.errorEl.hidden = true;

    const errorTitleEl = document.createElement('div');
    errorTitleEl.className = CSS_CLASSES.errorTitle;
    errorTitleEl.textContent = 'Mermaid syntax error';

    this.errorMessageEl = document.createElement('pre');
    this.errorMessageEl.className = CSS_CLASSES.errorMessage;

    this.errorEl.appendChild(errorTitleEl);
    this.errorEl.appendChild(this.errorMessageEl);

    this.viewportEl.appendChild(this.svgEl);
    this.viewportEl.appendChild(this.emptyEl);
    this.viewportEl.appendChild(this.errorEl);

    this.controlsEl = document.createElement('div');
    this.controlsEl.className = CSS_CLASSES.controls;
    this.controlsEl.setAttribute('role', 'toolbar');
    this.controlsEl.setAttribute('aria-label', 'Diagram zoom controls');

    this.zoomOutBtn = document.createElement('button');
    this.zoomOutBtn.type = 'button';
    this.zoomOutBtn.className = `${CSS_CLASSES.btn} ${CSS_CLASSES.zoomOut}`;
    this.zoomOutBtn.setAttribute('aria-label', 'Zoom out');
    this.zoomOutBtn.setAttribute('title', 'Zoom out');
    this.zoomOutBtn.innerHTML = ICON_ZOOM_OUT;

    this.zoomLevelEl = document.createElement('span');
    this.zoomLevelEl.className = CSS_CLASSES.zoomLevel;
    this.zoomLevelEl.textContent = '100%';

    this.zoomInBtn = document.createElement('button');
    this.zoomInBtn.type = 'button';
    this.zoomInBtn.className = `${CSS_CLASSES.btn} ${CSS_CLASSES.zoomIn}`;
    this.zoomInBtn.setAttribute('aria-label', 'Zoom in');
    this.zoomInBtn.setAttribute('title', 'Zoom in');
    this.zoomInBtn.innerHTML = ICON_ZOOM_IN;

    this.zoomFitBtn = document.createElement('button');
    this.zoomFitBtn.type = 'button';
    this.zoomFitBtn.className = `${CSS_CLASSES.btn} ${CSS_CLASSES.zoomFit}`;
    this.zoomFitBtn.setAttribute('aria-label', 'Fit diagram to screen');
    this.zoomFitBtn.setAttribute('title', 'Fit to screen');
    this.zoomFitBtn.innerHTML = ICON_FIT_SCREEN;

    this.controlsEl.appendChild(this.zoomOutBtn);
    this.controlsEl.appendChild(this.zoomLevelEl);
    this.controlsEl.appendChild(this.zoomInBtn);
    this.controlsEl.appendChild(this.zoomFitBtn);

    bodyEl.appendChild(this.viewportEl);
    bodyEl.appendChild(this.controlsEl);

    this.dialogEl.appendChild(headerEl);
    this.dialogEl.appendChild(bodyEl);

    this.rootEl.appendChild(this.backdropEl);
    this.rootEl.appendChild(this.dialogEl);

    this.panZoom = new PanZoomController({
      viewportEl: this.viewportEl,
      contentEl: this.svgEl,
      zoom: this.zoom,
      fitMode: 'fullscreen',
      onChange: this.handlePanZoomChange,
    });

    this.backdropEl.addEventListener('click', this.handleBackdropClick);
    this.closeBtn.addEventListener('click', this.handleCloseClick);
    this.copyBtn.addEventListener('click', this.handleCopyClick);
    this.zoomOutBtn.addEventListener('click', this.handleZoomOutClick);
    this.zoomInBtn.addEventListener('click', this.handleZoomInClick);
    this.zoomFitBtn.addEventListener('click', this.handleZoomFitClick);
  }

  public isOpen(): boolean {
    return this.openState;
  }

  public getElement(): HTMLDivElement {
    return this.rootEl;
  }

  public getZoomState(): PanZoomState {
    return this.panZoom.getState();
  }

  public open(code: string, triggerEl?: HTMLElement | null): void {
    if (this.destroyed) {
      return;
    }

    this.currentCode = code;
    this.triggerEl =
      triggerEl ?? (document.activeElement as HTMLElement | null) ?? null;

    if (!this.openState) {
      this.openState = true;
      if (document.body) {
        this.previousBodyOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        document.body.appendChild(this.rootEl);
      }
      this.rootEl.classList.add(CSS_CLASSES.modalOpen);
      document.addEventListener('keydown', this.handleDocumentKeyDown, true);
    }

    this.resetCopyFeedback();
    this.panZoom.reset();
    this.closeBtn.focus();

    void this.renderDiagram(code);
  }

  public close(): void {
    if (!this.openState) {
      return;
    }

    this.openState = false;
    this.renderSeq += 1;
    this.resetCopyFeedback();

    this.rootEl.classList.remove(CSS_CLASSES.modalOpen);
    if (this.rootEl.parentElement) {
      this.rootEl.remove();
    }

    document.removeEventListener('keydown', this.handleDocumentKeyDown, true);

    if (document.body && this.previousBodyOverflow !== null) {
      document.body.style.overflow = this.previousBodyOverflow;
      this.previousBodyOverflow = null;
    }

    const restoreTarget = this.triggerEl;
    this.triggerEl = null;
    if (
      restoreTarget &&
      restoreTarget.isConnected &&
      typeof restoreTarget.focus === 'function'
    ) {
      restoreTarget.focus();
    }
  }

  public destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.close();
    this.destroyed = true;
    this.panZoom.destroy();
    this.backdropEl.removeEventListener('click', this.handleBackdropClick);
    this.closeBtn.removeEventListener('click', this.handleCloseClick);
    this.copyBtn.removeEventListener('click', this.handleCopyClick);
    this.zoomOutBtn.removeEventListener('click', this.handleZoomOutClick);
    this.zoomInBtn.removeEventListener('click', this.handleZoomInClick);
    this.zoomFitBtn.removeEventListener('click', this.handleZoomFitClick);
    this.rootEl.remove();
  }

  private async renderDiagram(code: string): Promise<void> {
    const seq = ++this.renderSeq;

    if (code.trim().length === 0) {
      this.svgEl.innerHTML = '';
      this.svgEl.hidden = true;
      this.errorEl.hidden = true;
      this.emptyEl.hidden = false;
      this.controlsEl.hidden = true;
      return;
    }

    this.emptyEl.hidden = true;
    this.errorEl.hidden = true;
    this.controlsEl.hidden = false;

    try {
      const { svg, bindFunctions } = await this.renderer.render(code);
      if (seq !== this.renderSeq || !this.openState || this.destroyed) {
        return;
      }

      this.svgEl.innerHTML = svg;
      this.svgEl.hidden = false;
      this.emptyEl.hidden = true;
      this.errorEl.hidden = true;
      this.controlsEl.hidden = false;
      bindFunctions?.(this.svgEl);
      this.panZoom.fitToScreen();
    } catch (error) {
      if (seq !== this.renderSeq || !this.openState || this.destroyed) {
        return;
      }
      this.svgEl.innerHTML = '';
      this.svgEl.hidden = true;
      this.emptyEl.hidden = true;
      this.controlsEl.hidden = true;
      this.errorMessageEl.textContent =
        error instanceof Error ? error.message : String(error);
      this.errorEl.hidden = false;
    }
  }

  private resetCopyFeedback(): void {
    if (this.copyTimer !== null) {
      clearTimeout(this.copyTimer);
      this.copyTimer = null;
    }
    this.copyBtn.classList.remove(CSS_CLASSES.btnCopied);
    this.copyBtn.removeAttribute('data-copied');
    this.copyBtn.setAttribute('aria-label', 'Copy Mermaid code');
    this.copyBtn.setAttribute('title', 'Copy Mermaid code');
    this.copyBtn.innerHTML = ICON_COPY;
  }

  private handlePanZoomChange = (state: PanZoomState): void => {
    this.zoomLevelEl.textContent = `${Math.round(state.scale * 100)}%`;
    this.zoomInBtn.disabled = !state.canZoomIn;
    this.zoomOutBtn.disabled = !state.canZoomOut;
  };

  private handleBackdropClick = (): void => {
    this.close();
  };

  private handleCloseClick = (event: MouseEvent): void => {
    event.preventDefault();
    this.close();
  };

  private handleCopyClick = async (event: MouseEvent): Promise<void> => {
    event.preventDefault();
    const copied = await copyTextToClipboard(this.currentCode);
    if (!copied || !this.openState || this.destroyed) {
      return;
    }

    if (this.copyTimer !== null) {
      clearTimeout(this.copyTimer);
    }

    this.copyBtn.classList.add(CSS_CLASSES.btnCopied);
    this.copyBtn.setAttribute('data-copied', 'true');
    this.copyBtn.setAttribute('aria-label', 'Copied Mermaid code');
    this.copyBtn.setAttribute('title', 'Copied!');
    this.copyBtn.innerHTML = ICON_CHECK;

    this.copyTimer = setTimeout(() => {
      this.copyTimer = null;
      this.resetCopyFeedback();
    }, COPY_FEEDBACK_DURATION_MS);
  };

  private handleZoomOutClick = (event: MouseEvent): void => {
    event.preventDefault();
    this.panZoom.zoomOut();
  };

  private handleZoomInClick = (event: MouseEvent): void => {
    event.preventDefault();
    this.panZoom.zoomIn();
  };

  private handleZoomFitClick = (event: MouseEvent): void => {
    event.preventDefault();
    this.panZoom.fitToScreen();
  };

  private getFocusableElements(): HTMLElement[] {
    return Array.from(
      this.dialogEl.querySelectorAll<HTMLElement>(
        'button:not([disabled]):not([hidden])',
      ),
    ).filter((el) => !el.closest('[hidden]'));
  }

  private handleDocumentKeyDown = (event: KeyboardEvent): void => {
    if (!this.openState) {
      return;
    }

    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      this.close();
      return;
    }

    if (event.key === 'Tab') {
      const focusable = this.getFocusableElements();
      if (focusable.length === 0) {
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement as HTMLElement | null;

      if (event.shiftKey) {
        if (!active || active === first || !this.dialogEl.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (!active || active === last || !this.dialogEl.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    }
  };
}
