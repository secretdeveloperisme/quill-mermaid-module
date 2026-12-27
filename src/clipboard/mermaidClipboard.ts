import type Quill from 'quill';
import type { Delta, Op, Range } from 'quill';
import { DATA_MERMAID_ATTR, MERMAID_BLOT_NAME } from '../constants';

export type MarkdownSegment =
  | { type: 'text'; value: string; start: number; end: number }
  | { type: 'mermaid'; code: string; start: number; end: number };

interface ClipboardMatcherEntry {
  selector: string | number;
  matcher: ClipboardMatcherFn;
}

type ClipboardMatcherFn = (node: Node, delta: Delta) => Delta;

interface ClipboardModuleLike {
  matchers?: Array<[string | number, ClipboardMatcherFn]>;
  addMatcher?: (selector: string | number, matcher: ClipboardMatcherFn) => void;
  convert?: (
    input: { html?: string; text?: string },
    formats?: Record<string, unknown>,
  ) => Delta;
  onCopy?: (range: Range, isCut?: boolean) => { html: string; text: string };
}

type DeltaConstructor = new (ops?: Op[]) => Delta;

const BLOCK_LEVEL_TAGS = new Set([
  'ADDRESS',
  'ARTICLE',
  'ASIDE',
  'BLOCKQUOTE',
  'DD',
  'DIV',
  'DL',
  'DT',
  'FIGCAPTION',
  'FIGURE',
  'FOOTER',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'HEADER',
  'LI',
  'MAIN',
  'NAV',
  'OL',
  'P',
  'PRE',
  'SECTION',
  'TABLE',
  'TR',
  'UL',
]);

const BLOCK_FORMAT_KEYS = new Set([
  'code-block',
  'header',
  'list',
  'blockquote',
  'table',
  'align',
  'direction',
  'indent',
]);

