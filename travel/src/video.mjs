import {
  Output,
  BufferTarget,
  Mp4OutputFormat,
  CanvasSource,
  canEncodeVideo,
} from 'mediabunny';
import { length as reelDuration, draw as drawReel } from './film.mjs';
import { drawFull } from './detail.mjs';
import { filmDuration } from './sequence.mjs';
import { surface } from './globe.mjs';
export async function encode(planet, z, unit, progress, signal, format) {
  const full = format !== 'reel',
    length = full ? filmDuration : reelDuration,
    draw = full ? drawFull : drawReel;
  const fps = 30;
  let canvas, bitrate;
  for (const width of format === '4k' ? [3840] : full ? [1920, 1280] : [1080, 720]) {
    const height = full ? (width * 9) / 16 : (width * 16) / 9;
    bitrate = width === 3840 ? 44000000 : width === 1920 ? 9500000 : width === 1080 ? 7200000 : 4400000;
    if (await canEncodeVideo('avc', { width, height, bitrate, frameRate: fps })) {
      canvas = surface(width, height);
      break;
    }
  }
  if (!canvas && format === '4k')
    throw Error('4K is unavailable in this browser. Choose Full HD and try again.');
  if (!canvas)
    throw Error(
      'MP4 needs a browser with H.264 encoding. Try the latest Chrome or Safari, or download the story cards.',
    );
  signal.throwIfAborted();
  const out = new Output({
    format: new Mp4OutputFormat({ fastStart: 'in-memory' }),
    target: new BufferTarget(),
  });
  const v = new CanvasSource(canvas, { codec: 'avc', bitrate, keyFrameInterval: 2 });
  out.addVideoTrack(v, { frameRate: fps });
  await out.start();
  try {
    for (let i = 0; i < fps * length; i++) {
      signal.throwIfAborted();
      draw(canvas, planet, z, unit, i / fps);
      await v.add(i / fps, 1 / fps);
      if (i % 6 === 0) {
        progress(i / (fps * length), canvas.width, canvas.height);
        await new Promise((r) => setTimeout(r, 0));
      }
    }
    v.close();
    await out.finalize();
    return new File(
      [out.target.buffer],
      'Travel in Motion ' + z.year + (full ? (format === '4k' ? ' - 4K' : ' - Film') : ' - Reel') + '.mp4',
      { type: 'video/mp4' },
    );
  } catch (e) {
    await out.cancel().catch(() => {});
    throw e;
  }
}
