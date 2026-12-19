const records = new WeakMap();
const linkedArticles = new WeakSet();

export function replayStart(url, max, fallback, min = 0) {
  const value = url.searchParams.get('teme') ?? '';
  const step = /^\d+$/.test(value) ? Number(value) : NaN;
  return Number.isSafeInteger(step) && step >= min && step <= max ? step : fallback;
}

export function articleReplayStart(slider, fallback) {
  const url = new URL(location.href);
  const board = slider.closest('figure');
  if (url.hash ? !board?.id || url.hash !== `#${board.id}` : slider.closest('main')?.querySelector('[data-replay-slider]') !== slider) return fallback;
  return replayStart(url, Number(slider.max), fallback, Number(slider.min));
}

export function replayRecord(source) {
  if (!records.has(source)) records.set(source, JSON.parse(source.textContent));
  return records.get(source);
}

export function replayKeyframes(values, input) {
  const start = Number(input.min);
  const end = Number(input.max);
  return [...new Set(values)].filter(step => Number.isInteger(step) && step >= start && step <= end).sort((a, b) => a - b);
}

export function referencedReplayKeyframes(figure) {
  if (!figure?.id) return [];
  const links = figure.closest('main')?.querySelectorAll('#reference-games a[data-replay-ply]') || [];
  return [...links].filter(link => link.hash === `#${figure.id}`).map(link => Number(link.dataset.replayPly));
}

export function seekReplay(input, step, { animate = false } = {}) {
  input.value = String(step);
  input.dispatchEvent(new CustomEvent('input', { bubbles: true, detail: { animate } }));
}

export function connectReplayLinks(article) {
  if (!article || linkedArticles.has(article)) return;
  linkedArticles.add(article);
  article.addEventListener('click', event => {
    if (event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest('a[data-replay-ply][href^="#"]');
    if (!link) return;
    const board = document.getElementById(link.hash.slice(1));
    const reader = board?.closest('.replay-reader');
    const slider = board?.querySelector('[data-replay-slider]')
      ?? reader?.querySelector(':scope > .replay-reader__toolbar [data-replay-slider]');
    if (!/^\d+$/.test(link.dataset.replayPly)) return;
    const ply = Number(link.dataset.replayPly);
    if (!slider || !Number.isInteger(ply) || ply < Number(slider.min) || ply > Number(slider.max)) return;
    event.preventDefault();
    seekReplay(slider, ply);
    const figure = board.closest('figure');
    if (figure?.closest('[data-active-commentary]') || reader?.contains(link)) {
      figure?.dispatchEvent(new CustomEvent('replay-link', { detail: { ply, link } }));
    }
    if (reader && reader.contains(link)) {
      return;
    }
    slider.focus({ preventScroll: true });
    board.scrollIntoView({ block: 'start' });
  });
}

function addReplayMarks(input, keyframes, seek, { track, labelFor }) {
  if (!keyframes.length) return [];
  if (!track) {
    const slider = input.closest('label') || input;
    const wrapper = document.createElement('div');
    wrapper.className = 'replay-seek';
    slider.before(wrapper);
    track = document.createElement('div');
    wrapper.append(slider, track);
  }
  track.classList.add('replay-marks');
  track.setAttribute('role', 'group');
  track.setAttribute('aria-label', '注目局面');
  const previousMarks = new Map([...track.querySelectorAll('button[data-ply]')].map(button => [Number(button.dataset.ply), button]));
  const start = Number(input.min);
  const length = Number(input.max) - start;
  const marks = keyframes.map(step => {
    let button = previousMarks.get(step);
    if (!button) {
      button = document.createElement('button');
      button.type = 'button';
      button.dataset.ply = String(step);
    }
    button.classList.add('replay-mark');
    button.title ||= labelFor?.(step) || `${step}手目の注目局面へ`;
    button.setAttribute('aria-label', button.title);
    button.style.setProperty('--position', `${length ? (step - start) / length * 100 : 0}%`);
    track.append(button);
    return [step, button];
  });
  track.addEventListener('click', event => {
    const button = event.target.closest('.replay-mark');
    if (!button) return;
    let step = Number(button.dataset.ply);
    if (event.detail) {
      // The nearest visible diamond wins when neighboring hit areas overlap.
      const { left, width } = track.getBoundingClientRect();
      if (width && length) {
        const point = start + (event.clientX - left) / width * length;
        step = keyframes.reduce((nearest, ply) => Math.abs(ply - point) < Math.abs(nearest - point) ? ply : nearest, step);
      }
    }
    event.stopPropagation();
    seek(step);
  }, true);
  return marks;
}

function addReplaySegments(input, segments, seek, stepOffset) {
  if (!segments.length) return [];
  const wrapper = document.createElement('div');
  wrapper.className = 'replay-seek';
  input.before(wrapper);
  const track = document.createElement('div');
  track.className = 'replay-segments';
  track.setAttribute('role', 'group');
  track.setAttribute('aria-label', '解説の局面範囲');
  wrapper.append(input, track);
  const min = Number(input.min);
  const length = Number(input.max) - min;
  const marks = segments.map(({ start, end, label }) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'replay-segment';
    button.dataset.start = String(start);
    button.dataset.end = String(end);
    const range = start === end ? String(start + stepOffset) : `${start + stepOffset}–${end + stepOffset}`;
    const description = stepOffset ? `ステップ ${range}` : `${range}手目`;
    button.title = label ? `${description} | ${label}` : description;
    button.setAttribute('aria-label', button.title);
    const text = document.createElement('span');
    text.textContent = range;
    button.append(text);
    button.addEventListener('click', () => seek(start));
    track.append(button);
    return [start, end, button];
  });
  function layout() {
    const width = track.clientWidth;
    if (!width) return;
    const lanes = [];
    const minimumWidth = Math.min(36, width);
    for (const [start, end, button] of marks) {
      const from = length ? (start - min) / length * width : 0;
      const to = length ? (end - min) / length * width : 0;
      const size = Math.max(minimumWidth, to - from);
      const left = Math.max(0, Math.min(width - size, (from + to - size) / 2));
      const right = left + size;
      let lane = lanes.findIndex(occupied => occupied + 4 <= left);
      if (lane < 0) lane = lanes.length;
      lanes[lane] = right;
      button.style.left = `${left}px`;
      button.style.width = `${size}px`;
      button.style.setProperty('--lane', lane);
      button.firstElementChild.hidden = size < button.firstElementChild.textContent.length * 6 + 6;
    }
    track.style.setProperty('--lane-count', lanes.length);
  }
  const observer = new ResizeObserver(() => {
    if (track.isConnected) layout();
    else observer.disconnect();
  });
  observer.observe(track);
  layout();
  return marks;
}

