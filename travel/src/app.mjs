import { yearClock } from './cut.mjs';
import { sample, summarize, modes, fmt, pad } from './data.mjs';
import { loadPlanet, arc, pin, stars, circle, surface, ease, clamp } from './globe.mjs';
import { draw, chapters, length as reelDuration } from './film.mjs';
import { drawFull, loadCoast } from './detail.mjs';
import { sequence, filmDuration, localTrails, clock } from './sequence.mjs';
let length = filmDuration,
  full = true;
const $ = (q) => document.querySelector(q),
  $$ = (q) => [...document.querySelectorAll(q)];
const home = $('#home'),
  studio = $('#studio'),
  file = $('#file'),
  screen = $('#film');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
let paused = reduce,
  planet,
  rows = [],
  z,
  unit = 'km',
  years,
  selected = new Set(),
  excluded = new Set(),
  demo = false,
  skipped = 0;
const featured = new Set();
function frame(t) {
  (full ? drawFull : draw)(screen, planet, z, unit, t);
}
function goTo(t) {
  stop();
  time = t;
  paint();
  $('#player').scrollIntoView({ block: 'center' });
  play();
}
$('#chapter').onchange = () => goTo(Number($('#chapter').value) + 0.24);
$('#quality').onchange = () => {
  $('#large').hidden = $('#quality').value !== '4k';
};
$('#format').onchange = refresh;
$('#trails').onchange = refresh;

let playing = false,
  time = 0,
  begin = 0,
  reading = false,
  abort,
  saveURL;
