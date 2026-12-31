const log = document.getElementById('log');
const form = document.getElementById('ask');
const input = document.getElementById('q');

const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};

function lineEl(l) {
  const d = el('div', 'line');
  const c = el('div', 'cite', l.citation);
  if (l.rahao) c.appendChild(el('span', 'tag', 'Rahao'));
  d.append(c, el('div', 'gm', l.gurmukhi));
  if (l.transliteration) d.appendChild(el('div', 'tl', l.transliteration));
  if (l.english) d.appendChild(el('div', 'en', l.english));
  if (l.punjabi) d.appendChild(el('div', 'pa', l.punjabi));
  return d;
}

function passageEl(p) {
  const box = el('div', 'passage');
  box.appendChild(el('div', 'meta', `[${p.n}] ${p.writer} · ${p.raag} · Ang ${p.ang}`));
  p.lines.forEach((l) => box.appendChild(lineEl(l)));
  if (p.rahao) box.appendChild(lineEl(p.rahao));
  const acts = el('div', 'actions');
  const pa = el('button', null, 'Punjabi teeka');
  pa.type = 'button';
  pa.onclick = () => box.classList.toggle('show-pa');
  const full = el('button', null, 'Read full shabad');
  full.type = 'button';
  full.onclick = async () => {
    full.disabled = true;
    const r = await fetch(`/api/shabad/${encodeURIComponent(p.shabadId)}`).then((x) => x.json());
    [...box.querySelectorAll('.line')].forEach((n) => n.remove());
    r.lines.filter((l) => l.english).forEach((l) => box.insertBefore(lineEl(l), acts));
    full.remove();
  };
  acts.append(pa, full);
  box.appendChild(acts);
  return box;
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const question = input.value.trim();
  if (!question) return;
  input.value = '';
  const block = el('section');
  block.appendChild(el('div', 'q', question));
  const wait = el('div', 'note', 'Searching…');
  block.appendChild(wait);
  log.appendChild(block);
  block.scrollIntoView({ behavior: 'smooth' });
  try {
    const res = await fetch('/api/ask', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question }),
    });
    const data = await res.json();
    wait.remove();
    if (!res.ok) throw new Error(data.error || 'Request failed');
    if (data.explanation) {
      const ex = el('div', 'explain');
      ex.append(el('div', 'label', 'Explanation'), el('div', null, data.explanation));
      block.appendChild(ex);
    }
    data.passages.forEach((p) => block.appendChild(passageEl(p)));
    if (data.note) block.appendChild(el('div', 'note', data.note));
  } catch (err) {
    wait.textContent = `Error: ${err.message}`;
  }
});
