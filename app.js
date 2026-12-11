
const box = document.querySelector('[data-format]');
const $ = s => document.querySelector(s);
const src = $('#src'), out = $('#out'), mic = $('#mic'), gen = $('#gen'), msg = $('#msg');

let generatedText = '';

// Secure inline Markdown formatting
function appendInline(parent, text) {
  const pattern = /\*\*([^*\n]+)\*\*|__([^_\n]+)__|\*([^*\n]+)\*/g;
  let lastIndex = 0;

  for (const match of text.matchAll(pattern)) {
    parent.appendChild(
      document.createTextNode(
        text.slice(lastIndex, match.index)
      )
    );

    const bold = match[1] !== undefined ||
                 match[2] !== undefined;

    const element = document.createElement(
      bold ? 'strong' : 'em'
    );

    element.textContent =
      match[1] ?? match[2] ?? match[3];

    parent.appendChild(element);

    lastIndex = match.index + match[0].length;
  }

  parent.appendChild(
    document.createTextNode(text.slice(lastIndex))
  );
}

// Secure Markdown output renderer
function renderMarkdown(target, text) {
  const fragment = document.createDocumentFragment();
  const lines = text.replace(/\r\n?/g, '\n').split('\n');

  let activeList = null;
  let activeParagraph = null;
  let activeListType = null;
  let inCode = false;
  let codeLines = [];

  function resetBlocks() {
    activeList = null;
    activeListType = null;
    activeParagraph = null;
  }

  function appendCodeBlock() {
    const pre = document.createElement('pre');
    const code = document.createElement('code');

    code.textContent = codeLines.join('\n');
    pre.appendChild(code);
    fragment.appendChild(pre);

    codeLines = [];
  }

  for (const rawLine of lines) {
    const line = rawLine.trim();

    // Preserve fenced code as safe plain text
    if (/^```/.test(line)) {
      resetBlocks();

      if (inCode) {
        appendCodeBlock();
        inCode = false;
      } else {
        inCode = true;
      }

      continue;
    }

    if (inCode) {
      codeLines.push(rawLine);
      continue;
    }

    // Blank lines
    if (!line) {
      resetBlocks();
      continue;
    }

    // Horizontal dividers
    if (/^(?:-{3,}|\*{3,}|_{3,})$/.test(line)) {
      resetBlocks();
      fragment.appendChild(document.createElement('hr'));
      continue;
    }

    // Headings
    const heading = line.match(/^(#{1,6})\s+(.+)$/);

    if (heading) {
      resetBlocks();

      const level = Math.min(
        heading[1].length + 1,
        4
      );

      const element = document.createElement('h' + level);

      appendInline(element, heading[2]);
      fragment.appendChild(element);

      continue;
    }

    // Bullet and numbered lists
    const bullet = line.match(/^[-*+]\s+(.+)$/);
    const numbered = line.match(/^(\d+)[.)]\s+(.+)$/);

    if (bullet || numbered) {
      activeParagraph = null;

      const listType = bullet ? 'ul' : 'ol';

      if (!activeList || activeListType !== listType) {
        activeList = document.createElement(listType);
        activeListType = listType;

        if (numbered) {
          activeList.start = Number(numbered[1]);
        }

        fragment.appendChild(activeList);
      }

      const item = document.createElement('li');

      appendInline(
        item,
        bullet ? bullet[1] : numbered[2]
      );

      activeList.appendChild(item);
      continue;
    }

    // Normal paragraphs
    activeList = null;
    activeListType = null;

    if (!activeParagraph) {
      activeParagraph = document.createElement('p');
      fragment.appendChild(activeParagraph);
    } else {
      activeParagraph.appendChild(
        document.createElement('br')
      );
    }

    appendInline(activeParagraph, line);
  }

  // Preserve unfinished code blocks
  if (inCode) {
    appendCodeBlock();
  }

  target.replaceChildren(fragment);
}

// Prepare readable plain text for copying
function markdownToPlainText(text) {
  let inCode = false;

  return text
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map(line => {
      if (/^\s*```/.test(line)) {
        inCode = !inCode;
        return '';
      }

      if (inCode) return line;

      return line
        .replace(/^\s*#{1,6}\s+/, '')
        .replace(/\*\*([^*\n]+)\*\*/g, '$1')
        .replace(/__([^_\n]+)__/g, '$1')
        .replace(/\*([^*\n]+)\*/g, '$1')
        .replace(/^\s*[-*+]\s+/, '• ')
        .replace(/^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/, '');
    })
    .join('\n')
    .trim();
}

// Urdu Voice Recognition
const SR = window.SpeechRecognition ||
           window.webkitSpeechRecognition;

let rec;

if (!SR) {
  mic.disabled = true;
  msg.textContent =
    'آواز کے لیے Chrome یا Edge استعمال کریں۔ آپ متن لکھ بھی سکتے ہیں۔';
} else {
  rec = new SR();
  rec.lang = 'ur-PK';
  rec.continuous = true;
  rec.interimResults = false;

  rec.onresult = e => {
    for (
      let i = e.resultIndex;
      i < e.results.length;
      i++
    ) {
      if (e.results[i].isFinal) {
        src.value +=
          e.results[i][0].transcript + ' ';
      }
    }
  };

  rec.onerror = e => {
    msg.textContent =
      e.error === 'not-allowed'
        ? 'مائیک کی اجازت دیں۔'
        : 'آواز کی خرابی: ' + e.error;

    mic.classList.remove('on');
  };

  rec.onend = () => {
    mic.classList.remove('on');
  };

  mic.onclick = () => {
    msg.textContent = '';

    try {
      mic.classList.toggle('on')
        ? rec.start()
        : rec.stop();
    } catch {
      mic.classList.remove('on');
      msg.textContent = 'مائیک دوبارہ چلائیں۔';
    }
  };
}

// Copy formatted content as readable plain text
$('#copy').onclick = async () => {
  const t = generatedText
    ? markdownToPlainText(generatedText)
    : src.value;

  try {
    await navigator.clipboard.writeText(t);
    msg.textContent = '';
  } catch {
    msg.textContent = 'کاپی نہیں ہو سکا۔';
  }
};

// AI Content Generation
if (gen) gen.onclick = async () => {
  if (!src.value.trim()) {
    msg.textContent = 'پہلے کچھ بولیں یا لکھیں۔';
    return;
  }

  gen.disabled = true;
  generatedText = '';
  msg.textContent = '';
  out.textContent = 'تحریر بن رہی ہے...';

  try {
    const r = await fetch('/api/generate', {
      method: 'POST',
      headers: {
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        text: src.value,
        format: box.dataset.format
      })
    });

    const d = await r.json();

    if (!r.ok) {
      throw new Error(d.error || 'خرابی');
    }

    if (
      typeof d.text !== 'string' ||
      !d.text.trim()
    ) {
      throw new Error('خالی جواب موصول ہوا۔');
    }

    generatedText = d.text;
    renderMarkdown(out, generatedText);

  } catch (e) {
    generatedText = '';
    out.textContent = '';
    msg.textContent =
      'تحریر نہیں بن سکی: ' + e.message;
  } finally {
    gen.disabled = false;
  }
};
