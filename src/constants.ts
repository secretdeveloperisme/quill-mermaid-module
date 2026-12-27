import type { MermaidTemplateItem, ResolvedMermaidZoomOptions } from './types';

export const MERMAID_BLOT_NAME = 'mermaid';
export const MERMAID_CLASS_NAME = 'mermaid';
export const DATA_MERMAID_ATTR = 'data-mermaid';

export const DEFAULT_MERMAID_CONFIG: Readonly<Record<string, unknown>> = {
  startOnLoad: false,
  securityLevel: 'strict',
};

export const DEFAULT_ZOOM_OPTIONS: Readonly<ResolvedMermaidZoomOptions> = {
  min: 0.25,
  max: 4,
  step: 0.25,
};

export const COPY_FEEDBACK_DURATION_MS = 1800;

export const CSS_CLASSES = {
  block: 'ql-mermaid-block',
  blockPreview: 'ql-mermaid-block--preview',
  blockCode: 'ql-mermaid-block--code',
  blockReadOnly: 'ql-mermaid-block--readonly',
  toolbar: 'ql-mermaid-toolbar',
  btn: 'ql-mermaid-btn',
  btnMode: 'ql-mermaid-btn--mode',
  btnExpand: 'ql-mermaid-btn--expand',
  btnCopy: 'ql-mermaid-btn--copy',
  btnCopied: 'ql-mermaid-btn--copied',
  preview: 'ql-mermaid-preview',
  viewport: 'ql-mermaid-viewport',
  viewportPannable: 'ql-mermaid-viewport--pannable',
  viewportPanning: 'ql-mermaid-viewport--panning',
  svg: 'ql-mermaid-svg',
  empty: 'ql-mermaid-empty',
  controls: 'ql-mermaid-controls',
  zoomOut: 'ql-mermaid-zoom-out',
  zoomIn: 'ql-mermaid-zoom-in',
  zoomFit: 'ql-mermaid-zoom-fit',
  zoomLevel: 'ql-mermaid-zoom-level',
  code: 'ql-mermaid-code',
  textarea: 'ql-mermaid-textarea',
  error: 'ql-mermaid-error',
  errorTitle: 'ql-mermaid-error-title',
  errorMessage: 'ql-mermaid-error-message',
  modal: 'ql-mermaid-modal',
  modalOpen: 'ql-mermaid-modal--open',
  modalSnow: 'ql-mermaid-modal--snow',
  modalBubble: 'ql-mermaid-modal--bubble',
  modalBackdrop: 'ql-mermaid-modal-backdrop',
  modalDialog: 'ql-mermaid-modal-dialog',
  modalHeader: 'ql-mermaid-modal-header',
  modalTitle: 'ql-mermaid-modal-title',
  modalActions: 'ql-mermaid-modal-actions',
  modalBody: 'ql-mermaid-modal-body',
  modalViewport: 'ql-mermaid-modal-viewport',
  modalSvg: 'ql-mermaid-modal-svg',
  modalClose: 'ql-mermaid-modal-close',
  picker: 'ql-mermaid-picker',
  pickerSnow: 'ql-mermaid-picker--snow',
  pickerBubble: 'ql-mermaid-picker--bubble',
  pickerOpen: 'ql-mermaid-picker--open',
  pickerHeader: 'ql-mermaid-picker-header',
  pickerList: 'ql-mermaid-picker-list',
  pickerItem: 'ql-mermaid-picker-item',
} as const;

/**
 * Quill-compatible 18x18 diagram icon using ql-stroke / ql-fill classes so
 * it inherits Snow and Bubble toolbar colors and hover/active states.
 */
