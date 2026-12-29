import { gazetteer, parseTimeline } from './data.mjs';
self.onmessage = async ({ data: file }) => {
  try {
    const cities = await fetch('./cities.txt');
    if (!cities.ok) throw Error();
    const lookup = gazetteer(await cities.json());
    let raw;
    try {
      raw = JSON.parse((await file.text()).replace(/^\uFEFF/, ''));
    } catch {
      postMessage({
        error:
          'This file could not be read as JSON. Open the original Timeline export, outside any ZIP archive.',
      });
      return;
    }
    try {
      postMessage(parseTimeline(raw, lookup));
    } catch (e) {
      postMessage({ error: e.message });
    }
  } catch {
    postMessage({ error: 'The city index did not load. Check your connection and try again.' });
  }
};
