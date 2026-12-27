import { MermaidModule } from './module/mermaidModule';

export { MermaidModule };
export { MermaidBlot } from './formats/mermaidBlot';
export {
  MermaidRenderer,
  getEditorRenderer,
  registerEditorRenderer,
  unregisterEditorRenderer,
} from './renderer/mermaidRenderer';
export { ToolbarPicker, type ToolbarPickerOptions } from './ui/toolbarPicker';
export {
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
  MermaidMode,
  MermaidModuleOptions,
  MermaidTemplateItem,
  MermaidZoomOptions,
  QuillThemeName,
  RenderResult,
  ResolvedMermaidZoomOptions,
} from './types';

export default MermaidModule;