function icon(btn, id, label) {
  btn.querySelector('use').setAttribute('href', '#' + id);
  btn.setAttribute('aria-label', label);
  btn.title = label;
}
function notice(s) {
  $('#message').textContent = s;
}
const fonts = Promise.all(
  ['700 140px Display', '500 28px Mono', '650 46px Sans'].map((x) =>
    document.fonts.load(x, 'Bengaluru Köln Malmö Łódź'),
  ),
);
const ready = Promise.all([loadPlanet(), fonts, loadCoast().catch(() => {})]).then(([p]) => {
  planet = p;
  hero();
});
ready.catch(() => notice('The globe could not load. Refresh this page to try again.'));
function hero() {
  const ctx = $('#planet').getContext('2d'),
    background = stars(1440, 1440, 2800);
  const sampleRows = sample().rows,
    legs = [0, 4, 5, 6].map((j) => sampleRows[j]);
  const stops = [
    [legs[0].from, -1, -1],
    [legs[0].to, 1, 1],
    [legs[1].to, -1, 1],
    [legs[1].from, 1, 1],
    [legs[2].to, 1, -1],
  ];
  let last = 0,
    t = 2.2,
    curr = -1;
  function render(now) {
    if (
      !home.hidden &&
      !document.hidden &&
      !document.querySelector('dialog[open]') &&
      (!paused || curr === -1)
    ) {
      const delta = Math.min(0.07, (now - last) / 1000);
      if (delta >= 0.032 || curr === -1) {
        t += paused ? 0 : delta;
        last = now;
        const idx = Math.floor(t / 8) % legs.length,
          f = (t % 8) / 8,
          leg = legs[idx];
        if (curr !== idx) {
          curr = idx;
          $('#from').textContent = leg.from.name;
          $('#to').textContent = leg.to.name;
          $('#range').textContent = fmt(leg.km) + ' km';
        }
        const cam = { x: 720, y: 716, r: 535, lat: 24, lon: planet.fast ? 54 + 6 * Math.sin(t * 0.195) : 54 };
        ctx.clearRect(0, 0, 1440, 1440);
        ctx.drawImage(background, 0, 0);
        ctx.save();
        ctx.translate(720, 716);
        ctx.strokeStyle = '#cbe0ff36';
        ctx.lineWidth = 1.4;
        ctx.setLineDash([2, 7]);
        circle(ctx, 0, 0, 584, '#cee6ff52', false);
        ctx.setLineDash([]);
        for (let j = 0; j < 120; j++) {
          const big = j % 10 === 0;
          ctx.beginPath();
          ctx.moveTo(0, 584);
          ctx.lineTo(0, 584 + (big ? 16 : 5));
          ctx.strokeStyle = big ? '#b6d1ff75' : '#b6d1ff38';
          ctx.stroke();
          ctx.rotate(Math.PI / 60);
        }
        ctx.restore();
        planet.draw(ctx, cam);
        for (const trip of legs)
          if (trip !== leg) arc(ctx, cam, trip.from.point, trip.to.point, 1, '#c2ff57', 2.9, 0, true, 0.73);
        arc(ctx, cam, leg.from.point, leg.to.point, 0.04 + 0.92 * f, '#c2ff57', 5.6, 76);
        for (const [stop, side, up] of stops) pin(ctx, cam, stop, side, up, 24, '#c2ff57', (t * 0.6) % 1);
      }
    }
    requestAnimationFrame(render);
  }
  const control = $('#rotate');
  function label() {
    icon(control, paused ? 'play' : 'pause', paused ? 'Animate globe' : 'Pause globe');
  }
  control.onclick = () => {
    paused = !paused;
    label();
  };
  label();
  requestAnimationFrame(render);
}
function stop() {
  playing = false;
  icon($('#toggle'), 'play', 'Play');
  $('#bigPlay').classList.remove('playing');
  $('#bigPlay').setAttribute('aria-label', 'Play film');
}
function paint() {
  frame(time);
  $('#scrub').value = String(time);
  $('#time').textContent = clock(time) + ' / ' + clock(length);
  const chapter = z.scenes.findLastIndex((x) => x.start <= time);
  if ($('#chapter').selectedIndex !== chapter) $('#chapter').selectedIndex = chapter;
}
function play() {
  if (time >= length - 1.06) time = 0;
  playing = true;
  begin = performance.now() - time * 1000;
  icon($('#toggle'), 'pause', 'Pause');
  $('#bigPlay').classList.add('playing');
  $('#bigPlay').setAttribute('aria-label', 'Pause film');
}
$('#toggle').onclick = $('#bigPlay').onclick = () => (playing ? stop() : play());
$('#scrub').oninput = (e) => {
  time = Number(e.target.value);
  begin = performance.now() - time * 1000;
  paint();
};
function expand(toggle) {
  $('#player').classList.toggle('expanded', toggle);
  $('#full').setAttribute('aria-label', toggle ? 'Exit expanded view' : 'Expand video');
}
$('#full').onclick = () => expand(!$('#player').classList.contains('expanded'));
addEventListener('keydown', (e) => {
  if (e.key === 'Escape') expand(false);
  if (e.code === 'Space' && e.target === document.body && !studio.hidden && !$('dialog[open]')) {
    e.preventDefault();
    $('#toggle').click();
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stop();
});
let lastFrame = 0;
function animate(now) {
  if (playing && now - lastFrame > 31) {
    lastFrame = now;
    time = clamp((now - begin) / (length * 1000)) * length;
    if (time >= length) {
      stop();
      time = length - 1.05;
    }
    paint();
  }
  requestAnimationFrame(animate);
}
requestAnimationFrame(animate);
function journeyYear() {
  return Number($('#year').value);
}
function poster(canvas, index) {
  draw(canvas, planet, z, unit, index * 6 + 4.75);
}
function saveAs(blob, name) {
  const url = URL.createObjectURL(blob),
    a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
function png(i) {
  const canvas = surface(1080, 1920);
  poster(canvas, i);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(Error('Could not save this card.'))), 'image/png'),
  );
}
function cardName(i) {
  return 'Travel ' + z.year + ' - ' + pad(i + 1) + '.png';
}
function gallery() {
  const list = $('#list');
  list.replaceChildren();
  for (const [i, chapter] of chapters(z).entries()) {
    const article = document.createElement('article'),
      jump = document.createElement('button'),
      thumb = surface(270, 480),
      title = document.createElement('div'),
      save = document.createElement('button');
    poster(thumb, i);
    jump.append(thumb);
    jump.setAttribute('aria-label', 'Play ' + chapter.name);
    jump.onclick = () => {
      const target = z.scenes.find((s) =>
        chapter.r
          ? s.r?.id === chapter.r.id || s.legs?.some((l) => l.id === chapter.r.id)
          : s.type === chapter.type,
      );
      const highlight =
        chapter.type === 'months' &&
        z.scenes.find((s) => s.legs?.some((l) => +l.day.slice(0, 2) === z.peak + 1));
      goTo(target ? target.start + 0.35 : highlight ? highlight.start + 0.4 : z.scenes.at(-1).start + 4.7);
    };
    title.className = 'label';
    title.textContent = chapter.name;
    title.title = chapter.name;
    save.className = 'save';
    save.innerHTML = '<svg><use href="#save"/></svg>Save PNG';
    save.setAttribute('aria-label', 'Save ' + chapter.name + ' PNG');
    save.onclick = async () => {
      stop();
      try {
        saveAs(await png(i), cardName(i));
      } catch {
        alert('The card could not be saved. Try a desktop browser.');
      }
    };
    article.append(jump, title, save);
    list.append(article);
  }
}
$('#gallery').onclick = () => {
  stop();
  $('#cards').scrollIntoView({ behavior: reduce ? 'instant' : 'smooth' });
};
function refresh() {
  stop();
  unit = $('#unit').value;
  const year = journeyYear(),
    available = summarize(rows, year, selected, false, excluded, featured);
  const place = $('#places');
  place.disabled = !available.choices.length;
  $('#review').disabled = place.disabled || !place.checked;
  z = place.checked ? available : summarize(rows, year, selected, true);
  full = $('#format').value === 'full';
  length = full ? filmDuration : reelDuration;
  $('#quality').disabled = !full;
  if (!full) $('#quality').value = 'hd';
  $('#quality').onchange();
  $('#scrub').max = length;
  studio.classList.toggle('wide', full);
  if (screen.width !== (full ? 1280 : 720)) {
    screen.width = full ? 1280 : 720;
    screen.height = full ? 720 : 1280;
  }
  const cities = full ? localTrails(rows, z, selected) : [];
  const paths = new Map();
  if (full)
    for (const row of rows) {
      if (row.year !== year || !row.trail || !row.from || !selected.has(row.mode)) continue;
      const match = z.journeys.find(
        (r) => r.from === row.from && r.to === row.to && r.km === row.km && r.day === row.day,
      );
      if (match) {
        paths.set(match.index, row.trail);
      }
    }
  $('#trailRow').hidden = !full || (!cities.length && !paths.size);
  if ($('#trails').checked && !$('#trailRow').hidden) {
    z.cities = cities;
    z.paths = paths;
  }
  z.scenes = full ? sequence(z) : chapters(z).map((item, i) => ({ ...item, start: i * 6 }));
  if (full) z.clock = yearClock(z);
  $('#chapter').replaceChildren(
    ...z.scenes.map((scene) => new Option(clock(scene.start) + '   ' + scene.name, scene.start)),
  );
  const n = Object.keys(z.days).length;
  $('#meta').textContent =
    fmt(z.total, unit) +
    ' ' +
    unit +
    ' · ' +
    fmt(z.count) +
    ' activities · ' +
    n +
    (n === 1 ? ' day' : ' days');
  $('#caution').textContent =
    (z.routes.length
      ? z.cities
        ? 'Trails use rounded GPS samples and can reveal local routines. Check before sharing.'
        : 'City labels are approximate. Check your routes before sharing.'
      : 'Your cards and film show totals and dates without city routes.') +
    (skipped ? ' Skipped ' + fmt(skipped) + ' incomplete activities in this file.' : '');
  for (const btn of $$('#modes button')) {
    const on = selected.has(btn.dataset.key);
    btn.setAttribute('aria-pressed', String(on));
    btn.disabled = on && selected.size === 1;
  }
  time = 0;
  gallery();
  frame(full ? 5.82 : 3.75);
  $('#scrub').value = 0;
  $('#time').textContent = '0:00 / ' + clock(length);
}
function changeYear() {
  const groups = summarize(rows, journeyYear()).groups;
  selected = new Set(groups.map((g) => g.key));
  excluded.clear();
  featured.clear();
  $('#modes').replaceChildren();
  for (const { key } of groups) {
    const btn = document.createElement('button');
    btn.textContent = modes[key][0];
    btn.dataset.key = key;
    btn.style.setProperty('--color', modes[key][1]);
    btn.onclick = () => {
      if (selected.has(key)) selected.delete(key);
      else selected.add(key);
      refresh();
    };
    $('#modes').append(btn);
  }
  refresh();
}
$('#year').onchange = () => {
  changeYear();
};
$('#unit').onchange = $('#places').onchange = refresh;
$('#review').onclick = () => {
  stop();
  const pairs = $('#pairs');
  pairs.replaceChildren();
  for (const route of z.choices) {
    const item = document.createElement('label'),
      check = document.createElement('input'),
      text = document.createElement('span');
    check.type = 'checkbox';
    check.checked = !excluded.has(route.id);
    check.value = route.id;
    text.textContent = fmt(route.km, unit) + ' ' + unit;
    const row = document.createElement('div'),
      star = document.createElement('button');
    const mode = document.createElement('small');
    mode.textContent = modes[route.mode][0];
    mode.style.color = modes[route.mode][1];
    const info = document.createElement('div');
    info.append(mode, document.createTextNode(route.from.name + ' → ' + route.to.name));
    item.replaceChildren(check, info, text);
    star.setAttribute('aria-label', 'Feature ' + route.from.name + ' to ' + route.to.name);
    star.textContent = '★';
    star.setAttribute('aria-pressed', String(featured.has(route.id)));
    star.onclick = () => {
      const on = star.getAttribute('aria-pressed') === 'true';
      star.setAttribute('aria-pressed', String(!on));
      if (!on) check.checked = true;
      updateStars();
    };
    check.onchange = () => {
      if (!check.checked) star.setAttribute('aria-pressed', 'false');
      updateStars();
    };
    row.append(item, star);
    pairs.append(row);
  }
  function updateStars() {
    const atLimit = $$('#pairs button[aria-pressed=true]').length >= 3;
    for (const btn of $$('#pairs button'))
      btn.disabled = atLimit && btn.getAttribute('aria-pressed') === 'false';
  }
  updateStars();
  $('#routes').showModal();
  pairs.scrollTop = 0;
};
$('#apply').onclick = () => {
  for (const input of $$('#pairs input')) {
    if (input.checked) excluded.delete(input.value);
    else excluded.add(input.value);
    if (input.closest('label').nextElementSibling.getAttribute('aria-pressed') === 'true')
      featured.add(input.value);
    else featured.delete(input.value);
  }
  $('#routes').close();
  $('#pairs').replaceChildren();
  refresh();
};
function load(result, isDemo) {
  demo = isDemo;
  rows = result.rows;
  skipped = result.skipped;
  years = [...new Set(rows.map((r) => r.year))].sort((a, b) => b - a);
  $('#year').replaceChildren(...years.map((n) => new Option(n, n)));
  $('#badge').textContent = demo ? 'Fictional sample' : 'Google Maps Timeline';
  $('#headline').textContent = demo ? 'Sample recap' : 'Your travel recap';
  $('#swap').textContent = demo ? 'Choose your Timeline JSON →' : 'Use a different Timeline →';
  $('#places').checked = true;
  $('#format').value = 'full';
  $('#quality').value = 'hd';
  $('#trails').checked = isDemo;
  $('#unit').value = 'km';
  home.hidden = true;
  studio.hidden = false;
  changeYear();
  window.scrollTo(0, 0);
  if (demo) {
    time = 0;
    paint();
    play();
  }
}
function homePage() {
  stop();
  expand(false);
  rows = [];
  z = null;
  years = [];
  excluded.clear();
  featured.clear();
  selected.clear();
  for (const id of ['#year', '#pairs', '#list', '#meta', '#modes', '#caution', '#chapter'])
    $(id).replaceChildren();
  screen.width = screen.width;
  studio.hidden = true;
  home.hidden = false;
  notice('');
  window.scrollTo(0, 0);
}
$('#back').onclick = () => {
  homePage();
  $('#home .choose').focus({ preventScroll: true });
};
const switcher = $('.switcher');
function closeOutside(e) {
  if (!switcher.contains(e.target)) switcher.open = false;
}
document.addEventListener('pointerdown', closeOutside);
document.addEventListener('focusin', closeOutside);
switcher.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape' || !switcher.open) return;
  switcher.open = false;
  switcher.querySelector('summary').focus();
});
function busy(value) {
  reading = value;
  for (const btn of $$('.choose,#demo')) btn.disabled = value;
}
$('#demo').onclick = async () => {
  busy(true);
  notice('Preparing your sample…');
  try {
    await ready;
    await planet.prepare();
    load(sample(), true);
  } catch {
    notice('Unable to prepare the sample. Reload and try again.');
  } finally {
    busy(false);
  }
};
function read(source) {
  return new Promise((resolve, reject) => {
    const worker = new Worker('./read.js', { type: 'module' });
    worker.onmessage = ({ data }) => {
      worker.terminate();
      data.error ? reject(Error(data.error)) : resolve(data);
    };
    worker.onerror = () => {
      worker.terminate();
      reject(Error('The file could not be read. Try a desktop browser.'));
    };
    worker.postMessage(source);
  });
}
async function openFile(f) {
  if (reading || !f) return;
  homePage();
  busy(true);
  notice('Reading your Timeline on this device…');
  try {
    if (!/\.json$/i.test(f.name) && f.type !== 'application/json')
      throw Error('Choose a Timeline JSON file. Extract it first if it is inside a ZIP.');
    if (f.size > 300 * 1024 * 1024) throw Error('This file exceeds 300 MB. Try a smaller Timeline export.');
    const [result] = await Promise.all([read(f), ready.then(() => planet.prepare())]);
    load(result, false);
  } catch (e) {
    notice(e.message || 'Could not read this file. Try another Timeline JSON.');
  } finally {
    busy(false);
  }
}
for (const b of $$('.choose'))
  b.onclick = () => {
    $('dialog[open]')?.close();
    stop();
    file.click();
  };
