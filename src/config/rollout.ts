export const ACTIVE_WAVE = Math.min(
  4,
  Math.max(1, Number(import.meta.env.PUBLIC_ACTIVE_WAVE || process.env.PUBLIC_ACTIVE_WAVE || 1))
);

export function isWaveActive(wave?: number): boolean {
  return (wave ?? 1) <= ACTIVE_WAVE;
}
