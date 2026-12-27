import { CSS_CLASSES, MERMAID_BLOT_NAME } from '../constants';
import type { MermaidTemplateItem, QuillThemeName } from '../types';

export interface ToolbarPickerOptions {
  button: HTMLElement;
  templates: MermaidTemplateItem[];
  theme: QuillThemeName;
  onOpen?: () => void;
  onSelect: (template: MermaidTemplateItem) => void;
}

const VIEWPORT_MARGIN = 8;
const POPOVER_OFFSET = 6;

export class ToolbarPicker {
  private readonly button: HTMLElement;
  private readonly theme: QuillThemeName;
  private readonly onOpen?: () => void;
  private readonly onSelect: (template: MermaidTemplateItem) => void;

  private templates: MermaidTemplateItem[];
  private menuEl: HTMLDivElement;
  private listEl: HTMLDivElement;
  private openState = false;
  private destroyed = false;

  constructor(options: ToolbarPickerOptions) {
    this.button = options.button;
    this.templates = [...options.templates];
    this.theme = options.theme;
    this.onOpen = options.onOpen;
    this.onSelect = options.onSelect;

    const existingLabel = this.button.getAttribute('aria-label');
    if (!existingLabel || existingLabel === MERMAID_BLOT_NAME) {
      this.button.setAttribute('aria-label', 'Insert Mermaid diagram');
    }
    if (!this.button.getAttribute('title')) {
      this.button.setAttribute('title', 'Insert Mermaid diagram');
    }
    this.button.setAttribute('aria-haspopup', 'menu');
    this.button.setAttribute('aria-expanded', 'false');

    this.menuEl = document.createElement('div');
    this.menuEl.className = [
      CSS_CLASSES.picker,
      this.theme === 'bubble' ? CSS_CLASSES.pickerBubble : CSS_CLASSES.pickerSnow,
    ].join(' ');
    this.menuEl.setAttribute('role', 'menu');
    this.menuEl.setAttribute('aria-label', 'Mermaid diagram templates');

    const headerEl = document.createElement('div');
    headerEl.className = CSS_CLASSES.pickerHeader;
    headerEl.textContent = 'Mermaid templates';
    headerEl.setAttribute('aria-hidden', 'true');

    this.listEl = document.createElement('div');
    this.listEl.className = CSS_CLASSES.pickerList;

    this.menuEl.appendChild(headerEl);
    this.menuEl.appendChild(this.listEl);

    this.menuEl.addEventListener('keydown', this.handleMenuKeyDown);
    this.renderItems();
  }

  public isOpen(): boolean {
    return this.openState;
  }

  public getMenuElement(): HTMLDivElement {
    return this.menuEl;
  }

  public updateTemplates(templates: MermaidTemplateItem[]): void {
    this.templates = [...templates];
    this.renderItems();
  }

  public toggle(): void {
    if (this.openState) {
      this.close(false);
    } else {
      this.open();
    }
  }

  public open(): void {
    if (this.destroyed || this.openState) {
      return;
    }

    this.onOpen?.();
    this.openState = true;

    if (!this.menuEl.parentElement) {
      document.body.appendChild(this.menuEl);
    }

    this.menuEl.classList.add(CSS_CLASSES.pickerOpen);
    this.button.setAttribute('aria-expanded', 'true');
    this.positionMenu();

    document.addEventListener('pointerdown', this.handleOutsidePointerDown, true);
    document.addEventListener('mousedown', this.handleOutsidePointerDown, true);
    document.addEventListener('keydown', this.handleDocumentKeyDown);
    window.addEventListener('resize', this.handleViewportChange);
    window.addEventListener('scroll', this.handleScroll, true);

    const firstItem = this.getMenuItems()[0];
    if (firstItem) {
      firstItem.focus();
    }
  }

  public close(restoreFocus = false): void {
    if (!this.openState) {
      return;
    }

    this.openState = false;
    this.menuEl.classList.remove(CSS_CLASSES.pickerOpen);
    this.button.setAttribute('aria-expanded', 'false');

    if (this.menuEl.parentElement) {
      this.menuEl.remove();
    }

    document.removeEventListener('pointerdown', this.handleOutsidePointerDown, true);
    document.removeEventListener('mousedown', this.handleOutsidePointerDown, true);
    document.removeEventListener('keydown', this.handleDocumentKeyDown);
    window.removeEventListener('resize', this.handleViewportChange);
    window.removeEventListener('scroll', this.handleScroll, true);

    if (restoreFocus && typeof this.button.focus === 'function') {
      this.button.focus();
    }
  }

