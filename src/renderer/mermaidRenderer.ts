import mermaid from 'mermaid';
import { DEFAULT_MERMAID_CONFIG } from '../constants';
import type { RenderResult } from '../types';

let rendererInstanceCounter = 0;
let renderQueue: Promise<void> = Promise.resolve();

function cleanupOrphanMermaidNodes(renderId: string): void {
  if (typeof document === 'undefined' || !document.body) {
    return;
  }

  const candidateIds = [renderId, `d${renderId}`];
  for (const id of candidateIds) {
    const el = document.getElementById(id);
    if (el && el.parentElement === document.body) {
      el.remove();
    }
  }
}

export class MermaidRenderer {
  private readonly instanceId: number;
  private readonly mermaidConfig: Record<string, unknown>;
  private renderCounter = 0;

  constructor(mermaidConfig?: Record<string, unknown>) {
    this.instanceId = ++rendererInstanceCounter;
    this.mermaidConfig = {
      ...DEFAULT_MERMAID_CONFIG,
      ...(mermaidConfig ?? {}),
    };
  }

  public getConfig(): Record<string, unknown> {
    return { ...this.mermaidConfig };
  }

  public generateRenderId(): string {
    this.renderCounter += 1;
    return `quill-mermaid-${this.instanceId}-${this.renderCounter}`;
  }

  public render(code: string): Promise<RenderResult> {
    const renderId = this.generateRenderId();

    const task = renderQueue.then(async (): Promise<RenderResult> => {
      try {
        // Re-apply this editor's isolated Mermaid configuration right before rendering.
        mermaid.initialize(this.mermaidConfig as Parameters<typeof mermaid.initialize>[0]);
        const result = await mermaid.render(renderId, code);
        return {
          svg: result.svg,
          bindFunctions: result.bindFunctions,
        };
      } finally {
        cleanupOrphanMermaidNodes(renderId);
      }
    });

    // Keep the shared queue alive even if an individual diagram fails to parse.
    renderQueue = task.then(
      () => undefined,
      () => undefined,
    );

    return task;
  }
}

const editorRenderers = new WeakMap<HTMLElement, MermaidRenderer>();
let fallbackRenderer: MermaidRenderer | null = null;

export function registerEditorRenderer(
  editorRoot: HTMLElement,
  renderer: MermaidRenderer,
): void {
  editorRenderers.set(editorRoot, renderer);
}

export function unregisterEditorRenderer(editorRoot: HTMLElement): void {
  editorRenderers.delete(editorRoot);
}

export function getEditorRenderer(editorRoot?: HTMLElement | null): MermaidRenderer {
  if (editorRoot) {
    const registered = editorRenderers.get(editorRoot);
    if (registered) {
      return registered;
    }
  }
  if (!fallbackRenderer) {
    fallbackRenderer = new MermaidRenderer();
  }
  return fallbackRenderer;
}
