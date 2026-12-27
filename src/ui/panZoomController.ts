import { CSS_CLASSES } from '../constants';
import type { PanZoomState, ResolvedMermaidZoomOptions } from '../types';

export interface PanZoomControllerOptions {
  viewportEl: HTMLElement;
  contentEl: HTMLElement;
  zoom: ResolvedMermaidZoomOptions;
  fitMode: 'inline' | 'fullscreen';
  onChange?: (state: PanZoomState) => void;
}

const EPSILON = 0.0001;
const FULLSCREEN_FIT_PADDING = 0.92;
const INLINE_FIT_PADDING = 0.96;

function roundScale(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function parseNumericAttr(el: Element, name: string): number {
  const raw = el.getAttribute(name);
  if (!raw || raw.includes('%')) {
    return 0;
  }
  const parsed = parseFloat(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function getSvgNaturalSize(
  contentEl: HTMLElement,
  currentScale: number,
): { width: number; height: number } {
  const svg = contentEl.querySelector('svg');
  if (!svg) {
    return { width: 0, height: 0 };
  }

  const viewBox = (svg as SVGSVGElement).viewBox?.baseVal;
  if (viewBox && viewBox.width > 0 && viewBox.height > 0) {
    return { width: viewBox.width, height: viewBox.height };
  }

  const attrWidth = parseNumericAttr(svg, 'width');
  const attrHeight = parseNumericAttr(svg, 'height');
  if (attrWidth > 0 && attrHeight > 0) {
    return { width: attrWidth, height: attrHeight };
  }

  const rect = svg.getBoundingClientRect();
  const safeScale = currentScale > EPSILON ? currentScale : 1;
  if (rect.width > 0 && rect.height > 0) {
    return {
      width: rect.width / safeScale,
      height: rect.height / safeScale,
    };
  }

  return { width: 0, height: 0 };
}

export class PanZoomController {
  private readonly viewportEl: HTMLElement;
  private readonly contentEl: HTMLElement;
  private readonly fitMode: 'inline' | 'fullscreen';
  private readonly onChange?: (state: PanZoomState) => void;

  private zoom: ResolvedMermaidZoomOptions;
  private scale = 1;
  private x = 0;
  private y = 0;

  private isDragging = false;
  private activePointerId: number | null = null;
  private dragStartClientX = 0;
  private dragStartClientY = 0;
  private dragStartX = 0;
  private dragStartY = 0;
  private destroyed = false;

  constructor(options: PanZoomControllerOptions) {
    this.viewportEl = options.viewportEl;
    this.contentEl = options.contentEl;
    this.zoom = { ...options.zoom };
    this.fitMode = options.fitMode;
    this.onChange = options.onChange;

    this.viewportEl.addEventListener('pointerdown', this.handlePointerDown);
    this.applyTransform();
  }

  public updateZoomOptions(zoom: ResolvedMermaidZoomOptions): void {
    this.zoom = { ...zoom };
    this.scale = this.clampScale(this.scale);
    this.applyTransform();
  }

  public getState(): PanZoomState {
    return {
      scale: this.scale,
      x: this.x,
      y: this.y,
      canZoomIn: this.scale < this.zoom.max - EPSILON,
      canZoomOut: this.scale > this.zoom.min + EPSILON,
      pannable: this.isPannable(),
    };
  }

  public setScale(nextScale: number): void {
    if (this.destroyed) {
      return;
    }
    const clamped = this.clampScale(nextScale);
    this.scale = clamped;

    if (this.scale <= 1 + EPSILON && !this.doesContentOverflowViewport()) {
      this.x = 0;
      this.y = 0;
    }

    this.applyTransform();
  }

  public zoomIn(): void {
    this.setScale(this.scale + this.zoom.step);
  }

  public zoomOut(): void {
    this.setScale(this.scale - this.zoom.step);
  }

  public fitToScreen(): void {
    if (this.destroyed) {
      return;
    }

    this.x = 0;
    this.y = 0;

    const viewportWidth = this.viewportEl.clientWidth;
    const viewportHeight = this.viewportEl.clientHeight;
    const natural = getSvgNaturalSize(this.contentEl, this.scale);

    if (
      viewportWidth > 0 &&
      viewportHeight > 0 &&
      natural.width > 0 &&
      natural.height > 0
    ) {
      const padding =
        this.fitMode === 'fullscreen' ? FULLSCREEN_FIT_PADDING : INLINE_FIT_PADDING;
      const ratioX = (viewportWidth * padding) / natural.width;
      const ratioY = (viewportHeight * padding) / natural.height;
      const fitScale = Math.min(ratioX, ratioY);
      const targetScale =
        this.fitMode === 'inline' ? Math.min(1, fitScale) : fitScale;
      this.scale = this.clampScale(targetScale);
    } else {
      this.scale = this.clampScale(1);
    }

    this.applyTransform();
  }

  public reset(): void {
    if (this.destroyed) {
      return;
    }
    this.scale = this.clampScale(1);
    this.x = 0;
    this.y = 0;
    this.applyTransform();
  }

  public refresh(): void {
    if (this.destroyed) {
      return;
    }
    this.applyTransform();
  }

  public destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.destroyed = true;
    this.endDrag();
    this.viewportEl.removeEventListener('pointerdown', this.handlePointerDown);
    this.viewportEl.classList.remove(
      CSS_CLASSES.viewportPannable,
      CSS_CLASSES.viewportPanning,
    );
  }

  private clampScale(value: number): number {
    const clamped = Math.max(this.zoom.min, Math.min(this.zoom.max, value));
    return roundScale(clamped);
  }

  private doesContentOverflowViewport(): boolean {
    const viewportWidth = this.viewportEl.clientWidth;
    const viewportHeight = this.viewportEl.clientHeight;
    if (viewportWidth <= 0 || viewportHeight <= 0) {
      return false;
    }

    const natural = getSvgNaturalSize(this.contentEl, this.scale);
    if (natural.width <= 0 || natural.height <= 0) {
      return false;
    }

    return (
      natural.width * this.scale > viewportWidth + 1 ||
      natural.height * this.scale > viewportHeight + 1
    );
  }

  private isPannable(): boolean {
    return (
      this.scale > 1 + EPSILON ||
      Math.abs(this.x) > EPSILON ||
      Math.abs(this.y) > EPSILON ||
      this.doesContentOverflowViewport()
    );
  }

  private applyTransform(): void {
    const isIdentity =
      Math.abs(this.scale - 1) <= EPSILON &&
      Math.abs(this.x) <= EPSILON &&
      Math.abs(this.y) <= EPSILON;

    this.contentEl.style.transform = isIdentity
      ? ''
      : `translate3d(${Math.round(this.x)}px, ${Math.round(this.y)}px, 0) scale(${this.scale})`;

    const state = this.getState();
    this.viewportEl.classList.toggle(CSS_CLASSES.viewportPannable, state.pannable);
    this.onChange?.(state);
  }

  private handlePointerDown = (event: PointerEvent): void => {
    if (this.destroyed || this.isDragging) {
      return;
    }

    if (event.pointerType === 'mouse' && event.button !== 0) {
      return;
    }

    const target = event.target as HTMLElement | null;
    if (
      target?.closest(
        `button, .${CSS_CLASSES.controls}, .${CSS_CLASSES.toolbar}`,
      )
    ) {
      return;
    }

    if (!this.isPannable()) {
      return;
    }

    event.preventDefault();

    this.isDragging = true;
    this.activePointerId = event.pointerId;
    this.dragStartClientX = event.clientX;
    this.dragStartClientY = event.clientY;
    this.dragStartX = this.x;
    this.dragStartY = this.y;

    this.viewportEl.classList.add(CSS_CLASSES.viewportPanning);

    if (typeof this.viewportEl.setPointerCapture === 'function') {
      try {
        this.viewportEl.setPointerCapture(event.pointerId);
      } catch {
        // Ignore synthetic events without an active pointer ID
      }
    }

    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
  };

  private handlePointerMove = (event: PointerEvent): void => {
    if (!this.isDragging) {
      return;
    }
    if (
      this.activePointerId !== null &&
      event.pointerId !== this.activePointerId
    ) {
      return;
    }

    const deltaX = event.clientX - this.dragStartClientX;
    const deltaY = event.clientY - this.dragStartClientY;

    this.x = this.dragStartX + deltaX;
    this.y = this.dragStartY + deltaY;
    this.applyTransform();
  };

  private handlePointerUp = (event: PointerEvent): void => {
    if (!this.isDragging) {
      return;
    }
    if (
      this.activePointerId !== null &&
      event.pointerId !== this.activePointerId
    ) {
      return;
    }
    this.endDrag();
  };

  private endDrag(): void {
    if (!this.isDragging) {
      return;
    }

    const pointerId = this.activePointerId;
    this.isDragging = false;
    this.activePointerId = null;

    this.viewportEl.classList.remove(CSS_CLASSES.viewportPanning);

    if (
      pointerId !== null &&
      typeof this.viewportEl.releasePointerCapture === 'function'
    ) {
      try {
        this.viewportEl.releasePointerCapture(pointerId);
      } catch {
        // Ignore if pointer capture was not active
      }
    }

    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
  }
}
