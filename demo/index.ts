import Quill from 'quill';
import 'quill/dist/quill.snow.css';
import 'quill/dist/quill.bubble.css';
import '../src/styles/quill-mermaid-style.css';
import MermaidModule, {
  DEFAULT_TEMPLATES,
  copyTextToClipboard,
  formatMermaidAsMarkdown,
} from '../src/index';

Quill.register('modules/mermaid', MermaidModule);

const snowQuill = new Quill('#snow-editor', {
  theme: 'snow',
  modules: {
    toolbar: [
      ['bold', 'italic', 'underline'],
      [{ header: [1, 2, false] }],
      ['code-block'],
      ['mermaid'],
    ],
    mermaid: {
      mermaidConfig: {
        theme: 'default',
        securityLevel: 'strict',
      },
      defaultMode: 'preview',
    },
  },
});

snowQuill.setContents([
  { insert: 'Quill Mermaid Module Demo\n', attributes: { header: 2 } },
  {
    insert:
      'Use the diagram button in the toolbar above to insert any of the 8 starter templates.\n',
  },
  { insert: { mermaid: DEFAULT_TEMPLATES.flowchart } },
  { insert: '\nTry deleting or undoing the diagram above!\n' },
]);

const deltaOutput = document.getElementById('delta-output');
const htmlOutput = document.getElementById('html-output');

function refreshInspector(): void {
  if (deltaOutput) {
    deltaOutput.textContent = JSON.stringify(snowQuill.getContents(), null, 2);
  }
  if (htmlOutput) {
    htmlOutput.textContent = snowQuill.getSemanticHTML();
  }
}

snowQuill.on('text-change', refreshInspector);
refreshInspector();

const toggleReadOnlyBtn = document.getElementById('toggle-readonly');
let isReadOnly = false;
toggleReadOnlyBtn?.addEventListener('click', () => {
  isReadOnly = !isReadOnly;
  snowQuill.enable(!isReadOnly);
  toggleReadOnlyBtn.textContent = isReadOnly
    ? 'Toggle Read-Only (Read-Only)'
    : 'Toggle Read-Only (Editable)';
});

const mermaidModule = snowQuill.getModule('mermaid') as MermaidModule;

document.getElementById('undo-btn')?.addEventListener('click', () => {
  snowQuill.history.undo();
});

document.getElementById('redo-btn')?.addEventListener('click', () => {
  snowQuill.history.redo();
});

document.getElementById('insert-invalid')?.addEventListener('click', () => {
  mermaidModule.insertMermaid('flowchart TD\n  A --> --> B[');
});

document.getElementById('insert-empty')?.addEventListener('click', () => {
  mermaidModule.insertMermaid('');
});

document.getElementById('paste-html-sample')?.addEventListener('click', () => {
  const index = Math.max(0, snowQuill.getLength() - 1);
  snowQuill.clipboard.dangerouslyPasteHTML(
    index,
    '<p>Pasted from HTML:</p><pre><code class="language-mermaid">graph LR\n  Clipboard --&gt; MermaidBlot</code></pre>',
  );
});

const copyMdSampleBtn = document.getElementById('copy-md-sample');
copyMdSampleBtn?.addEventListener('click', async () => {
  const sample = `Here is a pasted Markdown diagram:\n\n${formatMermaidAsMarkdown(DEFAULT_TEMPLATES.pie)}\n\nPress Ctrl/Cmd+V in either editor above!`;
  const ok = await copyTextToClipboard(sample);
  if (ok) {
    copyMdSampleBtn.textContent = 'Copied Markdown! (Ctrl+V to test)';
    setTimeout(() => {
      copyMdSampleBtn.textContent = 'Copy Markdown Sample';
    }, 2000);
  }
});

const bubbleQuill = new Quill('#bubble-editor', {
  theme: 'bubble',
  modules: {
    toolbar: [['bold', 'italic'], ['mermaid']],
    mermaid: {
      mermaidConfig: {
        theme: 'forest',
        securityLevel: 'strict',
      },
    },
  },
});

bubbleQuill.setContents([
  {
    insert:
      'Select this sentence to open the Bubble toolbar, or hover the diagram below to edit, zoom, pan, copy, or open fullscreen.\n',
  },
  { insert: { mermaid: DEFAULT_TEMPLATES.sequence } },
  { insert: '\n' },
]);
