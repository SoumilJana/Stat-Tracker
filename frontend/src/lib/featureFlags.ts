/**
 * Feature flags for work that ships hidden before launch.
 *
 * Me page (docs/ME_PAGE_PLAN.md): built in phases behind this flag and visible
 * to admins only until the v7.0 launch removes it.
 */
export function canSeeMePage(profile: { role?: string | null } | null | undefined): boolean {
  return profile?.role === 'admin';
}
