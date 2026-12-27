import Quill, { type Range } from 'quill';
import type Module from 'quill/core/module';
import {
  DEFAULT_ZOOM_OPTIONS,
  MERMAID_BLOT_NAME,
  MERMAID_ICON_SVG,
  resolveTemplates,
} from '../constants';
import { MermaidClipboard } from '../clipboard/mermaidClipboard';
import {
  registerEditorContext,
  unregisterEditorContext,
  type MermaidBlotLike,
  type PendingBlotInit,
} from '../context/editorContext';
import { MermaidBlot } from '../formats/mermaidBlot';
import {
  MermaidRenderer,
  registerEditorRenderer,
  unregisterEditorRenderer,
} from '../renderer/mermaidRenderer';
import type {
  CommitCodeOptions,
  MermaidMode,
  MermaidModuleOptions,
  MermaidTemplateItem,
  QuillThemeName,
  ResolvedMermaidZoomOptions,
} from '../types';
import { FullscreenModal } from '../ui/fullscreenModal';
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
  public readonly theme: QuillThemeName;

  private toolbarPicker: ToolbarPicker | null = null;
  private fullscreenModal: FullscreenModal | null = null;
  private mermaidClipboard: MermaidClipboard | null = null;
  private readOnlyObserver: MutationObserver | null = null;
  private pendingBlotInit: PendingBlotInit | null = null;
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

    const toolbar = this.quill.getModule('toolbar') as ToolbarModuleLike | undefined;
    this.theme = this.detectTheme(toolbar?.container);

    this.fullscreenModal = new FullscreenModal({
      renderer: this.renderer,
      zoom: this.zoom,
      theme: this.theme,
    });

    registerEditorRenderer(this.quill.root, this.renderer);
    registerEditorContext(this.quill.root, {
      renderer: this.renderer,
      defaultMode: this.defaultMode,
      zoom: this.zoom,
      theme: this.theme,
      isReadOnly: () => !this.quill.isEnabled(),
      commitCode: (blot, nextCode, commitOptions) => {
        this.commitBlotCode(blot, nextCode, commitOptions);
      },
      openFullscreen: (code, triggerEl) => {
        this.fullscreenModal?.open(code, triggerEl);
      },
      consumePendingInit: () => {
        const pending = this.pendingBlotInit;
        this.pendingBlotInit = null;
        return pending;
      },
    });

    this.quill.on('selection-change', this.handleSelectionChange);
    this.mermaidClipboard = new MermaidClipboard(this.quill);
    this.setupReadOnlyObserver();
    this.syncExistingBlots();
    this.setupToolbar(toolbar);
  }

  public getToolbarPicker(): ToolbarPicker | null {
    return this.toolbarPicker;
  }

  public getFullscreenModal(): FullscreenModal | null {
    return this.fullscreenModal;
  }

  public getClipboard(): MermaidClipboard | null {
    return this.mermaidClipboard;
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

  public commitBlotCode(
    blot: MermaidBlotLike,
    nextCode: string,
    options: CommitCodeOptions,
  ): void {
    if (!this.quill.isEnabled()) {
      return;
    }

    const restoreFocus = options.restoreFocus ?? 'none';

    // Avoid mutating Quill Delta or creating an undo entry when code is unchanged.
    if (nextCode === blot.getCode()) {
      blot.setMode(options.targetMode, { focus: false });
      blot.focusTarget(restoreFocus);
      return;
    }

    const found = Quill.find(blot.domNode);
    if (!(found instanceof MermaidBlot)) {
      return;
    }

    const index = this.quill.getIndex(found);
    if (index < 0) {
      return;
    }

    const ops: Array<Record<string, unknown>> = [];
    if (index > 0) {
      ops.push({ retain: index });
    }
    ops.push({ delete: 1 });
    ops.push({ insert: { [MERMAID_BLOT_NAME]: nextCode } });

    this.pendingBlotInit = {
      mode: options.targetMode,
      focusTarget: restoreFocus,
    };

    try {
      this.quill.updateContents(
        { ops } as unknown as Parameters<Quill['updateContents']>[0],
        Quill.sources.USER,
      );
    } finally {
      this.pendingBlotInit = null;
    }

    if (restoreFocus !== 'none') {
      const [replacement] = this.quill.getLeaf(index);
      if (replacement instanceof MermaidBlot) {
        replacement.focusTarget(restoreFocus);
      }
    }
  }

  public syncReadOnlyState(): void {
    const readOnly = !this.quill.isEnabled();
    if (readOnly) {
      this.toolbarPicker?.close(false);
    }

    for (const blot of this.getExistingBlots()) {
      blot.setReadOnly(readOnly);
    }
  }

  public destroy(): void {
    this.quill.off('selection-change', this.handleSelectionChange);
    this.mermaidClipboard?.destroy();
    this.mermaidClipboard = null;
    this.readOnlyObserver?.disconnect();
    this.readOnlyObserver = null;
    this.toolbarPicker?.destroy();
    this.toolbarPicker = null;
    this.fullscreenModal?.destroy();
    this.fullscreenModal = null;
    unregisterEditorContext(this.quill.root);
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

  private setupReadOnlyObserver(): void {
    if (typeof MutationObserver === 'undefined') {
      return;
    }

    this.readOnlyObserver = new MutationObserver(() => {
      this.syncReadOnlyState();
    });

    this.readOnlyObserver.observe(this.quill.root, {
      attributes: true,
      attributeFilter: ['contenteditable'],
    });
  }

  private setupToolbar(toolbar?: ToolbarModuleLike): void {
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

    this.toolbarPicker = new ToolbarPicker({
      button,
      templates: this.templates,
      theme: this.theme,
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

  private getExistingBlots(): MermaidBlot[] {
    const existingNodes = this.quill.root.querySelectorAll<HTMLElement>(
      `.${MERMAID_BLOT_NAME}`,
    );
    const blots: MermaidBlot[] = [];
    existingNodes.forEach((node) => {
      const blot = Quill.find(node);
      if (blot instanceof MermaidBlot) {
        blots.push(blot);
      }
    });
    return blots;
  }

  private syncExistingBlots(): void {
    for (const blot of this.getExistingBlots()) {
      blot.syncWithContext();
    }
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
