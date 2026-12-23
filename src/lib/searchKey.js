export function searchKey(value) {
  return String(value ?? '').trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replaceAll('đ','d')
}
