import { MermaidModule } from './module/mermaidModule';

export { MermaidModule };
export { MermaidBlot } from './formats/mermaidBlot';
export {
  MermaidRenderer,
  getEditorRenderer,
  registerEditorRenderer,
  unregisterEditorRenderer,
} from './renderer/mermaidRenderer';
export {
  getEditorContext,
  registerEditorContext,
  unregisterEditorContext,
  type MermaidBlotLike,
  type MermaidEditorContext,
  type PendingBlotInit,
} from './context/editorContext';
export { ToolbarPicker, type ToolbarPickerOptions } from './ui/toolbarPicker';
export {
  FullscreenModal,
  type FullscreenModalOptions,
} from './ui/fullscreenModal';
export {
  PanZoomController,
  type PanZoomControllerOptions,
} from './ui/panZoomController';
export { copyTextToClipboard } from './ui/clipboard';
export {
  MermaidClipboard,
  extractCodeFromElement,
  extractMermaidFromCodeBlockContainer,
  extractMermaidFromDiv,
  extractMermaidFromPre,
  formatMermaidAsMarkdown,
  isMermaidLanguageToken,
  isMermaidPreElement,
  parseMarkdownMermaidSegments,
  serializeSelectionPlainText,
  transformDeltaWithMarkdownMermaid,
  type MarkdownSegment,
} from './clipboard/mermaidClipboard';
export {
  COPY_FEEDBACK_DURATION_MS,
  CSS_CLASSES,
  DATA_MERMAID_ATTR,
  DEFAULT_MERMAID_CONFIG,
  DEFAULT_TEMPLATES,
  DEFAULT_TEMPLATE_LABELS,
  DEFAULT_ZOOM_OPTIONS,
  MERMAID_BLOT_NAME,
  MERMAID_CLASS_NAME,
  MERMAID_ICON_SVG,
  formatTemplateLabel,
  resolveTemplates,
} from './constants';
export type {
  CommitCodeOptions,
  MermaidFocusTarget,
  MermaidMode,
  MermaidModuleOptions,
  MermaidTemplateItem,
  MermaidZoomOptions,
  PanZoomState,
  QuillThemeName,
  RenderResult,
  ResolvedMermaidZoomOptions,
} from './types';

export default MermaidModule;
