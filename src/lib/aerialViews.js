// Local scene coordinates in metres. Frame the landmark, not the whole map.
export const aerialViews = {
  'chua-mot-cot': { yaw: .62, pitch: .64, distance: 4.1, x: 0, z: 0, vi: 'Đài Liên Hoa', en: 'Lotus pavilion' },
  'ngo-mon-hue': { yaw: -.32, pitch: .61, distance: 4.4, x: 0, z: -2, vi: 'Ngọ Môn', en: 'Meridian Gate' },
  'cau-rong': { yaw: .86, pitch: .61, distance: 4.6, x: 1, z: 9, vi: 'Đầu rồng', en: 'Dragon head' },
  'chua-cau': { yaw: -.56, pitch: .63, distance: 4.1, x: 0, z: 1, vi: 'Mái cầu', en: 'Bridge roof' },
  'thap-ba-ponagar': { yaw: .54, pitch: .65, distance: 4.9, x: 0, z: -5, vi: 'Cụm tháp', en: 'Cham towers' },
  'cho-ben-thanh': { yaw: -.33, pitch: .61, distance: 4.3, x: 0, z: 8, vi: 'Mặt tiền', en: 'Market front' },
  'trang-an': { yaw: .74, pitch: .81, distance: 5, x: -3, z: 12, vi: 'Bến thuyền', en: 'Boat landing' },
  'ruong-bac-thang-sa-pa': { yaw: -.61, pitch: .77, distance: 5, x: 2, z: -5, vi: 'Ruộng bậc thang', en: 'Rice terraces' },
}

export function frameLandmark(id, mode, currentYaw = 0) {
  const detail = aerialViews[id]
  const target = mode === 'detail' ? detail : mode === 'top'
    ? { yaw: 0, pitch: 1.53, distance: 7.5, x: 0, z: 0 }
    : { yaw: ['trang-an', 'cau-rong'].includes(id) ? 1 : .45, pitch: .87, distance: 8.5, x: 0, z: 0 }
  // Use the short arc even after several manual revolutions.
  const delta = target.yaw - currentYaw
  return { yaw: currentYaw + Math.atan2(Math.sin(delta), Math.cos(delta)),
    pitch: target.pitch, distance: target.distance, focusX: target.x, focusZ: target.z }
}