const OPENING_FENCE_RE = /^[ \t]*(`{3,}|~{3,})[ \t]*([^\n]*?)[ \t]*$/;

function normalizeLineEndings(value: string): string {
  return value.replace(/\r\n?/g, '\n');
}

function collectNodeText(node: Node, chunks: string[]): void {
  if (node.nodeType === Node.TEXT_NODE) {
    if (node.nodeValue) {
      chunks.push(node.nodeValue);
    }
    return;
  }

  if (node.nodeType !== Node.ELEMENT_NODE) {
    return;
  }

  const el = node as HTMLElement;
  const tag = el.tagName.toUpperCase();

  if (tag === 'BR') {
    chunks.push('\n');
    return;
  }

  const isBlock = BLOCK_LEVEL_TAGS.has(tag);
  if (isBlock && chunks.length > 0 && !chunks[chunks.length - 1].endsWith('\n')) {
    chunks.push('\n');
  }

  for (const child of Array.from(el.childNodes)) {
    collectNodeText(child, chunks);
  }

  if (isBlock && chunks.length > 0 && !chunks[chunks.length - 1].endsWith('\n')) {
    chunks.push('\n');
  }
}

export function extractCodeFromElement(element: HTMLElement): string {
  const chunks: string[] = [];
  for (const child of Array.from(element.childNodes)) {
    collectNodeText(child, chunks);
  }
  return normalizeLineEndings(chunks.join('')).trim();
}

export function isMermaidLanguageToken(
  value: string | null | undefined,
): boolean {
  if (!value) {
    return false;
  }
  const normalized = value.trim().toLowerCase();
  return (
    normalized === 'mermaid' ||
    normalized === 'language-mermaid' ||
    normalized === 'lang-mermaid'
  );
}

function hasMermaidMarker(el: Element): boolean {
  if (
    isMermaidLanguageToken(el.getAttribute('data-language')) ||
    isMermaidLanguageToken(el.getAttribute('data-lang'))
  ) {
    return true;
  }

  for (const token of Array.from(el.classList)) {
    if (isMermaidLanguageToken(token)) {
      return true;
    }
  }

  return false;
}

export function isMermaidPreElement(pre: HTMLElement): boolean {
  if (hasMermaidMarker(pre)) {
    return true;
  }

  const codeChild = pre.querySelector('code');
  if (codeChild && hasMermaidMarker(codeChild)) {
    return true;
  }

  return false;
}

export function extractMermaidFromPre(pre: HTMLElement): string | null {
  if (!isMermaidPreElement(pre)) {
    return null;
  }
  const codeChild = pre.querySelector<HTMLElement>('code');
  return extractCodeFromElement(codeChild ?? pre);
}

export function extractMermaidFromDiv(div: HTMLElement): string | null {
  if (div.hasAttribute(DATA_MERMAID_ATTR)) {
    return normalizeLineEndings(div.getAttribute(DATA_MERMAID_ATTR) ?? '');
  }

  const nestedCode = div.querySelector<HTMLElement>(
    'pre.mermaid, pre code.language-mermaid, pre code.lang-mermaid, pre',
  );
  if (nestedCode) {
    return extractCodeFromElement(nestedCode);
  }

  // Avoid converting an already-rendered SVG container without raw Mermaid source.
  if (div.querySelector('svg')) {
    return null;
  }

  return extractCodeFromElement(div);
}

export function extractMermaidFromCodeBlockContainer(
  container: HTMLElement,
): string | null {
  const lines = Array.from(
    container.querySelectorAll<HTMLElement>('.ql-code-block'),
  );
  if (lines.length === 0) {
    return null;
  }

  const allMermaid = lines.every((line) =>
    isMermaidLanguageToken(line.getAttribute('data-language')),
  );
  if (!allMermaid) {
    return null;
  }

  return lines
    .map((line) => normalizeLineEndings(line.textContent ?? ''))
    .join('\n')
    .trim();
}

export function parseMarkdownMermaidSegments(text: string): MarkdownSegment[] {
  const normalized = normalizeLineEndings(text);
  if (
    normalized.length === 0 ||
    (!normalized.includes('```') && !normalized.includes('~~~'))
  ) {
    return normalized.length > 0
      ? [{ type: 'text', value: normalized, start: 0, end: normalized.length }]
      : [];
  }

  const segments: MarkdownSegment[] = [];
  let textStart = 0;
  let textBuffer = '';

  let activeFence: {
    char: '`' | '~';
    length: number;
    isMermaid: boolean;
    startOffset: number;
    bodyLines: string[];
    rawLines: string[];
  } | null = null;

  const flushText = (endOffset: number): void => {
    if (textBuffer.length > 0) {
      segments.push({
        type: 'text',
        value: textBuffer,
        start: textStart,
        end: endOffset,
      });
      textBuffer = '';
    }
  };

  let cursor = 0;
  while (cursor < normalized.length) {
    const newlineIdx = normalized.indexOf('\n', cursor);
    const hasNewline = newlineIdx !== -1;
    const lineEnd = hasNewline ? newlineIdx + 1 : normalized.length;
    const rawLine = normalized.slice(cursor, lineEnd);
    const lineContent = hasNewline
      ? normalized.slice(cursor, newlineIdx)
      : rawLine;

    if (!activeFence) {
      const openMatch = OPENING_FENCE_RE.exec(lineContent);
      if (openMatch) {
        const fenceStr = openMatch[1];
        const fenceChar = fenceStr[0] as '`' | '~';
        const infoString = openMatch[2].trim();
        const validOpening = !(fenceChar === '`' && infoString.includes('`'));

        if (validOpening) {
          const isMermaid = infoString.toLowerCase() === 'mermaid';
          activeFence = {
            char: fenceChar,
            length: fenceStr.length,
            isMermaid,
            startOffset: cursor,
            bodyLines: [],
            rawLines: [rawLine],
          };

          if (!isMermaid) {
            if (textBuffer.length === 0) {
              textStart = cursor;
            }
            textBuffer += rawLine;
          }

          cursor = lineEnd;
          continue;
        }
      }

      if (textBuffer.length === 0) {
        textStart = cursor;
      }
      textBuffer += rawLine;
      cursor = lineEnd;
      continue;
    }

    // Inside an active fenced code block: check for a matching closing fence.
    const trimmed = lineContent.trim();
    const isClosingFence =
      trimmed.length >= activeFence.length &&
      trimmed.split('').every((ch) => ch === activeFence!.char);

    if (isClosingFence) {
      if (activeFence.isMermaid) {
        flushText(activeFence.startOffset);
        segments.push({
          type: 'mermaid',
          code: activeFence.bodyLines.join('\n'),
          start: activeFence.startOffset,
          end: lineEnd,
        });
        textStart = lineEnd;
      } else {
        textBuffer += rawLine;
      }
      activeFence = null;
      cursor = lineEnd;
      continue;
    }

    if (activeFence.isMermaid) {
      activeFence.bodyLines.push(lineContent);
      activeFence.rawLines.push(rawLine);
    } else {
      textBuffer += rawLine;
    }

    cursor = lineEnd;
  }

  // Unclosed mermaid fence at EOF: preserve raw text non-destructively.
  if (activeFence && activeFence.isMermaid) {
    if (textBuffer.length === 0) {
      textStart = activeFence.startOffset;
    }
    textBuffer += activeFence.rawLines.join('');
  }

  flushText(normalized.length);
  return segments;
}

