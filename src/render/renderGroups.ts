/**
 * Babylon draws rendering groups in order, 0 to 3 (M6-7b). The order is what
 * makes silhouettes work: they are drawn after the arena but *before* the
 * tanks, with a reversed depth test, so they appear only where the arena hides
 * a tank (a tank can't hide itself, its parts aren't drawn yet); the tanks then
 * draw normally over their own silhouettes; effects come last so smoke and
 * fire still draw in front of tanks. Groups 1–3 keep the depth buffer.
 */
export const RENDER_GROUP = {
  /** Floor, walls, props, decals, debug views (the default group). */
  arena: 0,
  /** Tank silhouettes through cover. */
  silhouettes: 1,
  /** Tank models. */
  tanks: 2,
  /** Particles, projectiles, casings and crate chunks: drawn last, so they never count as cover for a silhouette. */
  effects: 3,
} as const;
