/**
 * Drawing for the pony specials (issue 3b), one module per special; each draws only when its
 * special is on the current table. Registered as one line, `...SPECIAL_DRAWINGS`, in
 * `src/render/index.ts`. Soft shapes are pre-drawn sprites (`./sprites`), so a frame costs a few
 * `drawImage` calls per special and no per-frame gradients or shadow blurs.
 */
import type { Drawing } from '../hooks';
import { appleDrawing } from './apple';
import { balloonDrawing } from './balloon';
import { butterfliesDrawing } from './butterflies';
import { magnetDrawing } from './magnet';
import { prismDrawing } from './prism';
import { windDrawing } from './wind';

export const SPECIAL_DRAWINGS: Drawing[] = [butterfliesDrawing, appleDrawing, balloonDrawing, prismDrawing, windDrawing, magnetDrawing];
