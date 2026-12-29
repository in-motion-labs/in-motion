import { fitStory } from './timing.mjs';
import opentype from 'opentype.js';
import scenes from '../scenes.cjs';
const faces = new Map();
export const ready = Promise.all(
  [700, 800, 900].map(async (w) => {
    const f = await fetch(w + '.ttf');
    if (!f.ok) throw Error('Could not load the story typeface.');
    faces.set(w, opentype.parse(await f.arrayBuffer()));
  }),
);
export function film(canvas, recap) {
  const c = canvas.getContext('2d');
  c.setTransform(canvas.width / 1080, 0, 0, canvas.height / 1920, 0, 0);
  const story = scenes.createFilm({ ...recap, c, Path2D, faces, compact: true, adaptive: true });
  return fitStory(story);
}
// Cover art uses the very same paths and lettering as the generated stories.
export function poster(canvases, recap) {
  const violet = '#5c39ed',
    ink = '#17152e',
    orange = '#ff602b',
    milk = '#fffee9',
    lime = '#d6ff45';
  const [left, right] = canvases;
  const cycling = recap.d.profile?.leaders[0]?.name === 'Cycling';
  for (const [i, canvas] of canvases.entries()) {
    const {
      art: { stadium, star, shoe, spark, type, curve, icon },
    } = film(canvas, recap);
    const c = canvas.getContext('2d');
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.fillStyle = (cycling ? [violet, lime, orange] : [violet, orange, lime])[i];
    c.fillRect(0, 0, 1080, 1920);
    if (canvas === left) {
      stadium(415, 208, 294, 244, -0.53, 8, 57, [lime], 25, 0.87);
      for (let j = 0; j < 20; j++)
        star(240 + j * 42, 1430 - j * 9, 325 - j * 5, violet, 0.45 + j * 0.07, 12, 0.83);
      for (let j = 0; j < 50; j++) {
        const a = (Math.PI * j) / 25;
        c.beginPath();
        c.moveTo(499 + Math.cos(a) * 240, 1310 + Math.sin(a) * 240);
        c.lineTo(499 + Math.cos(a) * 490, 1310 + Math.sin(a) * 490);
        c.lineWidth = 23;
        c.strokeStyle = '#e4caff';
        c.stroke();
      }
    } else if (canvas === right) {
      for (let j = 0; j < 10; j++)
        curve(
          [
            [-80, 50 + j * 58],
            [650, -250 + j * 58, 750, 815 + j * 58, 1210, 440 + j * 58],
          ],
          ink,
          24,
        );
      star(773, 1380, 520, milk, 0.21, 13, 0.49);
      star(773, 1380, 296, orange, 0.21, 13, 0.48);
    } else {
      type('ACTIVITY RECAP', 540, 161, 610, 49, ink, 800, 0.13);
      type(recap.d.year, 540, 436, 920, 351, ink, 900, -0.068);
      if (cycling) star(658, 939, 395, '#ffbade', 0.18, 15, 0.78);
      else star(712, 911, 414, orange, 0.18, 16, 0.72);
      for (let j = 0; j < 3; j++)
        curve(
          [
            [-24, 889 + j * 87],
            [276 - j * 48, 775 + j * 87],
          ],
          ink,
          19,
        );
      if (cycling) icon('Cycling', .39, 548, 980, 1.13, -.18);
      else shoe(532, 981, -0.32, 1.17, milk, lime, violet, '#bda9ff');
      spark(160, 724, 70, violet, 0.12);
      spark(866, 1224, 62, cycling ? lime : ink, 0.12);
      type('MY YEAR', 540, 1420, 770, 134, ink, 900, -0.034);
      type('IN MOTION', 540, 1586, 903, 144, ink, 900, -0.034);
      for (let j = 0; j < 7; j++)
        curve(
          [
            [-50, 1744 + j * 43],
            [278, 1570 + j * 43, 794, 1960 + j * 43, 1140, 1717 + j * 43],
          ],
          violet,
          19,
        );
    }
  }
}