file.onchange = () => {
  const f = file.files[0];
  file.value = '';
  openFile(f);
};
for (const b of $$('[data-open]'))
  b.onclick = () => {
    stop();
    $('dialog[open]')?.close();
    $('#' + b.dataset.open).showModal();
  };
for (const b of $$('.close')) b.onclick = () => b.closest('dialog').close();
for (const dialog of $$('dialog:not(#saving)')) {
  dialog.addEventListener('click', (e) => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      dialog.close();
  });
}
let dragCount = 0;
document.addEventListener('dragover', (e) => e.preventDefault());
document.addEventListener('dragenter', (e) => {
  if (!e.dataTransfer.types.includes('Files') || $('dialog[open]') || reading) return;
  e.preventDefault();
  dragCount++;
  $('#drop').hidden = false;
});
document.addEventListener('dragleave', () => {
  dragCount = Math.max(0, dragCount - 1);
  if (!dragCount) $('#drop').hidden = true;
});
document.addEventListener('drop', (e) => {
  e.preventDefault();
  dragCount = 0;
  $('#drop').hidden = true;
  if ($('dialog[open]') || reading) return;
  if (e.dataTransfer.files.length > 1) {
    homePage();
    notice('Choose one file at a time. Each Timeline gets its own recap.');
    return;
  }
  openFile(e.dataTransfer.files[0]);
});
const dialog = $('#saving'),
  status = $('#status'),
  get = $('#get'),
  progress = $('progress');
