import type { MermaidRenderer } from '../renderer/mermaidRenderer';
import type {
  CommitCodeOptions,
  MermaidFocusTarget,
  MermaidMode,
  QuillThemeName,
  ResolvedMermaidZoomOptions,
} from '../types';

export interface PendingBlotInit {
  mode: MermaidMode;
  focusTarget: MermaidFocusTarget;
}

export interface MermaidBlotLike {
  domNode: Node;
  getCode(): string;
  setMode(mode: MermaidMode, options?: { focus?: boolean }): void;
  focusTarget(target: MermaidFocusTarget): void;
}

export interface MermaidEditorContext {
  renderer: MermaidRenderer;
  defaultMode: MermaidMode;
  zoom: ResolvedMermaidZoomOptions;
  theme: QuillThemeName;
  isReadOnly: () => boolean;
  commitCode: (
    blot: MermaidBlotLike,
    nextCode: string,
    options: CommitCodeOptions,
  ) => void;
  openFullscreen: (code: string, triggerEl?: HTMLElement | null) => void;
  consumePendingInit: () => PendingBlotInit | null;
}

const editorContexts = new WeakMap<HTMLElement, MermaidEditorContext>();

export function registerEditorContext(
  editorRoot: HTMLElement,
  context: MermaidEditorContext,
): void {
  editorContexts.set(editorRoot, context);
}

export function unregisterEditorContext(editorRoot: HTMLElement): void {
  editorContexts.delete(editorRoot);
}

export function getEditorContext(
  editorRoot?: HTMLElement | null,
): MermaidEditorContext | null {
  if (!editorRoot) {
    return null;
  }
  return editorContexts.get(editorRoot) ?? null;
}