export const MERMAID_ICON_SVG = [
  '<svg viewBox="0 0 18 18" aria-hidden="true" focusable="false">',
  '  <rect class="ql-stroke" x="6" y="2" width="6" height="4" rx="1" fill="none" stroke-width="1.4"></rect>',
  '  <rect class="ql-stroke" x="1.5" y="12" width="5.5" height="4" rx="1" fill="none" stroke-width="1.4"></rect>',
  '  <rect class="ql-stroke" x="11" y="12" width="5.5" height="4" rx="1" fill="none" stroke-width="1.4"></rect>',
  '  <path class="ql-stroke" d="M9 6v3M4.25 12V9h9.5v3" fill="none" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"></path>',
  '</svg>',
].join('');

export const DEFAULT_TEMPLATE_LABELS: Readonly<Record<string, string>> = {
  mindmap: 'Mindmap',
  flowchart: 'Flowchart',
  sequence: 'Sequence diagram',
  gantt: 'Gantt diagram',
  pie: 'Pie chart',
  class: 'Class diagram',
  er: 'Entity relationship diagram',
  journey: 'User journey map',
};

export const DEFAULT_TEMPLATES: Readonly<Record<string, string>> = {
  mindmap: [
    'mindmap',
    '  root((Project))',
    '    Planning',
    '      Requirements',
    '      Architecture',
    '    Execution',
    '      Implementation',
    '      Testing',
  ].join('\n'),
  flowchart: [
    'flowchart TD',
    '    A[Start] --> B{Decision}',
    '    B -->|Yes| C[Process]',
    '    B -->|No| D[Alternative]',
    '    C --> E[End]',
    '    D --> E',
  ].join('\n'),
  sequence: [
    'sequenceDiagram',
    '    participant Alice',
    '    participant Bob',
    '    Alice->>Bob: Hello Bob, how are you?',
    '    Bob-->>Alice: Great, thanks!',
  ].join('\n'),
  gantt: [
    'gantt',
    '    title Project Schedule',
    '    dateFormat YYYY-MM-DD',
    '    section Design',
    '    Specification :a1, 2026-01-01, 5d',
    '    section Build',
    '    Implementation :after a1, 10d',
  ].join('\n'),
  pie: [
    'pie title Distribution',
    '    "Category A" : 45',
    '    "Category B" : 35',
    '    "Category C" : 20',
  ].join('\n'),
  class: [
    'classDiagram',
    '    class Animal {',
    '        +String name',
    '        +speak()',
    '    }',
    '    class Dog {',
    '        +fetch()',
    '    }',
    '    Animal <|-- Dog',
  ].join('\n'),
  er: [
    'erDiagram',
    '    USER ||--o{ ORDER : places',
    '    ORDER ||--|{ LINE-ITEM : contains',
    '    USER {',
    '        string id PK',
    '        string email',
    '    }',
  ].join('\n'),
  journey: [
    'journey',
    '    title User Onboarding',
    '    section Sign Up',
    '      Visit landing page: 5: User',
    '      Create account: 4: User',
    '    section First Diagram',
    '      Insert template: 5: User',
    '      Customize diagram: 4: User',
  ].join('\n'),
};

export function formatTemplateLabel(key: string): string {
  if (key in DEFAULT_TEMPLATE_LABELS) {
    return DEFAULT_TEMPLATE_LABELS[key];
  }
  const normalized = key
    .replace(/([a-z0-9])([A-Z])/g, (_, prev: string, next: string) => `${prev} ${next.toLowerCase()}`)
    .replace(/[_-]+/g, ' ')
    .trim();
  if (!normalized) {
    return key;
  }
  return normalized.charAt(0).toUpperCase() + normalized.slice(1);
}

export function resolveTemplates(
  overrides?: Record<string, string>,
): MermaidTemplateItem[] {
  const merged: Record<string, string> = {
    ...DEFAULT_TEMPLATES,
    ...(overrides ?? {}),
  };

  const items: MermaidTemplateItem[] = [];
  for (const [key, code] of Object.entries(merged)) {
    if (typeof code !== 'string' || code.trim().length === 0) {
      continue;
    }
    items.push({
      key,
      label: formatTemplateLabel(key),
      code,
    });
  }
  return items;
}
