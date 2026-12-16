/** @template {keyof SidebarElements} K
 * @param {K} id
 * @returns {SidebarElements[K]}
 */
export function byId(id) {
  const element = document.getElementById(id);
  if (!element) throw Error('Missing sidebar element #' + id);
  return /** @type {SidebarElements[K]} */ (element);
}
