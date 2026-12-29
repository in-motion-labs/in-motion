import { initDialogs } from './dialogs.mjs';
import { count, initMetrics } from './metrics.mjs';
import {
  readCSV,
  periods,
  defaultEnd,
  summarize,
  selectSports,
  places,
  cityIndex,
  sample,
  pack,
  encode,
  decode,
} from './data.mjs';
import { shorten, expand } from './short.mjs';
import { PreviewMusic } from './soundtrack.mjs';
import { createGallery } from './gallery.mjs';
import { ready, film, poster } from './visual.mjs';
const $ = (id) => document.getElementById(id);
const click = (id, act) => $(id).addEventListener('click', act);
let noticeTimer;
function notice(text) {
  $('notice').textContent = text;
  $('notice').hidden = false;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => ($('notice').hidden = true), 7400);
}
initDialogs();
const switcher = document.querySelector('.switcher');
if (switcher) {
  const outside = (e) => {
    if (!switcher.contains(e.target)) switcher.open = false;
  };
  document.addEventListener('pointerdown', outside);
  document.addEventListener('focusin', outside);
  switcher.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !switcher.open) return;
    switcher.open = false;
    switcher.querySelector('summary').focus();
  });
}
click('showExport', () => $('helpDialog').close());
// The entry is set by the build, never a URL parameter or a filename.
const archive = document.body.dataset.source === 'strava'
  ? (await import('./strava.mjs')).createImport({ notice, confirm: openStudio, reset: resetStudio })
  : null;
const rowsDemo = archive ? archive.sampleRows(sample()) : sample(),
  music = __SOUNDTRACK__ ? new PreviewMusic() : null;
if (!__SOUNDTRACK__) {
  $('music').checked = false;
  $('music').closest('label').hidden = true;
}

let rows,
  options,
  recap,
  original,
  story,
  shared = false,
  isDemo = false,
  duplicates = 0;
let pos = 0,
  playback,
  raf,
  downloadURL,
  file,
  controller,
  version = 0;
const gallery = createGallery(applySports);
for (const id of ['openGallery', 'editSports'])
  click(id, () => {
    pause();
    count('gallery');
    gallery.open(Math.min(pos * 30, story.frames - 1), id === 'editSports');
  });
