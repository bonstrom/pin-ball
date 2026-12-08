/**
 * The registered feature modules, in hook order. A later issue adds one import and one entry, e.g.
 *   import { toys } from '../toys';
 *   export const FEATURES: Feature[] = [toys];
 */
import type { Feature } from '../features';
import { ramps } from '../ramps';
import { toys } from '../toys';
import { multiball } from '../multiball';

export const FEATURES: Feature[] = [
  ramps,
  toys,
  multiball,
];
