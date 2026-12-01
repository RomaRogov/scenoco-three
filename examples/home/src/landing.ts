/** The page around the scene: not part of the game. */
import type { Game } from '@scenoco-three/core';

/** Fades each section in as it comes into view. */
export function revealOnScroll(): void {
  const reveal = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('in');
        reveal.unobserve(entry.target);
      }
    },
    { rootMargin: '0px 0px -8% 0px' },
  );
  for (const element of document.querySelectorAll('[data-reveal]')) {
    element.classList.add('will-reveal');
    reveal.observe(element);
  }
}

/** A reader further down the page is not looking at the scene: its physics runs on, its drawing rests. */
export function drawOnlyWhenSeen(game: Game): void {
  const draw = game.render;
  new IntersectionObserver(([entry]) => {
    game.render = entry!.isIntersecting ? draw : () => {};
  }).observe(document.getElementById('view')!);
}