export function addReplayNavigation(input, previous, next, keyframes, markOptions = {}) {
  input.setAttribute('data-replay-slider', '');
  connectReplayLinks(input.closest('main'));
  const seek = step => seekReplay(input, step);
  const segments = markOptions.segments;
  const marks = segments ? addReplaySegments(input, segments, seek, markOptions.stepOffset ?? 0) : addReplayMarks(input, keyframes, seek, markOptions);
  let before, after;
  function jumpButton(text, label, position) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'replay-jump';
    button.textContent = text;
    button.setAttribute('aria-label', label);
    button.title = label;
    button.addEventListener('click', () => {
      const step = position();
      if (step !== undefined) seek(step);
    });
    return button;
  }
  const first = jumpButton(segments ? '▰←' : '◆←', segments ? '前の解説範囲の先頭へ' : '前の注目局面へ', () => before);
  const last = jumpButton(segments ? '→▰' : '→◆', segments ? '次の解説範囲の先頭へ' : '次の注目局面へ', () => after);
  const buttons = document.createElement('div');
  buttons.className = 'replay-navigation';
  previous.before(buttons);
  buttons.append(first, previous, next, last);

  function sync() {
    const step = Number(input.value);
    before = keyframes.findLast(mark => mark < step);
    after = keyframes.find(mark => mark > step);
    first.disabled = before === undefined;
    last.disabled = after === undefined;
    if (segments) {
      for (const [start, end, marker] of marks) marker.setAttribute('aria-current', start <= step && step <= end ? 'step' : 'false');
    } else {
      for (const [ply, marker] of marks) marker.setAttribute('aria-current', ply === step ? 'step' : 'false');
    }
  }
  sync();
  input.addEventListener('input', sync);
  return sync;
}
