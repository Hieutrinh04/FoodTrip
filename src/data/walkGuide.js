const titles = {
  'chua-mot-cot': { incense: ['Ban thờ trong chùa', 'Shrine altar'], lantern: ['Bờ hồ sen', 'Lotus pond'], photo: ['Góc chụp Chùa Một Cột', 'Pagoda photo spot'] },
  'ngo-mon-hue': { drum: ['Trống trên lầu Ngũ Phụng', 'Five Phoenix Pavilion drum'], photo: ['Sân thượng Ngọ Môn', 'Meridian Gate terrace'], incense: ['Sân trong Hoàng thành', 'Inner citadel courtyard'] },
  'cau-rong': { fire: ['Điểm xem rồng phun lửa', 'Dragon fire viewpoint'], 'photo-deck': ['Góc chụp trên cầu', 'Bridge deck photo spot'], photo: ['Góc chụp bên bờ sông', 'Riverside photo spot'] },
  'chua-cau': { incense: ['Miếu trong Chùa Cầu', 'Covered bridge shrine'], lantern: ['Bến thả đèn Hội An', 'Hội An lantern landing'], photo: ['Góc chụp phố cổ', 'Old town photo spot'] },
  'thap-ba-ponagar': { incense: ['Ban thờ trong tháp chính', 'Main tower altar'], drum: ['Sân hội dưới chân đồi', 'Festival courtyard'], photo: ['Góc chụp trên đồi tháp', 'Tower hill photo spot'] },
  'cho-ben-thanh': { food: ['Quầy ẩm thực trong chợ', 'Market food stall'], photo: ['Góc chụp cổng chợ', 'Market entrance photo spot'] },
  'trang-an': { lantern: ['Bến thả đèn Tràng An', 'Tràng An lantern landing'], incense: ['Đền bên kia hang', 'Temple beyond the cave'], photo: ['Góc chụp đảo đền', 'Temple island photo spot'] },
  'ruong-bac-thang-sa-pa': { flute: ['Tiếng sáo trên ruộng cao', 'Flute on the upper terrace'], photo: ['Góc chụp ruộng bậc thang', 'Rice terrace photo spot'] },
}

export function guideTitle(placeId, spot, lang) {
  return titles[placeId]?.[spot.id]?.[lang === 'en' ? 1 : 0] ?? spot.id
}

const ROOMS = {
  shrine: ['Trong chùa', 'Inside the pagoda'], gate: ['Trong cổng thành', 'Inside the gate'], pavilion: ['Lầu Ngũ Phụng', 'Five Phoenix Pavilion'],
  bridge: ['Trong Chùa Cầu', 'Inside the covered bridge'], tower: ['Trong tháp', 'Inside the tower'], market: ['Trong chợ', 'Inside the market'],
  cave: ['Trong hang', 'Inside the cave'], temple: ['Trong đền', 'Inside the temple'], house: ['Trong nhà', 'Inside the house'],
}
export function guideLocation(room, height, lang) {
  return ROOMS[room]?.[lang === 'en' ? 1 : 0] ?? (height > 1 ? (lang === 'en' ? 'Upper level' : 'Trên cao') : (lang === 'en' ? 'Grounds / path' : 'Sân / đường đi'))
}
