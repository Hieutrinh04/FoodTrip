import { Group, Mesh } from 'three'

/** Static borrowed meshes: the scene asset pool owns geometry and materials.
 * React only needs to reconcile the placement, not every lamp component. */
export function createLanternGroup(shapes, body, gold, size) {
  const group = new Group()
  group.add(new Mesh(shapes.body, body))
  for (const side of [-1, 1]) {
    const cap = new Mesh(shapes.cap, gold)
    cap.position.y = side * size * 0.95
    group.add(cap)
  }
  const tassel = new Mesh(shapes.tassel, gold)
  tassel.position.y = -size * 1.45
  group.add(tassel)
  return group
}
