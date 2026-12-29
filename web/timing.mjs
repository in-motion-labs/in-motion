export function fitStory(story) {
  if (story.length <= 40) return story;
  // Fit up to 20 chapters into the original score. For larger sets extend
  // by whole phrases so every card gets at least two seconds on screen.
  const length = 40 + 16 * Math.max(0, Math.ceil((story.cards.length - 20) / 8));
  const frames = length * 30;
  const speed = story.frames / frames;
  return {
    ...story,
    length,
    frames,
    cards: story.cards.map((card) => ({ ...card, frame: card.frame / speed })),
    draw: (frame) => story.draw(frame * speed),
  };
}