function pause() {
  playback?.abort();
  playback = null;
  cancelAnimationFrame(raf);
  music?.pause();
  if (story) showTime();
  $('toggle').setAttribute('aria-label', 'Play');
  $('toggle').querySelector('use').setAttribute('href', '#play');
}
function frame(t) {
  pos = Math.max(0, Math.min(story.length, t));
  story.draw(Math.min(story.frames - 1, pos * 30));
  $('seek').value = pos;
  showTime();
}
function showTime() {
  $('time').textContent = Math.floor(pos) + ' / ' + story.length + 's';
}
const musicWarning = 'Music couldn’t load. Playing silently. Pause and play to retry.';
async function play() {
  if (playback || !story) return;
  if (pos >= story.length - 0.05) frame(0);
  count('play');
  playback = new AbortController();
  const { signal } = playback;
  $('toggle').setAttribute('aria-label', 'Pause');
  $('toggle').querySelector('use').setAttribute('href', '#pause');
  let time;
  if (music && $('music').checked) {
    if ($('notice').textContent === musicWarning) $('notice').hidden = true;
    $('time').textContent = 'Loading…';
    try {
      time = await music.play(story.length, pos, signal);
    } catch {
      if (signal.aborted) return;
      notice(musicWarning);
    }
    if (signal.aborted) return;
  }
  if (!time) {
    const started = performance.now() / 1000 - pos;
    time = () => performance.now() / 1000 - started;
  }
  function tick() {
    if (signal.aborted) return;
    frame(time());
    if (pos >= story.length) {
      count('finish');
      return pause();
    }
    raf = requestAnimationFrame(tick);
  }
  tick();
}
for (const k of ['toggle', 'screen']) click(k, () => (playback ? pause() : play()));
$('seek').oninput = (e) => {
  pause();
  frame(+e.target.value);
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});
function clearExport() {
  if (downloadURL) URL.revokeObjectURL(downloadURL);
  downloadURL = null;
  file = null;
  $('save').removeAttribute('href');
  $('saved').hidden = true;
  $('download').textContent = 'Create MP4';
  $('download').hidden = false;
}
$('music').onchange = () => {
  clearExport();
  if (playback) {
    pause();
    play();
  }
};
function resetCities() {
  $('find').hidden = !!archive || !recap.outdoor;
  $('find').disabled = false;
  $('places').replaceChildren();
}
const swimFields = { pool: 'pool', open: 'openWater' };
for (const id of Object.values(swimFields)) {
  const select = $(id);
  for (const [unit, label] of Object.entries({
    auto: 'Auto',
    m: 'Metres',
    yd: 'Yards',
    km: 'Kilometres',
    mi: 'Miles',
  }))
    select.add(new Option(label, unit));
  select.onchange = () => updatePeriod();
}
const metres = (km) => Math.round(km * 1000).toLocaleString('en-US') + ' m';
function showSwimUnits(info) {
  $('swims').hidden = !info?.pool && !info?.open;
  for (const [kind, id] of Object.entries(swimFields)) {
    const entry = info?.[kind];
    $(kind + 'Field').hidden = !entry;
    if (!entry) continue;
    const select = $(id);
    select.disabled = !entry.assumed.size;
    if (select.disabled) select.value = 'auto';
    select.options[0].textContent = select.disabled
      ? 'CSV units'
      : select.value === 'auto'
        ? 'Auto (' + Array.from(entry.assumed).join(' + ') + ')'
        : 'Auto';
    $(kind + 'Info').textContent = metres(entry.km) + ' total';
  }
}
function showLeaders(profile) {
  $('ranking').hidden = !profile;
  $('leaders').replaceChildren(
    ...(profile?.leaders || []).map(({ name, count }) => {
      const li = document.createElement('li'),
        n = document.createElement('b');
      n.textContent = count;
      li.append(name, n);
      return li;
    }),
  );
}
function activityStat(d) {
  const lead = d.profile?.leaders[0];
  if (!lead) {
    if (d.sports.some((x) => x.name === 'Running')) return [d.distance.toFixed(1), 'km running'];
    return [Math.round(d.seconds / 3600) + ' h', 'training'];
  }
  const label = lead.name.toLowerCase();
  if (lead.metric === 'km')
    return [lead.name === 'Swimming' ? metres(lead.km) : lead.km.toFixed(1) + ' km', label];
  if (lead.metric === 'count')
    return [d.profile.weeks, d.profile.weeks === 1 ? 'active week' : 'active weeks'];
  if (lead.seconds < 60) return [Math.round(lead.seconds) + ' sec', label];
  return [
    lead.seconds >= 3600 ? (lead.seconds / 3600).toFixed(1) + ' h' : Math.round(lead.seconds / 60) + ' min',
    label,
  ];
}
function present(next, autoplay = false, base = next) {
  // Both the filtered video and the original gallery use the same source label.
  if (archive) {
    next.archive = true;
    base.archive = true;
  }
  const nextStory = film($('screen'), next);
  version++;
  pause();
  clearExport();
  recap = next;
  story = nextStory;
  original = base;
  gallery.reset(recap, story, original, !shared);

  const d = recap.d;
  $('home').hidden = true;
  $('studio').hidden = false;
  $('options').hidden = shared || isDemo;
  $('headline').textContent = shared
    ? 'Shared recap'
    : isDemo
      ? 'Sample story'
      : story.period + ' in motion';
  $('back').textContent = isDemo || shared ? '←  Make your own' : '←  Choose another CSV';
  const range = story.period;
  $('meta').textContent = [
    isDemo
      ? 'Example activities'
      : shared
        ? range
        : (recap.history
            ? recap.history.annual.reduce((n, a) => n + a.workouts, 0)
            : (d.profile?.years?.reduce((n, a) => n + a[0], 0) ?? d.count)
          ).toLocaleString('en-US') +
          (recap.history || d.profile?.years || d.count !== 1 ? ' activities' : ' activity'),
    story.length + 's video',
    '9:16',
    duplicates ? duplicates + (duplicates === 1 ? ' duplicate skipped' : ' duplicates skipped') : '',
  ]
    .filter(Boolean)
    .join('  ·  ');
  $('seek').max = story.length;
  showLeaders(d.profile);
  showSwimUnits(recap.swimInfo);
  const stats = [
    [d.days, d.days === 1 ? 'active day' : 'active days'],
    [d.count, d.count === 1 ? 'workout' : 'workouts'],
    activityStat(d),
  ];
  $('stats').replaceChildren(
    ...stats.map(([value, label]) => {
      const div = document.createElement('div'),
        b = document.createElement('b');
      b.textContent = value;
      div.append(b, (recap.history || d.profile?.years ? d.year + ' ' : '') + label);
      return div;
    }),
  );
  frame(autoplay ? 0 : 2);
  if (autoplay) play();
}
const sportNames = (summary) => new Set(summary.d.sports.map((s) => s.name));
const swimSettings = () => ({ pool: $('pool').value, open: $('openWater').value });
function displaySelection(base, selected) {
  let next = selectSports(rows, base, selected, isDemo ? 'km' : $('unit').value, swimSettings());
  const comparison = (r) => r.history?.annual.length || r.d.profile?.years?.length || 1;
  if (comparison(next) !== comparison(base)) {
    // Keep the controls, preview and share payload on the same valid period.
    $('period').value = '1';
    base = summarize(rows, base.through, 1, $('unit').value, swimSettings());
    notice('Some comparison years have no matching activities. Showing ' + next.d.year + ' only.');
  }
  if (!next.outdoor && base.locations) base = { ...base, locations: null };
  present(next, false, base);
}
function applySports(names) {
  const reset = !names.has('Running') || !recap.outdoor;
  displaySelection(original, names);
  count('edit');
  if (reset || !recap.locations) resetCities();
}
function updatePeriod(changed = false) {
  const year = Number($('year').value),
    date = $('cutoff');
  if (changed) {
    const choices = options.filter((x) => x.year === year).reverse();
    $('period').replaceChildren(
      ...choices.map((x) => new Option(x.span === 1 ? 'Just ' + year : x.label, x.span)),
    );
    $('comparison').hidden = choices.length === 1;
  }
  const span = Number($('period').value);

  date.min = year + '-01-01';
  date.max = year + '-12-31';
  if (changed) {
    date.value = defaultEnd(rows, year);
    // A chosen zone can be a day ahead of the device that opened the file.
    if (archive) {
      const latest = rows.findLast((r) => r.day.startsWith(year + '-'));
      if (latest && latest.day > date.value) date.value = latest.day;
    }
  }
  try {
    const next = summarize(rows, date.value, span, $('unit').value, swimSettings());
    $('notice').hidden = true;
    if (!changed && original && recap.d.sports.length < original.d.sports.length) {
      const names = sportNames(recap);
      const active = new Set([...sportNames(next)].filter((name) => names.has(name)));
      if (!active.size)
        throw Error('No selected activities before this date. Choose a later cutoff or add another sport.');
      displaySelection(next, active);
    } else present(next);
    resetCities();
  } catch (e) {
    if (!recap) throw e;
    notice(e.message);
    date.value = recap.through;
    $('year').value = recap.d.year;
    $('period').value = recap.history?.annual.length || recap.d.profile?.years?.length || 1;
  }
}
$('year').onchange = () => updatePeriod(true);
$('period').onchange = () => updatePeriod();
$('unit').onchange = () => updatePeriod();
$('cutoff').onchange = () => updatePeriod();
function openStudio(data) {
  shared = isDemo = false;
  rows = data.rows;
  duplicates = data.duplicates;
  options = periods(rows);
  const years = options.filter((x) => x.span === 1).map((x) => x.year);
  $('year').replaceChildren(...years.map((y) => new Option(String(y), y)));
  $('year').value = years.includes(2026) ? 2026 : years[0];
  $('unit').value = 'km';
  for (const id of Object.values(swimFields)) $(id).value = 'auto';
  $('custom').open = false;
  updatePeriod(true);
  window.scrollTo(0, 0);
}
async function openFile(f) {
  if (!f || $('choose').disabled || $('home').hidden) return;
  $('notice').hidden = true;
  $('choose').disabled = $('demo').disabled = true;
  try {
    if (archive) {
      await archive.load(f);
      count('import');
      return;
    }
    if (!/\.csv$/i.test(f.name) || f.size > 12 * 1024 * 1024)
      throw Error('Choose a Garmin Activities CSV under 12 MB.');
    const data = readCSV(await f.text());
    await ready;
    openStudio(data);
    count('import');
    if (rows.length === 20)
      notice(
        'Only 20 activities loaded. Scroll to the end of All Activities before exporting for a longer story.',
      );
  } catch (e) {
    count('import_error');
    notice(e.message);
  } finally {
    $('choose').disabled = $('demo').disabled = false;
    $('file').value = '';
  }
}
click('drop', (e) => {
  if (!$('choose').disabled && e.target !== $('file')) $('file').click();
});
$('file').onchange = (e) => openFile(e.target.files[0]);
for (const name of ['dragover', 'drop', 'dragleave'])
  $('drop').addEventListener(name, (e) => {
    e.preventDefault();
    $('drop').classList.toggle('over', name === 'dragover');
    if (name === 'drop') openFile(e.dataTransfer.files[0]);
  });