function hasBlockFormat(attributes?: Record<string, unknown>): boolean {
  if (!attributes) {
    return false;
  }
  for (const key of Object.keys(attributes)) {
    if (BLOCK_FORMAT_KEYS.has(key)) {
      return true;
    }
  }
  return false;
}

function appendSlicedOps(
  target: Delta,
  runOps: Array<{ text: string; attributes?: Record<string, unknown>; start: number; end: number }>,
  sliceStart: number,
  sliceEnd: number,
): void {
  if (sliceEnd <= sliceStart) {
    return;
  }

  for (const piece of runOps) {
    if (piece.end <= sliceStart) {
      continue;
    }
    if (piece.start >= sliceEnd) {
      break;
    }
    const localStart = Math.max(0, sliceStart - piece.start);
    const localEnd = Math.min(piece.text.length, sliceEnd - piece.start);
    const chunk = piece.text.slice(localStart, localEnd);
    if (chunk.length > 0) {
      if (piece.attributes) {
        target.insert(chunk, piece.attributes);
      } else {
        target.insert(chunk);
      }
    }
  }
}

export function transformDeltaWithMarkdownMermaid(delta: Delta): Delta {
  const ops = delta.ops;
  if (!ops || ops.length === 0) {
    return delta;
  }

  const DeltaCtor = delta.constructor as DeltaConstructor;
  const output = new DeltaCtor();
  let modified = false;

  let runPieces: Array<{
    text: string;
    attributes?: Record<string, unknown>;
    start: number;
    end: number;
  }> = [];
  let runText = '';

  const flushRun = (): void => {
    if (runPieces.length === 0) {
      return;
    }

    const segments = parseMarkdownMermaidSegments(runText);
    const hasMermaid = segments.some((seg) => seg.type === 'mermaid');

    if (!hasMermaid) {
      for (const piece of runPieces) {
        if (piece.attributes) {
          output.insert(piece.text, piece.attributes);
        } else {
          output.insert(piece.text);
        }
      }
    } else {
      modified = true;
      for (const segment of segments) {
        if (segment.type === 'mermaid') {
          output.insert({ [MERMAID_BLOT_NAME]: segment.code });
        } else {
          appendSlicedOps(output, runPieces, segment.start, segment.end);
        }
      }
    }

    runPieces = [];
    runText = '';
  };

  for (const op of ops) {
    if (
      typeof op.insert === 'string' &&
      !hasBlockFormat(op.attributes as Record<string, unknown> | undefined)
    ) {
      const normalized = normalizeLineEndings(op.insert);
      const start = runText.length;
      const end = start + normalized.length;
      runPieces.push({
        text: normalized,
        attributes: op.attributes as Record<string, unknown> | undefined,
        start,
        end,
      });
      runText += normalized;
      continue;
    }

    flushRun();
    output.push(op);
  }

  flushRun();
  return modified ? output : delta;
}

