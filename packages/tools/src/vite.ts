/**
 * `scenoco()` — the Vite plugin a SceNoCo project on three.js uses: TSX through
 * `@scenoco-three/core`'s JSX runtime, one copy of three.js, and, while serving, the editor.
 *
 * ```ts
 * // vite.config.ts
 * export default defineConfig({ plugins: [scenoco()] });
 * ```
 *
 * Everything else is `@scenoco/tools`', shared with every renderer.
 */
import { scenoco as shared, type ScenocoOptions } from '@scenoco/tools/vite';
import type { Plugin } from 'vite';
import { PRESET } from './preset.js';

export type { ScenocoOptions };

export function scenoco(options: ScenocoOptions = {}): Plugin {
  // As the project's Vite: one copy in an installed project, two where the tools are linked from their own repository.
  return shared(options, PRESET) as unknown as Plugin;
}
