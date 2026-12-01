import { ACESFilmicToneMapping, PCFShadowMap } from 'three';
import { play } from '@scenoco-three/core';
import { initRapier } from '@scenoco-three/rapier';
import { Home } from './scenes/Home';
import { drawOnlyWhenSeen, revealOnScroll } from './landing';

revealOnScroll();
await initRapier();
// In the card beside the headline: the camera fits whatever shape it has.
const game = play(Home, { container: document.getElementById('view')! });
game.renderer.shadowMap.enabled = true;
game.renderer.shadowMap.type = PCFShadowMap;
game.renderer.toneMapping = ACESFilmicToneMapping;
drawOnlyWhenSeen(game);
