/** The part of an address that names a place on the site: "/thanh-pho/dalat" → "thanh-pho", "/" → "". */
export function sceneOf(pathname) {
  return String(pathname ?? '/').split('/').filter(Boolean)[0] ?? ''
}
