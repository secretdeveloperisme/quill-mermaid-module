import Quill, { type Range } from 'quill';
import type Module from 'quill/core/module';
import {
  DEFAULT_ZOOM_OPTIONS,
  MERMAID_BLOT_NAME,
  MERMAID_ICON_SVG,
  resolveTemplates,
} from '../constants';
import { MermaidBlot } from '../formats/mermaidBlot';
import {
  MermaidRenderer,
  registerEditorRenderer,
  unregisterEditorRenderer,
} from '../renderer/mermaidRenderer';
import type {
  MermaidMode,
  MermaidModuleOptions,
  MermaidTemplateItem,
  QuillThemeName,
  ResolvedMermaidZoomOptions,
} from '../types';
import { ToolbarPicker } from '../ui/toolbarPicker';

const QuillModule = Quill.import('core/module') as typeof Module;

interface ToolbarModuleLike {
  container?: HTMLElement | null;
  addHandler?: (format: string, handler: (value: unknown) => void) => void;
}

export class MermaidModule extends QuillModule<MermaidModuleOptions> {
  public readonly renderer: MermaidRenderer;
  public readonly templates: MermaidTemplateItem[];
  public readonly defaultMode: MermaidMode;
  public readonly zoom: ResolvedMermaidZoomOptions;

  private toolbarPicker: ToolbarPicker | null = null;
  private lastSelection: Range | null = null;

  static register(): void {
    Quill.register(`formats/${MERMAID_BLOT_NAME}`, MermaidBlot, true);

    const icons = Quill.import('ui/icons') as Record<string, unknown> | undefined;
    if (icons && !icons[MERMAID_BLOT_NAME]) {
      icons[MERMAID_BLOT_NAME] = MERMAID_ICON_SVG;
    }
  }

  constructor(quill: Quill, options: MermaidModuleOptions = {}) {
    super(quill, options);

    this.defaultMode = options.defaultMode ?? 'preview';
    this.zoom = {
      min: options.zoom?.min ?? DEFAULT_ZOOM_OPTIONS.min,
      max: options.zoom?.max ?? DEFAULT_ZOOM_OPTIONS.max,
      step: options.zoom?.step ?? DEFAULT_ZOOM_OPTIONS.step,
    };
    this.templates = resolveTemplates(options.templates);
    this.renderer = new MermaidRenderer(options.mermaidConfig);

    registerEditorRenderer(this.quill.root, this.renderer);

    this.quill.on('selection-change', this.handleSelectionChange);
    this.rerenderExistingBlots();
    this.setupToolbar();
  }

  public getToolbarPicker(): ToolbarPicker | null {
    return this.toolbarPicker;
  }

  public insertMermaid(code: string, range?: Range | null): void {
    if (!this.quill.isEnabled()) {
      return;
    }

    const docMaxIndex = Math.max(0, this.quill.getLength() - 1);
    const activeRange =
      range ?? this.quill.getSelection() ?? this.lastSelection;

    const index = activeRange
      ? Math.max(0, Math.min(activeRange.index, docMaxIndex))
      : docMaxIndex;
    const length = activeRange ? Math.max(0, activeRange.length) : 0;

    if (length > 0) {
      this.quill.deleteText(index, length, Quill.sources.USER);
    }

    this.quill.insertEmbed(index, MERMAID_BLOT_NAME, code, Quill.sources.USER);

    const afterIndex = Math.min(index + 1, Math.max(0, this.quill.getLength() - 1));
    this.quill.setSelection(afterIndex, 0, Quill.sources.SILENT);
    this.lastSelection = { index: afterIndex, length: 0 };
  }

  public destroy(): void {
    this.quill.off('selection-change', this.handleSelectionChange);
    this.toolbarPicker?.destroy();
    this.toolbarPicker = null;
    unregisterEditorRenderer(this.quill.root);
  }

  private detectTheme(toolbarContainer?: HTMLElement | null): QuillThemeName {
    const themeOption = (this.quill.options as { theme?: unknown } | undefined)?.theme;
    if (themeOption === 'bubble') {
      return 'bubble';
    }
    if (
      this.quill.container.classList.contains('ql-bubble') ||
      toolbarContainer?.classList.contains('ql-bubble')
    ) {
      return 'bubble';
    }
    return 'snow';
  }

  private setupToolbar(): void {
    const toolbar = this.quill.getModule('toolbar') as ToolbarModuleLike | undefined;
    if (!toolbar) {
      return;
    }

    if (typeof toolbar.addHandler === 'function') {
      toolbar.addHandler(MERMAID_BLOT_NAME, this.handleToolbarAction);
    }

    const button = toolbar.container?.querySelector<HTMLElement>(
      `button.ql-${MERMAID_BLOT_NAME}`,
    );
    if (!button) {
      return;
    }

    const theme = this.detectTheme(toolbar.container);
    this.toolbarPicker = new ToolbarPicker({
      button,
      templates: this.templates,
      theme,
      onOpen: () => {
        const current = this.quill.getSelection();
        if (current) {
          this.lastSelection = current;
        }
      },
      onSelect: (template) => {
        this.insertMermaid(template.code);
      },
    });
  }

  private rerenderExistingBlots(): void {
    const existingNodes = this.quill.root.querySelectorAll<HTMLElement>(
      `.${MERMAID_BLOT_NAME}`,
    );
    existingNodes.forEach((node) => {
      const blot = Quill.find(node);
      if (blot instanceof MermaidBlot) {
        void blot.renderDiagram(this.renderer);
      }
    });
  }

  private handleSelectionChange = (range: Range | null): void => {
    if (range) {
      this.lastSelection = range;
    }
  };

  private handleToolbarAction = (value: unknown): void => {
    if (!this.quill.isEnabled()) {
      return;
    }

    // Support programmatic or native <select> invocation with a template key or raw source.
    if (typeof value === 'string' && value.trim().length > 0) {
      const matched = this.templates.find((item) => item.key === value);
      this.insertMermaid(matched ? matched.code : value);
      return;
    }

    if (this.toolbarPicker) {
      this.toolbarPicker.toggle();
      return;
    }

    // Fallback if button is triggered without a picker UI: insert first template.
    if (this.templates.length > 0) {
      this.insertMermaid(this.templates[0].code);
    }
  };
}
