import type { HealthWorkoutPreset } from '@nexter/contracts';

/** Preferred light-activity presets from the static catalog. */
export const LIGHT_ACTIVITY_IDS = ['workout-06', 'workout-13', 'workout-12'] as const;

/**
 * Resolve the three "light activity" cards for a rest day. If the static
 * catalog ids are ever renamed, fall back to mobility/rest presets instead of
 * silently rendering an empty section.
 */
export function resolveLightActivityPresets(
  presets: readonly HealthWorkoutPreset[],
): HealthWorkoutPreset[] {
  const byId = new Map(presets.map((preset) => [preset.id, preset]));
  const preferred = LIGHT_ACTIVITY_IDS.map((id) => byId.get(id)).filter(
    (preset): preset is HealthWorkoutPreset => Boolean(preset),
  );
  if (preferred.length > 0) return preferred;
  return presets
    .filter((preset) => preset.focus === 'mobility' || preset.focus === 'rest')
    .slice(0, 3);
}