  public destroy(): void {
    if (this.destroyed) {
      return;
    }
    this.close(false);
    this.destroyed = true;
    this.menuEl.removeEventListener('keydown', this.handleMenuKeyDown);
    this.menuEl.remove();
  }

  private renderItems(): void {
    this.listEl.innerHTML = '';

    for (const template of this.templates) {
      const itemBtn = document.createElement('button');
      itemBtn.type = 'button';
      itemBtn.className = CSS_CLASSES.pickerItem;
      itemBtn.setAttribute('role', 'menuitem');
      itemBtn.setAttribute('data-template-key', template.key);
      itemBtn.textContent = template.label;

      // Prevent stealing editor focus before click completes (critical for Bubble theme).
      itemBtn.addEventListener('mousedown', (event) => {
        event.preventDefault();
      });

      itemBtn.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        this.close(false);
        this.onSelect(template);
      });

      this.listEl.appendChild(itemBtn);
    }
  }

  private getMenuItems(): HTMLButtonElement[] {
    return Array.from(
      this.listEl.querySelectorAll<HTMLButtonElement>(`.${CSS_CLASSES.pickerItem}`),
    );
  }

  private positionMenu(): void {
    const buttonRect = this.button.getBoundingClientRect();
    const menuRect = this.menuEl.getBoundingClientRect();
    const menuWidth = menuRect.width || 220;
    const menuHeight = menuRect.height || 260;

    const viewportWidth = window.innerWidth || document.documentElement.clientWidth || 1024;
    const viewportHeight = window.innerHeight || document.documentElement.clientHeight || 768;

    let top = buttonRect.bottom + POPOVER_OFFSET;
    const fitsBelow = top + menuHeight + VIEWPORT_MARGIN <= viewportHeight;
    const fitsAbove = buttonRect.top - POPOVER_OFFSET - menuHeight >= VIEWPORT_MARGIN;

    if (!fitsBelow && fitsAbove) {
      top = buttonRect.top - POPOVER_OFFSET - menuHeight;
    } else if (!fitsBelow) {
      top = Math.max(VIEWPORT_MARGIN, viewportHeight - menuHeight - VIEWPORT_MARGIN);
    }

    let left = buttonRect.left;
    if (left + menuWidth + VIEWPORT_MARGIN > viewportWidth) {
      left = Math.max(VIEWPORT_MARGIN, viewportWidth - menuWidth - VIEWPORT_MARGIN);
    }
    if (left < VIEWPORT_MARGIN) {
      left = VIEWPORT_MARGIN;
    }

    this.menuEl.style.top = `${Math.round(top)}px`;
    this.menuEl.style.left = `${Math.round(left)}px`;
  }

  private handleOutsidePointerDown = (event: Event): void => {
    const target = event.target as Node | null;
    if (!target) {
      return;
    }
    if (this.menuEl.contains(target) || this.button.contains(target)) {
      return;
    }
    this.close(false);
  };

  private handleDocumentKeyDown = (event: KeyboardEvent): void => {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.close(true);
    }
  };

  private handleMenuKeyDown = (event: KeyboardEvent): void => {
    const items = this.getMenuItems();
    if (items.length === 0) {
      return;
    }

    const activeIndex = items.indexOf(document.activeElement as HTMLButtonElement);

    switch (event.key) {
      case 'ArrowDown': {
        event.preventDefault();
        const nextIndex = activeIndex < 0 ? 0 : (activeIndex + 1) % items.length;
        items[nextIndex].focus();
        break;
      }
      case 'ArrowUp': {
        event.preventDefault();
        const prevIndex =
          activeIndex <= 0 ? items.length - 1 : activeIndex - 1;
        items[prevIndex].focus();
        break;
      }
      case 'Home': {
        event.preventDefault();
        items[0].focus();
        break;
      }
      case 'End': {
        event.preventDefault();
        items[items.length - 1].focus();
        break;
      }
      case 'Tab': {
        this.close(false);
        break;
      }
      default:
        break;
    }
  };

  private handleViewportChange = (): void => {
    this.close(false);
  };

  private handleScroll = (event: Event): void => {
    const target = event.target as Node | null;
    if (target && this.menuEl.contains(target)) {
      return;
    }
    this.close(false);
  };
}