click('demo', async () => {
  await ready;
  count('sample');
  isDemo = true;
  rows = rowsDemo;
  present(summarize(rows, '2026-12-31', 1, 'km'), true);
  window.scrollTo(0, 0);
});
click('back', () => resetStudio());
function resetStudio(keepReview = false) {
  if (!keepReview) archive?.clear();
  // Clear the previous recap locally. Returning to the picker should work
  // even if the connection drops after the page and fonts have loaded.
  version++;
  cancelExport();
  pause();
  clearExport();
  gallery.reset();
  rows = options = original = recap = story = null;
  duplicates = pos = 0;
  shared = isDemo = false;
  music?.reset();
  $('music').checked = __SOUNDTRACK__;
  $('studio').hidden = true;
  $('home').hidden = false;
  $('notice').hidden = true;
  $('screen').width = $('screen').width;
  for (const id of [
    'stats',
    'leaders',
    'places',
    'year',
    'period',
    'meta',
    'headline',
    'poolInfo',
    'openInfo',
    'time',
    'status',
    'notice',
  ])
    $(id).replaceChildren();
  currentLink = null;
  if (!archive) {
    $('sharing').replaceChildren();
    $('url').value = '';
  }
  $('cutoff').value = '';
  $('cutoff').removeAttribute('min');
  $('cutoff').removeAttribute('max');
  $('save').removeAttribute('download');
  window.history.replaceState(null, '', location.pathname);
  window.scrollTo(0, 0);
  if (!keepReview) $('choose').focus({ preventScroll: true });
}
let directory;
click('find', async () => {
  const v = version;
  $('find').disabled = true;
  try {
    if (!directory) {
      const response = await fetch('cities.txt.gz');
      if (!response.ok) throw Error();
      const file = await response.blob();
      const gzipped = new Uint8Array(await file.slice(0, 2).arrayBuffer())[0] === 31;
      const text = gzipped
        ? await new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).text()
        : await file.text();
      directory = cityIndex(text);
    }
    if (version !== v) return;
    const cities = places(rows, recap, directory);
    const box = $('places');
    const p = document.createElement('p');
    p.textContent = cities.length
      ? 'From run titles, without GPS. Check the names and inferred countries. Pick up to ten to include in your story.'
      : 'No recognised places in the outdoor run titles.';
    box.append(p);
    $('find').hidden = true;
    const inputs = [];
    function set() {
      const selected = cities.filter((c, i) => inputs[i].checked);
      inputs.forEach((input) => (input.disabled = !input.checked && selected.length >= 10));
      const locations = selected.length
        ? { through: recap.through, outdoor: recap.outdoor, places: selected }
        : null;
      present({ ...recap, locations }, false, { ...original, locations });
      if (locations) frame(story.cards.find((card) => card.title === 'Running cities').frame / 30);
    }
    for (const city of cities) {
      const label = document.createElement('label'),
        input = document.createElement('input');
      input.type = 'checkbox';
      label.append(input, city.name + ' · ' + city.country + ' (' + city.runs + ')');
      inputs.push(input);
      input.onchange = set;
      box.append(label);
    }
    if (cities.length > 1) {
      const button = document.createElement('button');
      button.textContent = 'Toggle top ' + Math.min(10, cities.length);
      button.onclick = () => {
        const state = inputs.some((x, i) => i < 10 && !x.checked);
        inputs.forEach((x, i) => (x.checked = i < 10 && state));
        set();
      };
      box.append(button);
    }
  } catch (e) {
    if (v === version) notice('Could not read the place list. Try again or continue without places.');
  } finally {
    if (v === version) $('find').disabled = false;
  }
});
// Keep at most one pair of links in memory. An unchanged recap reuses its
// short link, including when the recipient shares it again.
let currentLink, pendingLink;
function showLink() {
  const { full, short, useShort } = currentLink;
  $('url').value = location.origin + location.pathname + (useShort ? short.hash : full);
  $('url').classList.toggle('compact', useShort);
  $('url').rows = useShort ? 3 : 1;
  $('url').scrollLeft = 0;
  $('linkType').textContent = useShort ? 'Short link' : 'Full link';
  $('shorten').textContent = useShort ? 'Use full link' : short ? 'Use short link' : 'Create short link';
  $('linkInfo').textContent = useShort
    ? 'Expires ' +
      new Date(short.expires).toLocaleDateString(undefined, { dateStyle: 'long' }) +
      '. The key to your encrypted recap is in this link.'
    : short
      ? 'The full link contains your summary and has no expiry.'
      : 'Full links never expire. Creating a short link stores an encrypted summary on Cloudflare for 30 days.';
  $('linkError').hidden = true;
  $('copy').textContent = 'Copy link';
}
function linkBusy(busy) {
  for (const id of ['shorten', 'copy', 'send']) $(id).disabled = busy;
}
if (!archive) {
  $('shareDialog').addEventListener('close', () => {
    pendingLink?.abort();
    pendingLink = null;
    linkBusy(false);
  });
  click('shorten', async () => {
    const link = currentLink;
    if (link.short) {
      link.useShort = !link.useShort;
      showLink();
      return;
    }
    const job = new AbortController();
    pendingLink = job;
    const timer = setTimeout(() => job.abort(), 15000);
    linkBusy(true);
    $('shorten').textContent = 'Creating…';
    $('linkInfo').textContent = 'Encrypting and saving the summary…';
    $('linkError').hidden = true;
    try {
      const short = await shorten(link.full, job.signal);
      if (job.signal.aborted || pendingLink !== job) return;
      count('short_create');
      link.short = short;
      link.useShort = true;
      showLink();
    } catch (error) {
      if (pendingLink !== job) return;
      showLink();
      $('linkError').textContent =
        error.message === 'limited'
          ? 'Please wait a minute before trying again. You can copy the full link now.'
          : 'Couldn’t create a short link. Try again or copy the full link.';
      $('linkError').hidden = false;
    } finally {
      clearTimeout(timer);
      if (pendingLink === job) {
        pendingLink = null;
        linkBusy(false);
      }
    }
  });
  click('share', async () => {
    pause();
    const v = version;
    try {
      const full = await encode(pack(recap, $('music').checked));
      if (v !== version) return;
      if (currentLink?.full !== full || currentLink.short?.expires <= Date.now())
        currentLink = { full, useShort: false };
      const placeCount = recap.locations?.places.length ?? 0;
      $('sharing').textContent =
        'Includes totals, monthly activity and summaries for ' +
        recap.d.sports.length +
        (recap.d.sports.length === 1 ? ' sport' : ' sports') +
        (recap.history
          ? ', first workout date and progress comparisons'
          : recap.d.profile
            ? ', weekly totals, highlights and streaks' +
              (recap.d.profile.years ? ', with yearly comparisons' : '')
            : ', longest run and streak details when present') +
        (placeCount
          ? ', plus ' + placeCount + (placeCount === 1 ? ' selected place' : ' selected places')
          : '') +
        '. Your CSV and daily log stay here.';
      $('send').hidden = !navigator.share;
      showLink();
      $('shareDialog').showModal();
      count('share_open');
    } catch {
      if (v === version) notice('Could not create this link. Try a smaller date range or save the video.');
    }
  });
  click('copy', async () => {
    try {
      await navigator.clipboard.writeText($('url').value);
      count('copy');
      $('copy').textContent = 'Copied!';
    } catch {
      $('url').select();
      $('copy').textContent = 'Select & copy';
    }
  });
  click('send', () =>
    navigator
      .share({ title: 'My year in motion', url: $('url').value })
      .then(() => count('send_link'))
      .catch(() => {}),
  );
}
click('native', () =>
  navigator
    .share({ files: [file], title: 'My year in motion' })
    .then(() => count('send_video'))
    .catch(() => {}),
);
function busy(on) {
  $('rendering').hidden = !on;
  $('options').inert = on;
  $('music').disabled = on;
  $('download').disabled = on;
  $('openGallery').disabled = on;
  $('editSports').disabled = on;
  $('download').textContent = on ? 'Rendering…' : 'Create MP4';
}
function cancelExport() {
  if (!controller) return;
  count('cancel');
  controller.abort();
  controller = null;
  busy(false);
}
click('cancel', cancelExport);
click('save', () => count('download'));
click('download', async () => {
  if (controller) return;
  pause();
  clearExport();
  // A pending import cannot be cancelled. Let the user start over immediately
  // and keep a cancelled export from updating the next one's UI or file.
  const job = new AbortController();
  controller = job;
  count('render');
  busy(true);
  $('status').textContent = 'Preparing video on your device…';
  $('rendering').querySelector('progress').value = 0;
  try {
    const { renderMP4 } = await import('./video.mjs');
    job.signal.throwIfAborted();
    const result = await renderMP4(
      recap,
      $('music').checked,
      (p, w) => {
        if (job.signal.aborted) return;
        $('rendering').querySelector('progress').value = p;
        $('status').textContent = Math.floor(100 * p) + '% · ' + w + 'p · Keep this tab open';
      },
      job.signal,
    );
    job.signal.throwIfAborted();
    file = result;
    downloadURL = URL.createObjectURL(file);
    $('save').href = downloadURL;
    $('save').download = file.name;
    count('ready');
    $('saved').hidden = false;
    $('download').hidden = true;
    $('native').hidden = !navigator.share || !navigator.canShare?.({ files: [file] });
  } catch (e) {
    if (!job.signal.aborted) {
      count('render_error');
      console.error(e);
      notice(
        e.message?.startsWith('MP4')
          ? e.message
          : 'Video export failed. Try Chrome or Safari, or save a PNG from Story gallery.',
      );
    }
  } finally {
    if (controller === job) {
      busy(false);
      controller = null;
    }
  }
});
async function init() {
  initMetrics(location.hash ? null : new URLSearchParams(location.search).get('via'));
  try {
    await ready;
    poster([$('left'), $('right'), $('cover')], summarize(rowsDemo, '2026-12-31', 1, 'km'));
  } catch (e) {
    console.error(e);
    notice('The story artwork failed to load. Refresh to retry.');
    return;
  }
  if (!archive && location.hash) {
    const isShort = location.hash.startsWith('#s.');
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    if (isShort) {
      $('notice').textContent = 'Opening shared recap…';
      $('notice').hidden = false;
    }
    try {
      const short = isShort ? await expand(location.hash, controller.signal) : null;
      const result = await decode(short?.full || location.hash);
      shared = true;
      $('music').checked = __SOUNDTRACK__ && result.music;
      $('notice').hidden = true;
      if (short) {
        currentLink = {
          full: await encode(pack(result.recap, $('music').checked)),
          short: { hash: location.hash, expires: short.expires },
          useShort: true,
        };
      }
      present(result.recap, false);
      count(isShort ? 'open_short' : 'open_full');
    } catch (error) {
      count('open_error');
      shared = false;
      $('home').hidden = false;
      $('studio').hidden = true;
      if (isShort && error.message === 'expired')
        notice('This short link expired or was not found. Ask for a fresh link.');
      else if (
        isShort &&
        (['unavailable', 'limited'].includes(error.message) ||
          error instanceof TypeError ||
          controller.signal.aborted)
      )
        notice('Could not load the short link. Try refreshing or ask for the full link.');
      else notice('This recap link is incomplete or invalid. Ask for a fresh link.');
    } finally {
      clearTimeout(timer);
    }
  }
  $('choose').disabled = false;
  $('demo').disabled = false;
}
if (!archive) window.addEventListener('hashchange', () => location.reload());
init();
