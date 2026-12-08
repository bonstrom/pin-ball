/**
 * The pony specials (issue 3b), one `Feature` per pony, each switched on by the current layout's
 * `special.kind` (a special whose kind is not on the table does nothing). Registered as one line,
 * `...SPECIALS`, in `src/features/index.ts`; drawn by `src/render/specials/`.
 *
 * Shot kinds they report through `world.shot` (for missions and combos to count):
 * `butterfly` (id = butterfly index), `appleDrop`, `apple`, `balloon`, `prism`, `gust` (id `left` /
 * `right`, ball null), `magnet`.
 */
import type { Feature } from '../features';
import type { SpecialKind } from '../table';
import type { World } from '../world';
import { apple, dropApple } from './apple';
import { balloon, balloonNow } from './balloon';
import { butterflies, butterfliesNow } from './butterflies';
import { specialSpec } from './common';
import { magnet, magnetNow } from './magnet';
import { prism, prismNow } from './prism';
import { gustNow, wind } from './wind';

export const SPECIALS: Feature[] = [butterflies, apple, balloon, prism, wind, magnet];

const NOW: Record<SpecialKind, (world: World) => void> = {
  butterflies: butterfliesNow,
  apple: (world) => void dropApple(world),
  balloon: balloonNow,
  prism: prismNow,
  wind: gustNow,
  magnet: magnetNow,
};

/**
 * `?special=now`: sets the current table's special off at once: the butterflies fly in, the apple
 * drops, the ball rides the balloon, the prism lights, a gust blows, the ball is served into the
 * magnet.
 */
export function triggerSpecial(world: World): void {
  for (const kind of Object.keys(NOW) as SpecialKind[]) if (specialSpec(world, kind)) NOW[kind](world);
}
