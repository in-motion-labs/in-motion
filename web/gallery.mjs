import { count } from './metrics.mjs';
import { zipSync } from 'fflate';
import { film } from './visual.mjs';

const $ = (id) => document.getElementById(id);
const number = (n) => String(n).padStart(2, '0');

function save(blob, name) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  count(name.endsWith('.zip') ? 'zip' : 'png');
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}

// Render one full-resolution image at a time. The grid and checkmarks are
// UI only. Nothing from the page is composited into the exported artwork.
function cardRenderer(canvas, recap) {
  const renderers = new Map();
  return (card) => {
    const source = card.original || recap;
    if (!renderers.has(source)) renderers.set(source, film(canvas, source));
    renderers.get(source).draw(card.frame);
  };
}
async function exportCards(recap, period, cards, signal, progress) {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const base = 'In Motion ' + period;
  const files = {};
  try {
    const draw = cardRenderer(canvas, recap);
    for (const [i, card] of cards.entries()) {
      signal.throwIfAborted();
      progress(i + 1);
      draw(card);
      const png = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      signal.throwIfAborted();
      if (!png) throw Error('PNG export failed');
      const title = card.title.replace(/[^a-z0-9 -]/gi, '').trim();
      const index = card.index == null ? '' : number(card.index + 1) + ' - ';
      const name = base + ' - ' + index + title + '.png';
      if (cards.length === 1) return save(png, name);
      files[name] = new Uint8Array(await png.arrayBuffer());
    }
    signal.throwIfAborted();
    // PNG is already compressed. Store entries in story order without recompressing.
    save(new Blob([zipSync(files, { level: 0 })], { type: 'application/zip' }), base + ' - Cards.zip');
  } finally {
    canvas.width = canvas.height = 0;
  }
}

