// Loaded only by the archive page. Use record numbers to keep privacy choices
// independent of the order, time zone, recap year and video sport selection.
import { normalizedDistance } from './sports.mjs';

const $ = (id) => document.getElementById(id);
const pageSize = 30;
const number = (n) => n.toLocaleString('en-US');
const date = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'UTC',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const pretty = (day) => date.format(new Date(day + 'T00:00:00Z'));
const unitBox = (r) => $(r.name === 'Swimming' ? 'swimUnit' : 'archiveUnit');
const resolved = (r) => (r.ambiguous ? { ...r, explicitUnit: unitBox(r).value } : r);

function description(row) {
  const parts = [];
  if (row.km) {
    const r = resolved(row);
    if (!r.explicitUnit) parts.push(number(row.km) + ' · Select unit');
    else {
      const { km } = normalizedDistance(r, 'km');
      parts.push(
        row.name === 'Swimming' || km < 1
          ? number(Math.round(km * 1000)) + ' m'
          : number(Math.round(km * 100) / 100) + ' km',
      );
    }
  }
  if (row.seconds) {
    const mins = Math.round(row.seconds / 60);
    parts.push(
      mins < 1
        ? Math.round(row.seconds) + ' s'
        : mins >= 60
          ? Math.floor(mins / 60) + 'h ' + (mins % 60) + 'm'
          : mins + ' min',
    );
  }
  return parts.join(' · ');
}

// Reuse the demo calendar with a cycling-led mix and no location inference.
function sampleRows(calendar) {
  return calendar.map(({ day }, i) => {
    const [name, km, seconds] = [
      ['Cycling', 35 + (i % 19), 6100],
      ['Running', 5 + (i % 7), (5 + (i % 7)) * 325],
      ['Cycling', 18 + (i % 10), 3700],
      ['Swimming', 1.5, 1950],
      ['Strength training', 0, 2600],
    ][i % 5];
    const kind = name === 'Running' ? 'r' : name === 'Strength training' ? 's' : 'o';
    return { day, name, km, seconds, kind };
  });
}

