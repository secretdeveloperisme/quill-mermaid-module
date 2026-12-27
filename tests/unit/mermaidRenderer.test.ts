import { beforeEach, describe, expect, it, vi } from 'vitest';

const { initializeMock, renderMock } = vi.hoisted(() => ({
  initializeMock: vi.fn(),
  renderMock: vi.fn(),
}));

vi.mock('mermaid', () => ({
  default: {
    initialize: initializeMock,
    render: renderMock,
  },
}));

import {
  MermaidRenderer,
  getEditorRenderer,
  registerEditorRenderer,
  unregisterEditorRenderer,
} from '../../src/renderer/mermaidRenderer';

describe('MermaidRenderer', () => {
  beforeEach(() => {
    initializeMock.mockReset();
    renderMock.mockReset();
    document.body.innerHTML = '';
  });

  it('defaults startOnLoad to false and securityLevel to strict', async () => {
    renderMock.mockResolvedValue({ svg: '<svg><g /></svg>' });
    const renderer = new MermaidRenderer({ theme: 'dark' });

    const result = await renderer.render('flowchart TD\n  A --> B');

    expect(initializeMock).toHaveBeenCalledWith({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: 'dark',
    });
    expect(result.svg).toBe('<svg><g /></svg>');
  });

  it('generates collision-free render IDs across calls and instances', () => {
    const rendererA = new MermaidRenderer();
    const rendererB = new MermaidRenderer();

    const ids = new Set([
      rendererA.generateRenderId(),
      rendererA.generateRenderId(),
      rendererB.generateRenderId(),
      rendererB.generateRenderId(),
    ]);

    expect(ids.size).toBe(4);
    for (const id of ids) {
      expect(id).toMatch(/^quill-mermaid-\d+-\d+$/);
    }
  });

  it('serializes concurrent renders so multi-instance configs do not race', async () => {
    const events: string[] = [];

    initializeMock.mockImplementation((cfg: { theme?: string }) => {
      events.push(`init:${cfg.theme}`);
    });

    renderMock.mockImplementation(
      (id: string) =>
        new Promise((resolve) => {
          events.push(`render-start:${id}`);
          setTimeout(() => {
            events.push(`render-end:${id}`);
            resolve({ svg: `<svg data-id="${id}"></svg>` });
          }, 10);
        }),
    );

    const rendererA = new MermaidRenderer({ theme: 'default' });
    const rendererB = new MermaidRenderer({ theme: 'forest' });

    await Promise.all([
      rendererA.render('graph TD\nA-->B'),
      rendererB.render('graph LR\nC-->D'),
    ]);

    expect(events[0]).toBe('init:default');
    expect(events[1]).toMatch(/^render-start:/);
    expect(events[2]).toMatch(/^render-end:/);
    expect(events[3]).toBe('init:forest');
    expect(events[4]).toMatch(/^render-start:/);
    expect(events[5]).toMatch(/^render-end:/);
  });

  it('cleans up orphan Mermaid error nodes appended to document.body on failure', async () => {
    renderMock.mockImplementation(async (id: string) => {
      const orphanA = document.createElement('div');
      orphanA.id = id;
      const orphanB = document.createElement('div');
      orphanB.id = `d${id}`;
      document.body.appendChild(orphanA);
      document.body.appendChild(orphanB);
      throw new Error('Syntax error in text');
    });

    const renderer = new MermaidRenderer();
    await expect(renderer.render('invalid mermaid')).rejects.toThrow(
      'Syntax error in text',
    );

    expect(document.body.children.length).toBe(0);

    // Queue remains healthy for subsequent renders after an error
    renderMock.mockResolvedValueOnce({ svg: '<svg>ok</svg>' });
    const recovered = await renderer.render('graph TD\nA-->B');
    expect(recovered.svg).toBe('<svg>ok</svg>');
  });

  it('registers, retrieves, and unregisters per-editor renderers', () => {
    const root = document.createElement('div');
    const customRenderer = new MermaidRenderer({ theme: 'neutral' });

    registerEditorRenderer(root, customRenderer);
    expect(getEditorRenderer(root)).toBe(customRenderer);

    unregisterEditorRenderer(root);
    expect(getEditorRenderer(root)).not.toBe(customRenderer);
  });
});
