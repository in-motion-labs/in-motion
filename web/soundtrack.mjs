// The preview and MP4 use the same AAC edit. Only the preview needs decoded audio.
export const scoreURL = (seconds) =>
  seconds === 32 ? 'soundtrack.m4a' : 'score-' + Math.min(seconds, 40) + '.m4a';

// Extra-long recaps reuse an interior phrase of the original 40s score.
// Both cut points align to complete 1024-sample AAC packets at 48 kHz.
export function scoreSections(seconds) {
  if (seconds <= 40) return [[0, seconds]];
  return [[0, 24], ...Array((seconds - 40) / 16).fill([8, 16]), [24, 16]];
}

export class PreviewMusic {
  async play(seconds, offset, signal) {
    // Resume within the play gesture, before any network or decoding work.
    clearTimeout(this.idle);
    const context = (this.context ??= new AudioContext());
    const loading = new AbortController();
    const timeout = setTimeout(() => loading.abort(), 12000);
    const cancel = () => loading.abort();
    signal.addEventListener('abort', cancel, { once: true });
    let buffer;
    try {
      const stopped = new Promise((_, reject) =>
        loading.signal.addEventListener('abort', () => reject(loading.signal.reason), { once: true }),
      );
      [, buffer] = await Promise.race([
        Promise.all([context.resume(), this.decode(context, seconds, loading.signal)]),
        stopped,
      ]);
      signal.throwIfAborted();
    } catch (e) {
      if (!signal.aborted) this.reset();
      throw e;
    } finally {
      signal.removeEventListener('abort', cancel);
      clearTimeout(timeout);
      loading.abort();
    }

    // A single, continuous source drives the canvas. Never seek the decoder
    // from requestAnimationFrame, even when rendering misses a frame.
    this.cached = { seconds, buffer };
    const sources = [];
    const volume = context.createGain();
    volume.connect(context.destination);
    const start = context.currentTime;
    const fade = 0.008;
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(1, start + fade);
    let at = 0;
    for (const [from, duration] of scoreSections(seconds)) {
      const skip = Math.max(0, offset - at);
      if (skip < duration) {
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.connect(volume);
        source.start(start + Math.max(0, at - offset), from + skip, duration - skip);
        sources.push(source);
      }
      at += duration;
    }
    signal.addEventListener(
      'abort',
      () => {
        // A short ramp avoids a click when scrubbing or opening the gallery.
        const now = context.currentTime;
        volume.gain.cancelScheduledValues(now);
        volume.gain.setValueAtTime(Math.min(1, (now - start) / fade), now);
        volume.gain.linearRampToValueAtTime(0, now + fade);
        for (const source of sources) source.stop(now + fade);
      },
      { once: true },
    );
    return () => offset + (context.currentTime - start);
  }

  async decode(context, seconds, signal) {
    if (this.cached?.seconds === seconds) return this.cached.buffer;
    this.cached = null;
    // Buffer the complete short edit so seeking also works on hosts that
    // return the entire file for a byte-range request.
    const response = await fetch(scoreURL(seconds), { signal });
    if (!response.ok) throw Error('Could not load the soundtrack.');
    const decoded = await context.decodeAudioData(await response.arrayBuffer());
    if (Math.abs(decoded.duration - Math.min(seconds, 40)) > 0.1) throw Error('Incomplete soundtrack.');
    return decoded;
  }

  pause() {
    // Allow the gain ramp to finish before putting the output device to sleep.
    if (this.context) {
      clearTimeout(this.idle);
      this.idle = setTimeout(() => this.context.suspend().catch(() => {}), 40);
    }
  }

  reset() {
    clearTimeout(this.idle);
    this.context?.close().catch(() => {});
    this.context = this.cached = null;
  }
}