export function createImport({ notice, confirm, reset }) {
  let data,
    worker,
    page = 0,
    matches = [];
  const excluded = new Set();
  const zone = $('zone');
  const localZone = (Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC').replace(
    'Asia/Calcutta',
    'Asia/Kolkata',
  );
  const zones = new Set([localZone, 'UTC', 'Asia/Kolkata', ...(Intl.supportedValuesOf?.('timeZone') || [])]);
  zones.delete('Asia/Calcutta');
  zone.replaceChildren(...Array.from(zones, (key) => new Option(key.replaceAll('_', ' '), key)));

  $('copyReturn').onclick = async () => {
    const url = location.origin + location.pathname;
    try {
      await navigator.clipboard.writeText(url);
      $('returnAddress').textContent = 'Address copied. Return here after downloading the archive.';
    } catch {
      $('returnAddress').textContent = url;
    }
    $('returnAddress').hidden = false;
  };

  function update() {
    const total = data.rows.length - excluded.size;
    const missing =
      data.ambiguous && data.rows.some((r) => r.ambiguous && !excluded.has(r.line) && !unitBox(r).value);
    $('selectedTotal').textContent = missing
      ? 'Confirm distance units'
      : number(total) + ' of ' + number(data.rows.length) + ' selected';
    $('createRecap').disabled = !total || missing || !!worker;
    $('toggleMatches').hidden = !matches.length;
    const action = matches.some((r) => !excluded.has(r.line)) ? 'Exclude' : 'Include';
    $('toggleMatches').textContent =
      action + (matches.length === 1 ? ' workout' : ' all ' + number(matches.length));
  }
  function drawPage() {
    const list = $('reviewList');
    const start = page * pageSize;
    list.replaceChildren(
      ...matches.slice(start, start + pageSize).map((row) => {
        const label = document.createElement('label');
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.checked = !excluded.has(row.line);
        input.onchange = () => {
          if (input.checked) excluded.delete(row.line);
          else excluded.add(row.line);
          update();
        };
        const details = document.createElement('span');
        const title = document.createElement('b');
        title.textContent = row.name;
        details.append(title, pretty(row.day) + (row.clock ? ' · ' + row.clock : ''));
        const stats = document.createElement('span');
        stats.textContent = description(row);
        label.append(input, details, stats);
        return label;
      }),
    );
    if (!matches.length) list.textContent = 'No workouts match those filters.';
    list.scrollTop = 0;
    $('reviewPages').hidden = matches.length <= pageSize;
    $('previousPage').disabled = !page;
    $('nextPage').disabled = start + pageSize >= matches.length;
    $('pageCount').textContent = page + 1 + ' / ' + Math.ceil(matches.length / pageSize);
    update();
  }
  function filter() {
    const sport = $('reviewSport').value,
      day = $('reviewDate').value;
    matches = data.rows.filter((r) => (!sport || r.name === sport) && (!day || r.day === day)).reverse();
    $('clearFilters').hidden = !sport && !day;
    page = 0;
    drawPage();
  }
  function show() {
    $('home').hidden = true;
    $('studio').hidden = true;
    $('review').hidden = false;
    $('notice').hidden = true;
    const { rows, duplicates, skipped, fallbacks, unknown } = data;
    const first = rows[0].day,
      last = rows.at(-1).day;
    $('rangeSummary').textContent =
      number(rows.length) +
      (rows.length === 1 ? ' workout' : ' workouts') +
      ' · ' +
      pretty(first) +
      (first === last ? '' : ' – ' + pretty(last));
    $('reviewNotes').textContent = [
      duplicates && number(duplicates) + (duplicates === 1 ? ' duplicate removed' : ' duplicates removed'),
      skipped && number(skipped) + (skipped === 1 ? ' invalid row skipped' : ' invalid rows skipped'),
      unknown && number(unknown) + ' grouped as Other',
      fallbacks && number(fallbacks) + ' using elapsed time',
    ]
      .filter(Boolean)
      .join(' · ');
    $('reviewNotes').hidden = !$('reviewNotes').textContent;
    $('distanceField').hidden = !rows.some((r) => r.ambiguous && r.name !== 'Swimming');
    $('swimDistanceField').hidden = !rows.some((r) => r.ambiguous && r.name === 'Swimming');
    $('reviewSport').replaceChildren(
      new Option('All sports', ''),
      ...[...new Set(rows.map((r) => r.name))].sort().map((name) => new Option(name, name)),
    );
    $('reviewDate').min = first;
    $('reviewDate').max = last;
    $('reviewDate').value = '';
    filter();
  }
  function focusReview() {
    window.scrollTo(0, 0);
    $('reviewTitle').focus({ preventScroll: true });
  }

  // Release the input buffer after each job. Zone changes need only normalized rows.
  function parse(payload) {
    return new Promise((resolve, reject) => {
      const job = new Worker(new URL('./strava-worker.js', import.meta.url), { type: 'module' });
      worker = job;
      job.onmessage = ({ data }) => (data.error ? reject(Error(data.error)) : resolve(data.result));
      job.onerror = () => reject(Error('The CSV reader could not start. Refresh this page and try again.'));
      job.postMessage({ ...payload, timeZone: zone.value });
    }).finally(() => {
      worker?.terminate();
      worker = null;
    });
  }
  async function load(file) {
    if (!/\.csv$/i.test(file.name))
      throw Error(
        /\.zip$/i.test(file.name)
          ? 'Extract the ZIP first, then choose activities.csv from the folder.'
          : 'Choose activities.csv from your Strava archive.',
      );
    if (file.size > 12 * 1024 * 1024) throw Error('Choose an activities.csv of 12 MB or less.');
    $('fileStatus').hidden = false;
    try {
      zone.value = localZone;
      $('archiveUnit').value = $('swimUnit').value = '';
      data = await parse({ file });
      show();
      focusReview();
    } finally {
      $('fileStatus').hidden = true;
    }
  }
  zone.onchange = async () => {
    $('review').inert = true;
    $('selectedTotal').textContent = 'Updating dates…';
    try {
      data.rows = await parse({ rows: data.rows });
      show();
    } catch (error) {
      reset();
      notice(error.message);
    } finally {
      $('review').inert = false;
      if (!$('review').hidden) zone.focus({ preventScroll: true });
    }
  };
  for (const id of ['archiveUnit', 'swimUnit']) $(id).onchange = drawPage;
  $('reviewSport').onchange = $('reviewDate').onchange = filter;
  $('clearFilters').onclick = () => {
    $('reviewDate').value = $('reviewSport').value = '';
    filter();
  };
  $('toggleMatches').onclick = () => {
    const exclude = matches.some((r) => !excluded.has(r.line));
    for (const r of matches) {
      if (exclude) excluded.add(r.line);
      else excluded.delete(r.line);
    }
    drawPage();
  };
  $('nextPage').onclick = () => {
    page++;
    drawPage();
  };
  $('previousPage').onclick = () => {
    page--;
    drawPage();
  };
  $('createRecap').onclick = () => {
    if (worker || $('createRecap').disabled) return;
    const rows = data.rows
      .filter((r) => !excluded.has(r.line))
      .map((r) => {
        // Leave review-only details behind before entering the shared renderer.
        const { start, clock, line, ambiguous, ...workout } = resolved(r);
        return workout;
      });
    if (!rows.length) return;
    try {
      confirm({ rows, duplicates: data.duplicates });
      $('review').hidden = true;
    } catch (e) {
      notice(e.message);
    }
  };
  $('clearReview').onclick = () => reset();
  $('reviewAgain').onclick = () => {
    reset(true);
    show();
    focusReview();
  };
  function clear() {
    data = null;
    excluded.clear();
    matches = [];
    $('review').hidden = true;
    $('review').querySelector('details').open = false;
    for (const id of [
      'reviewList',
      'rangeSummary',
      'reviewSport',
      'reviewNotes',
      'selectedTotal',
      'pageCount',
      'toggleMatches',
    ])
      $(id).replaceChildren();
    $('reviewDate').value = $('reviewDate').min = $('reviewDate').max = '';
    zone.value = localZone;
    $('archiveUnit').value = $('swimUnit').value = '';
  }
  return { load, clear, sampleRows };
}