function clearSave() {
  if (saveURL) URL.revokeObjectURL(saveURL);
  get.removeAttribute('href');
  get.hidden = true;
  saveURL = null;
}
async function exportMedia(video) {
  let saved;
  const format = full ? ($('#quality').value === '4k' ? '4k' : 'full') : 'reel';
  stop();
  clearSave();
  $('#saveTitle').textContent = video ? 'Creating your film' : 'Preparing story cards';
  $('#cancel').textContent = 'Cancel';
  progress.hidden = false;
  progress.value = 0;
  status.textContent = 'Keep this tab open while the browser works.';
  abort = new AbortController();
  const signal = abort.signal;
  dialog.showModal();
  try {
    if (video) {
      const { encode } = await import('./video.mjs');
      saved = await encode(
        planet,
        z,
        unit,
        (p, w, h) => {
          progress.value = p;
          status.textContent = Math.floor(p * 100) + '% · ' + w + ' × ' + h + ' · Keep this tab open.';
        },
        signal,
        format,
      );
    } else {
      const { zipSync } = await import('fflate'),
        files = {};
      for (let j = 0; j < 7; j++) {
        signal.throwIfAborted();
        files[cardName(j)] = new Uint8Array(await (await png(j)).arrayBuffer());
        progress.value = (j + 1) / 7;
      }
      saved = new File([zipSync(files, { level: 0 })], 'Travel ' + z.year + ' cards.zip', {
        type: 'application/zip',
      });
    }
    signal.throwIfAborted();
    saveURL = URL.createObjectURL(saved);
    get.href = saveURL;
    get.download = saved.name;
    get.hidden = false;
    get.textContent = video ? 'Save MP4' : 'Save ZIP';
    $('#saveTitle').textContent = video ? 'Your film is ready' : 'Seven cards ready';
    status.textContent =
      (saved.size / 1e6).toFixed(1) +
      ' MB · ' +
      (video ? length + ' seconds' : 'Full-size PNGs') +
      ' · Created on this device';
  } catch (e) {
    if (signal.aborted) {
      clearSave();
      dialog.close();
    } else {
      $('#saveTitle').textContent = 'Export unavailable';
      status.textContent =
        format === '4k'
          ? '4K is unavailable on this device. Set MP4 quality to Full HD and try again.'
          : e.message?.startsWith('MP4 needs')
            ? e.message
            : 'Try again in a recent desktop browser. You can also save individual PNGs.';
    }
  } finally {
    progress.hidden = true;
    abort = null;
    $('#cancel').textContent = 'Close';
  }
}
$('#download').onclick = () => exportMedia(true);
$('#zip').onclick = () => exportMedia(false);
$('#cancel').onclick = () => {
  if (abort) abort.abort();
  else dialog.close();
};
dialog.oncancel = (e) => {
  if (abort) {
    e.preventDefault();
    abort.abort();
  }
};
dialog.onclose = clearSave;
