/**
 * The registered feature modules, in hook order. A later issue adds one import and one entry, e.g.
 *   import { toys } from '../toys';
 *   export const FEATURES: Feature[] = [toys];
 */
import type { Feature } from '../features';
import { scoringExtrasFeature } from '../scoring-extras';

export const FEATURES: Feature[] = [
  scoringExtrasFeature,
];
