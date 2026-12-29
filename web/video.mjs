import {
  Output,
  BufferTarget,
  Mp4OutputFormat,
  CanvasSource,
  canEncodeVideo,
  Input,
  BufferSource,
  MP4,
  EncodedPacketSink,
  EncodedAudioPacketSource,
} from 'mediabunny';
import { scoreURL, scoreSections } from './soundtrack.mjs';
import { film } from './visual.mjs';
function surface(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}
// Remux the pre-edited AAC track so devices without an AAC encoder still get music.
async function score(length, signal) {
  const bytes = await (await fetch(scoreURL(length), { signal })).arrayBuffer();
  const input = new Input({ source: new BufferSource(bytes), formats: [MP4] });
  const track = await input.getPrimaryAudioTrack(),
    decoderConfig = await track.getDecoderConfig();
  const packets = [];
  for await (const p of new EncodedPacketSink(track).packets()) if (p.timestamp >= 0) packets.push(p);
  input.dispose();
  const rate = 48000 / 1024;
  const sequence = scoreSections(length).flatMap(([start, duration]) =>
    packets.slice(start * rate, Math.ceil((start + duration) * rate)),
  );
  return { packets: sequence, decoderConfig };
}
export async function renderMP4(recap, music, progress, signal) {
  const dims = [1080, 720];
  let video, width, height, bitrate;
  for (width of dims) {
    height = (width * 16) / 9;
    bitrate = width === 1080 ? 5000000 : 3200000;
    if (await canEncodeVideo('avc', { width, height, bitrate, frameRate: 30 })) {
      video = surface(width, height);
      break;
    }
  }
  if (!video)
    throw Error('MP4 encoding is unavailable here. Try recent Chrome or Safari, or save a PNG from Story gallery.');
  const ctx = video.getContext('2d', { alpha: false }),
    scene = surface(width, height);
  const story = film(scene, recap);
  signal.throwIfAborted();
  const audio = music ? await score(story.length, signal) : null;
  signal.throwIfAborted();
  const output = new Output({
    format: new Mp4OutputFormat({ fastStart: 'in-memory' }),
    target: new BufferTarget(),
  });
  const v = new CanvasSource(video, { codec: 'avc', bitrate, keyFrameInterval: 2 });
  output.addVideoTrack(v, { frameRate: 30 });
  const a = audio ? new EncodedAudioPacketSource('aac') : null;
  if (a) output.addAudioTrack(a);
  let index = 0;
  const step = 1024 / 48000;
  await output.start();
  try {
    for (let i = 0; i < story.frames; i++) {
      signal.throwIfAborted();
      // The desktop renderer uses the same three samples across a shutter interval.
      for (const [j, offset] of [-0.26, 0, 0.26].entries()) {
        story.draw(i + offset);
        ctx.globalAlpha = 1 / (j + 1);
        ctx.drawImage(scene, 0, 0);
      }
      await v.add(i / 30, 1 / 30);
      if (a)
        while (index * step < (i + 1) / 30 - 1e-7) {
          const t = index * step;
          const p = audio.packets[Math.min(audio.packets.length - 1, index)];
          await a.add(
            p.clone({ timestamp: t, duration: Math.min(step, story.length - t), sequenceNumber: index }),
            index ? undefined : { decoderConfig: audio.decoderConfig },
          );
          index++;
        }
      if (i % 6 === 0) {
        progress(i / story.frames, width);
        await new Promise((resolve) => setTimeout(resolve, 0));
      }
    }
    v.close();
    a?.close();
    await output.finalize();
    progress(1, width);
    return new File([output.target.buffer], 'Year in Motion ' + story.period + '.mp4', {
      type: 'video/mp4',
    });
  } catch (err) {
    await output.cancel().catch(() => {});
    throw err;
  }
}
