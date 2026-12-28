/**
 * A cookie, not browser storage, so the server renders the sidebar at the
 * right width and it doesn't jump when the page loads.
 */
export const SIDEBAR_COOKIE = "ulwp_sidebar";

export function saveSidebarState(collapsed: boolean) {
  const value = collapsed ? "collapsed" : "expanded";
  document.cookie = `${SIDEBAR_COOKIE}=${value}; path=/; max-age=31536000; samesite=lax`;
}
