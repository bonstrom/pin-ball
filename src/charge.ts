export interface Charge {
  value: number;
  readonly threshold: number;
}

export function createCharge(threshold: number): Charge {
  return { value: 0, threshold };
}

export function addCharge(charge: Charge, amount: number): void {
  charge.value = Math.min(charge.threshold, charge.value + amount);
}

export function isFull(charge: Charge): boolean {
  return charge.value >= charge.threshold;
}

/** Spends a full meter. Returns false (and changes nothing) if not full. */
export function consume(charge: Charge): boolean {
  if (!isFull(charge)) return false;
  charge.value = 0;
  return true;
}