export function createGallery(onApply) {
  const gallery = $('gallery'),
    preview = $('lightbox'),
    grid = $('cardGrid');
  const downloads = new Set(),
    selected = new Set();
  let picks = downloads,
    visible = [],
    activities = [],
    editing = false,
    editable = false;
  let cards = [],
    recap,
    period,
    current,
    active,
    job;

  function update() {
    for (const card of visible) card.button.setAttribute('aria-pressed', picks.has(card));
    $('selection').textContent = editing
      ? picks.size + ' of ' + activities.length + ' selected'
      : picks.size
        ? picks.size + ' selected'
        : 'Pick your cards';
    $('allCards').textContent = picks.size === visible.length ? 'Clear all' : 'Select all';
    $('applySports').disabled = !selected.size;
    $('saveCards').disabled = !downloads.size;
    $('saveCards').querySelector('span').textContent = !downloads.size
      ? 'Download'
      : downloads.size === 1
        ? 'Download PNG'
        : 'Download ZIP';
    if (active) {
      $('pickPreview').setAttribute('aria-pressed', picks.has(active));
      $('pickPreview').querySelector('.pickText').textContent = picks.has(active) ? 'Selected' : 'Select';
    }
  }

  function toggle(card) {
    if (picks.has(card)) picks.delete(card);
    else picks.add(card);
    update();
  }
  $('allCards').onclick = () => {
    if (picks.size === visible.length) picks.clear();
    else for (const card of visible) picks.add(card);
    update();
  };

  function show(card) {
    active = card;
    const exact = card === current;
    $('cardNumber').textContent = exact
      ? (card.frame / 30).toFixed(1) + 's'
      : number(visible.indexOf(card) + 1) + ' / ' + number(visible.length);
    $('cardTitle').textContent = card.title;
    for (const id of ['previousCard', 'nextCard', 'pickPreview']) $(id).hidden = exact;
    cardRenderer($('fullCard'), recap)(card);
    update();
    if (!preview.open) preview.showModal();
  }
  function step(by) {
    if (!job && active && active !== current)
      show(visible[(visible.indexOf(active) + by + visible.length) % visible.length]);
  }
  $('previousCard').onclick = () => step(-1);
  $('nextCard').onclick = () => step(1);
  $('currentFrame').onclick = () => show(current);
  $('pickPreview').onclick = () => toggle(active);
  preview.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      step(event.key === 'ArrowLeft' ? -1 : 1);
    }
  });
  let start;
  const stage = preview.querySelector('.cardStage');
  stage.addEventListener(
    'touchstart',
    (e) => {
      start = e.touches.length === 1 ? e.touches[0] : null;
    },
    { passive: true },
  );
  stage.addEventListener('touchend', (e) => {
    if (!start) return;
    const dx = e.changedTouches[0].clientX - start.clientX;
    const dy = e.changedTouches[0].clientY - start.clientY;
    if (Math.abs(dx) > Math.max(44, Math.abs(dy))) step(dx < 0 ? 1 : -1);
    start = null;
  });

  async function download(list, dialog, button) {
    if (job || !list.length) return;
    const controller = new AbortController();
    job = controller;
    const status = dialog.querySelector('[role=status]') || $('cardNumber');
    const initial = status.textContent;
    const controls = [...dialog.querySelectorAll('button:not(.close)')];
    for (const control of controls) control.disabled = true;
    const label = button.querySelector('span');
    const before = label.textContent;
    let failed = false;
    try {
      await exportCards(recap, period, list, controller.signal, (n) => {
        label.textContent = list.length > 1 ? 'Saving ' + n + ' / ' + list.length : 'Saving…';
      });
    } catch {
      failed = !controller.signal.aborted;
    } finally {
      for (const control of controls) control.disabled = false;
      label.textContent = before;
      status.textContent = failed ? 'Save failed. Try again.' : initial;
      job = null;
    }
  }
  $('saveCards').onclick = () =>
    download(
      cards.filter((card) => downloads.has(card)),
      gallery,
      $('saveCards'),
    );
  $('saveCard').onclick = () => download([active], preview, $('saveCard'));
  for (const dialog of [gallery, preview]) {
    dialog.addEventListener('close', () => {
      job?.abort();
      if (dialog === preview) active = null;
    });
  }

  // Reuse a single small drawing buffer for the launcher and the grid.
  const scratch = document.createElement('canvas');
  scratch.width = 360;
  scratch.height = 640;
  function drawThumbnails(items, container) {
    const draw = cardRenderer(scratch, recap);
    for (const card of items) {
      draw(card);
      const target = container ? document.createElement('canvas') : card.button.querySelector('canvas');
      if (container) {
        target.width = 90;
        target.height = 160;
        container.append(target);
      }
      target.getContext('2d').drawImage(scratch, 0, 0, target.width, target.height);
    }
    scratch.getContext('2d').clearRect(0, 0, scratch.width, scratch.height);
  }
  function reset(next, story, original, canEdit) {
    job?.abort();
    if (preview.open) preview.close();
    if (gallery.open) gallery.close();
    downloads.clear();
    selected.clear();
    activities = visible = cards = [];
    current = active = null;
    recap = next;
    grid.replaceChildren();
    $('miniCards').replaceChildren();
    $('fullCard').width = $('fullCard').width;
    for (const id of ['cardTitle', 'cardNumber', 'galleryHint', 'gallerySummary', 'selection'])
      $(id).textContent = '';
    if (!story) {
      $('editSports').querySelector('span').textContent = 'Video activities';
      return;
    }
    period = story.period;
    cards = story.cards.map((card, index) => ({ ...card, index }));
    // The recap supplied to the player contains only selected sports. Extra
    // thumbnails use the unfiltered local recap, never its share payload.
    const included = new Map(cards.filter((c) => c.activity).map((c) => [c.activity, c]));
    if (original && original !== next) {
      for (const card of film(scratch, original).cards) {
        if (!card.activity || included.has(card.activity)) continue;
        const extra = { ...card, index: cards.length, original };
        included.set(card.activity, extra);
        cards.push(extra);
      }
    }
    activities = (original || next).d.sports.map((r) => included.get(r.name)).filter(Boolean);
    editable = canEdit && activities.length > 1;
    $('galleryModes').hidden = !editable;
    $('editSports').hidden = !editable;
    $('editSports').querySelector('span').textContent =
      'Video activities · ' + next.d.sports.length + '/' + activities.length;
    $('gallerySummary').textContent = 'Choose from ' + cards.length + ' cards to download';

    drawThumbnails(cards.slice(0, 3), $('miniCards'));
  }

  function setMode(video) {
    editing = video && editable;
    visible = editing ? activities : cards;
    picks = editing ? selected : downloads;
    $('photoMode').setAttribute('aria-pressed', !editing);
    $('videoMode').setAttribute('aria-pressed', editing);
    $('applySports').hidden = !editing;
    $('saveCards').hidden = editing;
    $('currentFrame').hidden = editing;
    $('galleryHint').textContent = editing
      ? 'Only selected sports count toward your video and shared totals.'
      : period + '  ·  ' + cards.length + ' cards  ·  1080 × 1920';
    gallery.style.setProperty(
      '--columns',
      editing && visible.length <= 5 ? visible.length : Math.min(5, Math.ceil(visible.length / 2)),
    );
    grid.replaceChildren();
    const fresh = [];
    for (const card of visible) {
      if (!card.tile) {
        const tile = $('galleryItem').content.firstElementChild.cloneNode(true);
        card.tile = tile;
        card.button = tile.querySelector('.pickCard');
        card.button.setAttribute('aria-label', 'Select ' + card.title);
        card.button.onclick = () => toggle(card);
        const expand = tile.querySelector('.enlarge');
        expand.querySelector('span').textContent = card.title;
        expand.setAttribute('aria-label', 'Preview ' + card.title);
        expand.onclick = () => show(card);
        fresh.push(card);
      }
      grid.append(card.tile);
    }
    if (fresh.length) drawThumbnails(fresh);
    grid.scrollTop = 0;
    update();
  }
  $('photoMode').onclick = () => setMode(false);
  $('videoMode').onclick = () => setMode(true);
  $('applySports').onclick = () => {
    if (!selected.size) return;
    const names = new Set([...selected].map((card) => card.activity));
    if (activities.every((card) => selected.has(card) === !card.original)) gallery.close();
    else onApply(names);
  };
  function open(frame, video = false) {
    current = { title: 'Current frame', frame };
    selected.clear();
    for (const card of activities) if (!card.original) selected.add(card);
    setMode(video);
    gallery.showModal();
  }
  return { reset, open };
}