export function formatMermaidAsMarkdown(code: string): string {
  const normalized = normalizeLineEndings(code);
  const backtickMatches = normalized.match(/`+/g);
  const maxBackticks = backtickMatches
    ? Math.max(...backtickMatches.map((m) => m.length))
    : 0;
  const fence = '`'.repeat(Math.max(3, maxBackticks + 1));

  if (normalized.length === 0) {
    return `${fence}mermaid\n${fence}`;
  }
  return `${fence}mermaid\n${normalized}\n${fence}`;
}

export function serializeSelectionPlainText(delta: Delta): string {
  const ops = delta.ops;
  if (!ops || ops.length === 0) {
    return '';
  }

  let result = '';
  for (const op of ops) {
    if (typeof op.insert === 'string') {
      if (
        result.length > 0 &&
        !result.endsWith('\n') &&
        !op.insert.startsWith('\n') &&
        result.endsWith('```')
      ) {
        result += '\n';
      }
      result += op.insert;
      continue;
    }

    if (
      typeof op.insert === 'object' &&
      op.insert !== null &&
      MERMAID_BLOT_NAME in op.insert
    ) {
      const raw = (op.insert as Record<string, unknown>)[MERMAID_BLOT_NAME];
      const code = typeof raw === 'string' ? raw : '';
      if (result.length > 0 && !result.endsWith('\n')) {
        result += '\n';
      }
      result += formatMermaidAsMarkdown(code);
    }
  }

  return result;
}

function deltaContainsMermaid(delta: Delta): boolean {
  return (delta.ops ?? []).some(
    (op) =>
      typeof op.insert === 'object' &&
      op.insert !== null &&
      MERMAID_BLOT_NAME in op.insert,
  );
}

export class MermaidClipboard {
  private readonly quill: Quill;
  private readonly clipboard: ClipboardModuleLike | null;
  private readonly registeredMatchers: ClipboardMatcherEntry[] = [];

  private originalConvert: ClipboardModuleLike['convert'] | null = null;
  private originalOnCopy: ClipboardModuleLike['onCopy'] | null = null;
  private destroyed = false;

  constructor(quill: Quill) {
    this.quill = quill;
    this.clipboard =
      (quill.getModule('clipboard') as ClipboardModuleLike | undefined) ?? null;

    if (!this.clipboard) {
      return;
    }

    this.registerHtmlMatchers();
    this.wrapConvert();
    this.wrapOnCopy();
  }

  public destroy(): void {
    if (this.destroyed || !this.clipboard) {
      return;
    }
    this.destroyed = true;

    if (this.originalConvert) {
      this.clipboard.convert = this.originalConvert;
      this.originalConvert = null;
    }

    if (this.originalOnCopy) {
      this.clipboard.onCopy = this.originalOnCopy;
      this.originalOnCopy = null;
    }

    if (Array.isArray(this.clipboard.matchers)) {
      for (const entry of this.registeredMatchers) {
        const idx = this.clipboard.matchers.findIndex(
          ([selector, fn]) =>
            selector === entry.selector && fn === entry.matcher,
        );
        if (idx !== -1) {
          this.clipboard.matchers.splice(idx, 1);
        }
      }
    }
    this.registeredMatchers.length = 0;
  }

  private addTrackedMatcher(
    selector: string | number,
    matcher: ClipboardMatcherFn,
  ): void {
    if (!this.clipboard || typeof this.clipboard.addMatcher !== 'function') {
      return;
    }
    this.clipboard.addMatcher(selector, matcher);
    this.registeredMatchers.push({ selector, matcher });
  }

  private registerHtmlMatchers(): void {
    this.addTrackedMatcher('div.mermaid', (node, delta) => {
      if (!(node instanceof HTMLElement)) {
        return delta;
      }
      const code = extractMermaidFromDiv(node);
      const DeltaCtor = delta.constructor as DeltaConstructor;
      if (code === null) {
        return new DeltaCtor();
      }
      return new DeltaCtor().insert({ [MERMAID_BLOT_NAME]: code });
    });

    this.addTrackedMatcher('pre', (node, delta) => {
      if (!(node instanceof HTMLElement)) {
        return delta;
      }
      const code = extractMermaidFromPre(node);
      if (code === null) {
        return delta;
      }
      const DeltaCtor = delta.constructor as DeltaConstructor;
      return new DeltaCtor().insert({ [MERMAID_BLOT_NAME]: code });
    });

    this.addTrackedMatcher('div.ql-code-block-container', (node, delta) => {
      if (!(node instanceof HTMLElement)) {
        return delta;
      }
      const code = extractMermaidFromCodeBlockContainer(node);
      if (code === null) {
        return delta;
      }
      const DeltaCtor = delta.constructor as DeltaConstructor;
      return new DeltaCtor().insert({ [MERMAID_BLOT_NAME]: code });
    });
  }

  private wrapConvert(): void {
    if (!this.clipboard || typeof this.clipboard.convert !== 'function') {
      return;
    }

    const originalConvert = this.clipboard.convert;
    this.originalConvert = originalConvert;

    this.clipboard.convert = (
      input: { html?: string; text?: string },
      formats: Record<string, unknown> = {},
    ): Delta => {
      const converted = originalConvert.call(this.clipboard, input, formats);
      if (formats && formats['code-block']) {
        return converted;
      }
      return transformDeltaWithMarkdownMermaid(converted);
    };
  }

  private wrapOnCopy(): void {
    if (!this.clipboard || typeof this.clipboard.onCopy !== 'function') {
      return;
    }

    const originalOnCopy = this.clipboard.onCopy;
    this.originalOnCopy = originalOnCopy;

    this.clipboard.onCopy = (
      range: Range,
      isCut?: boolean,
    ): { html: string; text: string } => {
      const base = originalOnCopy.call(this.clipboard, range, isCut);
      const slice = this.quill.getContents(range.index, range.length);
      if (!deltaContainsMermaid(slice)) {
        return base;
      }

      return {
        html: base.html,
        text: serializeSelectionPlainText(slice),
      };
    };
  }
}
