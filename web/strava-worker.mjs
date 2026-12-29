// The File is structured-cloned within the browser. Only normalized rows and
// diagnostic counts go back to the UI. Terminating this worker releases the CSV.
import { readStravaCSV, setCalendar } from './strava-data.mjs';

self.onmessage = async ({ data: { file, rows, timeZone } }) => {
  if (rows) {
    try {
      self.postMessage({ result: setCalendar(rows, timeZone) });
    } catch (error) {
      self.postMessage({ error: error.message });
    }
    return;
  }
  let text;
  try {
    text = await file.text();
  } catch {
    self.postMessage({
      error: 'Could not read this file. Save activities.csv on this device and try again.',
    });
    return;
  }
  try {
    self.postMessage({ result: readStravaCSV(text, { timeZone }) });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
