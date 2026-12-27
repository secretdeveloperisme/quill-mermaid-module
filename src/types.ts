export type MermaidMode = 'preview' | 'code';

export type QuillThemeName = 'snow' | 'bubble';

export type MermaidFocusTarget = 'none' | 'mode-button' | 'textarea';

export interface CommitCodeOptions {
  targetMode: MermaidMode;
  restoreFocus?: MermaidFocusTarget;
}

export interface PanZoomState {
  scale: number;
  x: number;
  y: number;
  canZoomIn: boolean;
  canZoomOut: boolean;
  pannable: boolean;
}

export interface MermaidZoomOptions {
  min?: number;
  max?: number;
  step?: number;
}

export interface MermaidModuleOptions {
  mermaidConfig?: Record<string, unknown>;
  defaultMode?: MermaidMode;
  zoom?: MermaidZoomOptions;
  templates?: Record<string, string>;
}

export interface ResolvedMermaidZoomOptions {
  min: number;
  max: number;
  step: number;
}

export interface MermaidTemplateItem {
  key: string;
  label: string;
  code: string;
}

export interface RenderResult {
  svg: string;
  bindFunctions?: (element: Element) => void;
}
