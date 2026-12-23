import { WALK_FURNITURE } from './walkDetails.js'

// The landmarks of the 3D explorer (/explore?view=3d). Each one has a model built
// in code (components/explore3d/models), a few real 360° viewpoints (Google
// Street View, facing the landmark), and FoodTrip's own places nearby.
//
// `display` moves the miniature off the coast where several cities are close
// together (Huế, Đà Nẵng, Hội An); a thin line still joins it to the real spot.

export const LANDMARKS = [
  {
    id: 'chua-mot-cot',
    model: 'onePillar',
    city: 'hanoi',
    location: { lat: 21.03589, lng: 105.83361 },
    display: { dx: -1.4, dz: -0.2 },
    name: { vi: 'Chùa Một Cột', en: 'One Pillar Pagoda' },
    era: { vi: 'Năm 1049, thời Lý Thái Tông', en: '1049, under Emperor Lý Thái Tông' },
    blurb: {
      vi: 'Ngôi chùa gỗ nhỏ dựng trên một cột đá giữa hồ vuông, mô phỏng đoá sen vươn lên khỏi mặt nước. Tên chữ là Diên Hựu tự, một biểu tượng của Hà Nội nghìn năm văn hiến.',
      en: 'A small wooden shrine on a single stone pillar in a square pond, shaped like a lotus rising from the water. Its formal name is Diên Hựu, and it is one of the symbols of Hanoi.',
    },
    facts: [
      { vi: 'Cột đá đường kính khoảng 1,2 m', en: 'The stone pillar is about 1.2 m across' },
      { vi: 'Ngay cạnh Lăng Chủ tịch Hồ Chí Minh', en: 'Next to the Hồ Chí Minh Mausoleum' },
    ],
    viewpoints: [
      { label: { vi: 'Trước cổng chùa', en: 'At the pagoda gate' }, lat: 21.03566, lng: 105.83372 },
      { label: { vi: 'Bên hồ sen', en: 'By the lotus pond' }, lat: 21.03612, lng: 105.83340 },
    ],
    food: ['pho-thin-bo-ho', 'bun-cha-huong-lien', 'ca-phe-giang'],
  },
  {
    id: 'ngo-mon-hue',
    model: 'meridianGate',
    city: 'hue',
    place: 'dai-noi-hue',
    location: { lat: 16.46690, lng: 107.57904 },
    display: { dx: -1.5, dz: -0.6 },
    name: { vi: 'Ngọ Môn – Đại Nội Huế', en: 'Meridian Gate, Huế Citadel' },
    era: { vi: 'Năm 1833, thời vua Minh Mạng', en: '1833, under Emperor Minh Mạng' },
    blurb: {
      vi: 'Cổng chính phía nam vào Hoàng thành Huế, với lầu Ngũ Phụng mái vàng phía trên. Quần thể di tích Cố đô Huế là Di sản Văn hoá Thế giới UNESCO từ năm 1993.',
      en: 'The southern main gate to the Huế Imperial City, crowned by the yellow-roofed Five Phoenix Pavilion. The Huế Monuments became a UNESCO World Heritage Site in 1993.',
    },
    facts: [
      { vi: 'Có 5 lối đi, lối giữa xưa chỉ dành cho vua', en: 'Five passages; the middle one was for the emperor alone' },
      { vi: 'Di sản UNESCO năm 1993', en: 'UNESCO World Heritage since 1993' },
    ],
    viewpoints: [
      { label: { vi: 'Quảng trường trước Ngọ Môn', en: 'Square before the gate' }, lat: 16.46510, lng: 107.57925 },
      { label: { vi: 'Bên trong Hoàng thành', en: 'Inside the Imperial City' }, lat: 16.46820, lng: 107.57890 },
    ],
    food: ['bun-bo-ba-tuyet', 'banh-khoai-thuong-tu'],
  },
  {
    id: 'cau-rong',
    model: 'dragonBridge',
    city: 'danang',
    place: 'cau-rong',
    location: { lat: 16.06120, lng: 108.22700 },
    display: { dx: 1.3, dz: -0.6 },
    name: { vi: 'Cầu Rồng', en: 'Dragon Bridge' },
    era: { vi: 'Khánh thành năm 2013', en: 'Opened in 2013' },
    blurb: {
      vi: 'Cây cầu hình rồng vàng vắt qua sông Hàn, nối trung tâm Đà Nẵng với biển Mỹ Khê. Tối cuối tuần, đầu rồng phun lửa và phun nước.',
      en: 'A golden dragon spanning the Hàn River, joining central Đà Nẵng to Mỹ Khê beach. On weekend evenings the head breathes fire and water.',
    },
    facts: [
      { vi: 'Dài 666 m', en: '666 m long' },
      { vi: 'Thường biểu diễn phun lửa, nước lúc 21 giờ thứ Sáu, Bảy và Chủ nhật; xem thông báo địa phương trước khi đi', en: 'Fire and water shows are usually at 9 pm on Fridays, Saturdays and Sundays; check local announcements before visiting' },
    ],
    viewpoints: [
      { label: { vi: 'Bờ tây sông Hàn', en: 'West bank of the Hàn' }, lat: 16.06110, lng: 108.22400 },
      { label: { vi: 'Đầu rồng, bờ đông', en: "The dragon's head, east bank" }, lat: 16.06140, lng: 108.22990 },
    ],
    food: ['mi-quang-ba-vi', 'banh-trang-cuon-thit-heo-tran', 'hai-san-be-man'],
  },
  {
    id: 'chua-cau',
    model: 'coveredBridge',
    city: 'hoian',
    place: 'chua-cau',
    location: { lat: 15.87705, lng: 108.32588 },
    display: { dx: 1.5, dz: 0.5 },
    name: { vi: 'Chùa Cầu Hội An', en: 'Japanese Covered Bridge, Hội An' },
    era: { vi: 'Đầu thế kỷ 17', en: 'Early 17th century' },
    blurb: {
      vi: 'Cây cầu gỗ có mái, giữa cầu là một ngôi miếu nhỏ, do thương nhân Nhật Bản dựng. Tên chữ Lai Viễn Kiều, nay là biểu tượng của phố cổ Hội An – Di sản Thế giới UNESCO.',
      en: 'A roofed wooden bridge with a small shrine in the middle, built by Japanese merchants. Its formal name is Lai Viễn Kiều, and it is the emblem of Hội An Ancient Town, a UNESCO World Heritage Site.',
    },
    facts: [
      { vi: 'In trên tờ tiền 20.000 đồng', en: 'Pictured on the 20,000-đồng note' },
      { vi: 'Phố cổ Hội An là Di sản UNESCO năm 1999', en: 'Hội An Ancient Town: UNESCO World Heritage since 1999' },
    ],
    viewpoints: [
      { label: { vi: 'Đầu phố Trần Phú', en: 'End of Trần Phú street' }, lat: 15.87708, lng: 108.32625 },
      { label: { vi: 'Phía Nguyễn Thị Minh Khai', en: 'From Nguyễn Thị Minh Khai' }, lat: 15.87700, lng: 108.32550 },
    ],
    food: ['banh-mi-phuong', 'cao-lau-ba-be', 'ca-phe-phin-faifo'],
  },
  {
    id: 'thap-ba-ponagar',
    model: 'chamTowers',
    city: 'nhatrang',
    place: 'thap-ba-ponagar',
    location: { lat: 12.26540, lng: 109.19540 },
    display: { dx: 1.2, dz: 0 },
    name: { vi: 'Tháp Bà Ponagar', en: 'Po Nagar Cham Towers' },
    era: { vi: 'Thế kỷ 7 – 12, thời Champa', en: '7th–12th centuries, Champa kingdom' },
    blurb: {
      vi: 'Quần thể đền tháp gạch của người Chăm trên đồi Cù Lao bên cửa sông Cái, thờ Nữ thần mẹ xứ sở Po Inư Nagar. Lễ hội Tháp Bà diễn ra hằng năm vào tháng Ba âm lịch.',
      en: 'Brick Cham temple towers on Cù Lao hill by the Cái river mouth, dedicated to the mother goddess Po Inư Nagar. The temple festival is held every year in the third lunar month.',
    },
    facts: [
      { vi: 'Tháp chính cao khoảng 23 m', en: 'The main tower is about 23 m tall' },
      { vi: 'Xây bằng gạch nung, không thấy mạch vữa', en: 'Fired brick with almost invisible joints' },
    ],
    viewpoints: [
      { label: { vi: 'Đường 2 Tháng 4', en: '2 Tháng 4 street' }, lat: 12.26470, lng: 109.19520 },
      { label: { vi: 'Phía cầu Xóm Bóng', en: 'Towards Xóm Bóng bridge' }, lat: 12.26420, lng: 109.19640 },
    ],
    food: ['banh-can-nha-trang', 'bun-ca-nha-trang', 'ca-phe-cat-nha-trang'],
  },
  {
    id: 'cho-ben-thanh',
    model: 'benThanh',
    city: 'hcmc',
    place: 'cho-ben-thanh',
    location: { lat: 10.77260, lng: 106.69800 },
    display: { dx: 0.6, dz: 0.9 },
    name: { vi: 'Chợ Bến Thành', en: 'Bến Thành Market' },
    era: { vi: 'Toà nhà hiện nay khánh thành năm 1914', en: 'Current building opened in 1914' },
    blurb: {
      vi: 'Khu chợ lâu đời giữa trung tâm Sài Gòn với tháp đồng hồ ở cửa nam đã thành biểu tượng của thành phố. Bên trong là dãy hàng ăn với đủ món Nam Bộ.',
      en: 'A long-standing market in the heart of Saigon whose south-gate clock tower has become the city’s emblem. Inside are rows of stalls serving southern Vietnamese food.',
    },
    facts: [
      { vi: 'Bốn cửa chính theo bốn hướng', en: 'Four main gates facing four directions' },
      { vi: 'Chợ đêm quanh chợ sau giờ đóng cửa', en: 'A night market around it after closing time' },
    ],
    viewpoints: [
      { label: { vi: 'Bùng binh Quách Thị Trang', en: 'Quách Thị Trang roundabout' }, lat: 10.77175, lng: 106.69840 },
      { label: { vi: 'Đường Lê Thánh Tôn', en: 'Lê Thánh Tôn street' }, lat: 10.77340, lng: 106.69750 },
    ],
    food: ['com-tam-ba-ghien', 'hu-tieu-nam-vang-kim-tien', 'oc-ba-gia'],
  },
  {
    id: 'trang-an',
    model: 'trangAn',
    city: 'ninhbinh',
    place: 'trang-an',
    location: { lat: 20.25500, lng: 105.91300 },
    display: { dx: 1.35, dz: 0.25 },
    name: { vi: 'Tràng An', en: 'Tràng An' },
    era: { vi: 'Di sản Thế giới UNESCO năm 2014', en: 'UNESCO World Heritage since 2014' },
    blurb: {
      vi: 'Những khối núi đá vôi soi bóng xuống mặt nước, thuyền nan len qua các hang động và đền cổ. Quần thể danh thắng Tràng An là di sản hỗn hợp, cả văn hoá lẫn thiên nhiên.',
      en: 'Limestone karsts mirrored in still water, with rowing boats slipping through caves and past old temples. The Tràng An Landscape Complex is a mixed site, both cultural and natural.',
    },
    facts: [
      { vi: 'Di sản hỗn hợp đầu tiên của Việt Nam', en: "Việt Nam's first mixed (cultural and natural) World Heritage Site" },
      { vi: 'Đi thuyền qua nhiều hang xuyên núi', en: 'Boat trips pass through caves that run under the mountains' },
    ],
    viewpoints: [
      { label: { vi: 'Bến thuyền Tràng An', en: 'Tràng An boat wharf' }, lat: 20.25600, lng: 105.91450 },
      { label: { vi: 'Ven sông Sào Khê', en: 'By the Sào Khê river' }, lat: 20.25420, lng: 105.91150 },
    ],
    food: ['com-chay-ninh-binh', 'thit-de-nui-ninh-binh'],
  },
  {
    id: 'ruong-bac-thang-sa-pa',
    model: 'sapaTerraces',
    city: 'sapa',
    place: 'ruong-bac-thang-sa-pa',
    location: { lat: 22.31250, lng: 103.86350 },
    display: { dx: -0.9, dz: -0.7 },
    name: { vi: 'Ruộng bậc thang Sa Pa', en: 'Sa Pa rice terraces' },
    era: { vi: "Bao đời canh tác của người H'Mông, Dao", en: "Farmed for generations by the H'Mông and Dao" },
    blurb: {
      vi: 'Những thửa ruộng uốn theo sườn đồi thung lũng Mường Hoa, xanh mướt mùa nước đổ và vàng óng mùa lúa chín, giữa mây núi Hoàng Liên Sơn.',
      en: 'Paddies curving along the slopes of the Mường Hoa valley, green when the fields are flooded and gold at harvest, under the clouds of the Hoàng Liên Sơn range.',
    },
    facts: [
      { vi: 'Lúa chín vàng khoảng tháng 9 – 10', en: 'The rice turns gold around September–October' },
      { vi: 'Gần đỉnh Fansipan, "nóc nhà Đông Dương"', en: 'Near Fansipan, the "roof of Indochina"' },
    ],
    viewpoints: [
      { label: { vi: 'Đường xuống bản Lao Chải', en: 'Road down to Lao Chải' }, lat: 22.31400, lng: 103.86200 },
      { label: { vi: 'Thung lũng Mường Hoa', en: 'Mường Hoa valley' }, lat: 22.31100, lng: 103.86550 },
    ],
    food: ['thang-co-sa-pa', 'ca-hoi-sa-pa', 'ca-phe-view-fansipan'],
  },
]

// A simplified outline of mainland Việt Nam (lat, lng), for the stylised map only.
export const VIETNAM_OUTLINE = [
  [22.40, 102.14], [22.70, 102.50], [22.52, 103.20], [22.80, 103.96], [22.70, 104.50], [23.10, 104.80], [23.39, 105.32],
  [23.00, 105.90], [22.85, 106.70], [22.40, 106.60], [21.95, 106.75], [21.60, 107.40], [21.53, 108.00],
  [21.10, 107.55], [20.95, 107.10], [20.80, 106.75], [20.40, 106.60], [19.95, 106.15], [19.50, 105.90], [18.75, 105.80],
  [18.20, 106.35], [17.50, 106.65], [16.85, 107.20], [16.55, 107.65], [16.10, 108.25], [15.40, 108.80], [14.70, 109.05],
  [13.77, 109.25], [13.10, 109.35], [12.25, 109.22], [11.90, 109.20], [11.55, 109.02], [11.00, 108.50], [10.93, 108.10],
  [10.60, 107.60], [10.35, 107.08], [10.30, 106.80], [9.90, 106.60], [9.50, 106.20], [9.20, 105.75], [8.62, 104.75],
  [9.00, 104.80], [9.60, 104.90], [10.00, 105.05], [10.38, 104.48], [10.70, 105.10], [11.00, 105.85], [11.65, 106.20],
  [11.95, 107.20], [12.30, 107.55], [13.00, 107.50], [13.90, 107.45], [14.70, 107.55], [15.50, 107.40], [16.20, 107.00],
  [16.80, 106.55], [17.50, 106.00], [18.20, 105.30], [18.90, 104.50], [19.40, 104.10], [19.70, 104.60], [20.30, 104.40],
  [20.90, 104.00], [21.20, 103.10], [22.00, 102.40],
]

// Islands drawn on the map: Phú Quốc and Côn Đảo, and Việt Nam's Hoàng Sa and Trường Sa archipelagos.
export const ISLANDS = [
  { id: 'phu-quoc', lat: 10.22, lng: 103.96, r: 0.22, name: { vi: 'Phú Quốc', en: 'Phú Quốc' } },
  { id: 'con-dao', lat: 8.69, lng: 106.61, r: 0.1, name: { vi: 'Côn Đảo', en: 'Côn Đảo' } },
  { id: 'hoang-sa', lat: 16.5, lng: 112.0, r: 0.12, group: true, name: { vi: 'QĐ. Hoàng Sa (Việt Nam)', en: 'Hoàng Sa Archipelago (Việt Nam)' } },
  { id: 'truong-sa', lat: 10.0, lng: 114.0, r: 0.12, group: true, name: { vi: 'QĐ. Trường Sa (Việt Nam)', en: 'Trường Sa Archipelago (Việt Nam)' } },
]

/*
 * The walkable grounds of each landmark (/explore/3d/<id>), at about life
 * size: one unit is about 1.25 m, a visitor 1.3 tall. The very large ones
 * (Ngọ Môn, Bến Thành, Cầu Rồng, the karsts) are drawn smaller than life so
 * they fit, but keep their proportions and can be walked into: through the
 * gate tunnels, up the stairs, inside the shrine, the tower, the market hall,
 * the cave. See lib/walk.js for what each field means.
 */
const QUARTER = Math.PI / 2

/** The four walls of a room, `t` thick, between heights y0–y1, with a door [x1, x2] on its `side` (+z or −z). */
function shell([x1, z1, x2, z2], t, y0, y1, door, side = '+z') {
  const front = side === '+z' ? [z2 - t, z2] : [z1, z1 + t]
  const back = side === '+z' ? [z1, z1 + t] : [z2 - t, z2]
  const walls = [[x1, z1, x1 + t, z2, y0, y1], [x2 - t, z1, x2, z2, y0, y1], [x1, back[0], x2, back[1], y0, y1]]
  if (door) walls.push([x1, front[0], door[0], front[1], y0, y1], [door[1], front[0], x2, front[1], y0, y1])
  else walls.push([x1, front[0], x2, front[1], y0, y1])
  return walls
}

// Sa Pa's terraces: six levels climbing a hill, cut by one stone stairway up the front.
const SAPA_STAIRS = [-1.2, -7, 1.2, 8]
const SAPA_TERRACES = Array.from({ length: 6 }, (_, i) => ({ ellipse: [0, -12, 24 - i * 3.6, 18 - i * 2.6], y: +(0.9 * (i + 1)).toFixed(2), ...(i < 5 ? { except: SAPA_STAIRS } : {}) }))

// Bến Thành's stall blocks: four columns either side of the central hall, four rows deep.
const MARKET_STALLS = [[-15.8, -11.8], [-9.6, -5.6], [5.6, 9.6], [11.8, 15.8]].flatMap(([x1, x2]) => [[-22.6, -18.6], [-16.4, -12.4], [-8.8, -4.8], [-2.6, 0.2]].map(([z1, z2]) => [x1, z1, x2, z2, -1, 1.3]))

export const SCENES = {
  'chua-mot-cot': {
    radius: 20, ground: 'stone', spawn: [0, 13], guideAt: [3, 13.5],
    floors: [
      { rect: [-2.5, -2.5, 2.5, 2.5], y: 3.4, hollow: true }, // the shrine's platform on its pillar
      { rect: [-0.9, 2.5, 0.9, 9], y: [3.4, 0], along: 'z', steps: 17 }, // the brick stairs up from the pond's edge
    ],
    walls: [
      [-7, -7, 7, 7, -1, 0.5], // the lotus pond
      [-0.75, -0.75, 0.75, 0.75, -1, 3.4], // the pillar
      [-1.1, 2.5, -0.9, 9, -1, 4.4], [0.9, 2.5, 1.1, 9, -1, 4.4], // the stairs' side walls
      ...shell([-2.5, -2.5, 2.5, 2.5], 0.15, 3.3, 4.4, [-0.9, 0.9]), // the platform's railing
      ...shell([-1.5, -1.5, 1.5, 1.5], 0.15, 3.3, 6.2, [-0.55, 0.55]), // the shrine
      [-0.9, -1.35, 0.9, -0.8, 3.3, 5], // the altar with the Bodhisattva
    ],
    rooms: [{ rect: [-1.5, -1.5, 1.5, 1.5], y: [3, 7], roof: 'shrine' }],
    spots: [{ id: 'incense', kind: 'incense', at: [0, 0.25], y: 3.4 }, { id: 'lantern', kind: 'lantern', at: [4.5, 8.2], dir: [0, -1] }, { id: 'photo', kind: 'photo', at: [-4.5, 10.5] }],
    decor: [['bigtree', -11, -8], ['stele', 11, -7, 0.6], ['pot', -9.5, 9], ['pot', 9.5, 9], ['pot', -11, 2], ['pot', 11, 2], ['bench', -14, -2, QUARTER], ['bench', 14, -2, QUARTER], ['lamp', -6, 12], ['lamp', 6, 12]],
  },
  'ngo-mon-hue': {
    radius: 40, ground: 'stone', spawn: [0, 27],
    floors: [
      { rect: [-20, -6, 20, 2], y: 4.2, hollow: true }, // the gate's top, over its three tunnels
      { rect: [-20, 2, -12, 12], y: 4.2, hollow: true }, { rect: [12, 2, 20, 12], y: 4.2, hollow: true }, // the two wings
      { rect: [-10.5, -14, -8, -6], y: [0, 4.2], along: 'z', steps: 14 }, { rect: [8, -14, 10.5, -6], y: [0, 4.2], along: 'z', steps: 14 }, // stairs up, inside the citadel
    ],
    walls: [
      // The gate's solid base, between its tunnels; the wings.
      // (Up to a little under the top, so the last stair onto it is not a wall.)
      [-20, -6, -6.8, 2, -1, 3.7], [-4.2, -6, -1.8, 2, -1, 3.7], [1.8, -6, 4.2, 2, -1, 3.7], [6.8, -6, 20, 2, -1, 3.7],
      [-20, 2, -12, 12, -1, 3.7], [12, 2, 20, 12, -1, 3.7],
      // The citadel wall either side.
      [-40, -3.5, -20, -0.5], [20, -3.5, 40, -0.5],
      // The stairs' outer sides.
      [-10.8, -14, -10.5, -6, -1, 5.2], [-8, -14, -7.7, -6, -1, 5.2], [7.7, -14, 8, -6, -1, 5.2], [10.5, -14, 10.8, -6, -1, 5.2],
      // The balustrade along the top's edges, open at the stairs.
      [-12, 1.85, 12, 2, 4.1, 5.2], [-20, 11.85, -12, 12, 4.1, 5.2], [12, 11.85, 20, 12, 4.1, 5.2],
      [-12.15, 2, -12, 12, 4.1, 5.2], [12, 2, 12.15, 12, 4.1, 5.2], [-20, -6, -19.85, 12, 4.1, 5.2], [19.85, -6, 20, 12, 4.1, 5.2],
      [-20, -6, -10.5, -5.85, 4.1, 5.2], [-8, -6, 8, -5.85, 4.1, 5.2], [10.5, -6, 20, -5.85, 4.1, 5.2],
      // The Five Phoenix Pavilion's columns.
      ...[-10, -6, -2, 2, 6, 10].flatMap((x) => [-4.5, 0.5].map((z) => [x - 0.25, z - 0.25, x + 0.25, z + 0.25, 4.1, 10])),
    ],
    rooms: [
      { rect: [-1.8, -6, 1.8, 2], y: [-1, 4], roof: 'gate' }, { rect: [-6.8, -6, -4.2, 2], y: [-1, 4], roof: 'gate' }, { rect: [4.2, -6, 6.8, 2], y: [-1, 4], roof: 'gate' },
      { rect: [-11, -5, 11, 1], y: [4, 10], roof: 'pavilion' },
    ],
    spots: [{ id: 'drum', kind: 'drum', at: [-4, -2], y: 4.2 }, { id: 'photo', kind: 'photo', at: [16, 7], y: 4.2 }, { id: 'incense', kind: 'incense', at: [0, -12] }],
    decor: [['pond', -8, 20], ['pond', 8, 20], ['cannon', -6, 15], ['cannon', -9.5, 15], ['cannon', 6, 15], ['cannon', 9.5, 15], ['lion', -3, 13], ['lion', 3, 13],
      ['flametree', -15, 24], ['flametree', 15, 24], ['flametree', -18, -16], ['flametree', 18, -16], ['bigtree', -26, -20], ['bigtree', 26, -20], ['lamp', -5, -10], ['lamp', 5, -10]],
  },
  'cau-rong': {
    radius: 38, ground: 'grass', spawn: [0, 30],
    floors: [
      { rect: [-4, -14, 4, 14], y: 3, hollow: true }, // the deck over the Hàn river
      { rect: [-4, 14, 4, 22], y: [3, 0], along: 'z' }, { rect: [-4, -22, 4, -14], y: [0, 3], along: 'z' }, // its ramps
    ],
    walls: [
      [-38, -14, 38, 14, -1, 0.5], // the river
      [-4.3, -14, -4, 14, 2.9, 4.3], [4, -14, 4.3, 14, 2.9, 4.3], // the deck's railings
      [-4.3, 14, -4, 22, -1, 4.3], [4, 14, 4.3, 22, -1, 4.3], [-4.3, -22, -4, -14, -1, 4.3], [4, -22, 4.3, -14, -1, 4.3],
      [-0.5, -14, 0.5, 14, 2.9, 4.6], // the dragon's median
    ],
    rooms: [],
    fireAt: [0, 9.2, 15], // where the dragon's mouth breathes fire, towards the near bank
    spots: [{ id: 'fire', kind: 'fire', at: [2.2, 11], y: 3 }, { id: 'photo-deck', kind: 'photo', at: [-2.2, 0], y: 3 }, { id: 'photo', kind: 'photo', at: [-10, 20] }],
    decor: [['bench', -12, 18], ['bench', 12, 18], ['lamp', -8, 17], ['lamp', 8, 17], ['lamp', -14, 24], ['lamp', 14, 24], ['palm', -18, 16], ['palm', 18, 16], ['palm', -24, 17], ['palm', 24, 17],
      ['palm', -18, -16], ['palm', 18, -16], ['carp', -14, -20]],
  },
  'chua-cau': {
    radius: 24, ground: 'stone', spawn: [-9, 9],
    floors: [
      { rect: [-7, -1.8, 7, 1.8], y: 1.4, hollow: true }, // the covered bridge's floor
      { rect: [-2.2, 1.8, 2.2, 4.8], y: 1.4, hollow: true }, // the little temple on its north side
      { rect: [-10, -1.8, -7, 1.8], y: [0, 1.4], along: 'x', steps: 5 }, { rect: [7, -1.8, 10, 1.8], y: [1.4, 0], along: 'x', steps: 5 }, // steps at either end
    ],
    walls: [
      [-4, -24, 4, 24, -1, 0.5], // the canal
      [-19, -24, -13, 24], [13, -24, 19, 24], // the merchant houses along both streets
      [-7, -1.8, 7, -1.65, 1.3, 2.4], [-7, 1.65, -0.7, 1.8, 1.3, 2.4], [0.7, 1.65, 7, 1.8, 1.3, 2.4], // railings, open to the temple
      ...shell([-2.2, 1.8, 2.2, 4.8], 0.2, 1.3, 4.2, [-0.7, 0.7], '-z'), // the temple, its door onto the bridge
      [-1, 3.9, 1, 4.6, 1.3, 3], // its altar
      [-7, -1.8, -4, 1.8, -1, 1], [4, -1.8, 7, 1.8, -1, 1], // masonry under the bridge's ends
      [-10, -2.1, -7, -1.8, -1, 3], [-10, 1.8, -7, 2.1, -1, 3], [7, -2.1, 10, -1.8, -1, 3], [7, 1.8, 10, 2.1, -1, 3],
    ],
    rooms: [{ rect: [-7, -1.8, 7, 1.8], y: [1, 4], roof: 'bridge' }, { rect: [-2.2, 1.8, 2.2, 4.8], y: [1, 4.5], roof: 'bridge' }],
    spots: [{ id: 'incense', kind: 'incense', at: [0, 3.15], y: 1.4 }, { id: 'lantern', kind: 'lantern', at: [-5.4, -6], dir: [1, 0] }, { id: 'photo', kind: 'photo', at: [9, 7] }],
    decor: [['monkey', -10.6, -2.7, Math.PI], ['monkey', -10.6, 2.7], ['dog', 10.6, -2.7, Math.PI], ['dog', 10.6, 2.7], ['lanternstand', -11.8, -10, QUARTER], ['lanternstand', 11.8, -10, -QUARTER],
      ['stall', -11.6, 14, QUARTER], ['pot', -12.2, 5], ['pot', 12.2, 4], ['bench', 12, 14, -QUARTER]],
  },
  'thap-ba-ponagar': {
    radius: 30, ground: 'grass', spawn: [0, 25],
    floors: [
      { rect: [-14, -16, 14, 3], y: 3 }, // the hill the towers stand on
      { rect: [-2.5, 3, 2.5, 10], y: [3, 0], along: 'z', steps: 12 }, // the long stairs up from the pillar hall
    ],
    walls: [
      [-2.8, 3, -2.5, 10, -1, 4], [2.5, 3, 2.8, 10, -1, 4],
      // The Main Tower: thick brick walls, a door to the front.
      ...shell([-4, -10, 4, -2], 1.4, 2.9, 30, [-0.8, 0.8]),
      [-1.2, -8.6, 1.2, -7.3, 2.9, 6], // the goddess on her pedestal
      [-11.5, -10.5, -6.5, -5.5, 2.9, 30], [6.5, -9, 10.5, -5, 2.9, 30], [6, -15.5, 10, -11.5, 2.9, 30], // the other towers
      // The pillar hall (mandapa) at the foot of the hill.
      ...[-3.4, 3.4].flatMap((x) => [12, 14.5, 17, 19.5].map((z) => [x - 0.45, z - 0.45, x + 0.45, z + 0.45])),
    ],
    rooms: [{ rect: [-2.6, -8.6, 2.6, -2], y: [2.5, 8], roof: 'tower' }],
    spots: [{ id: 'incense', kind: 'incense', at: [0, -5.3], y: 3 }, { id: 'drum', kind: 'drum', at: [7, 16] }, { id: 'photo', kind: 'photo', at: [10, 1], y: 3 }],
    decor: [['jar', -8, 13], ['jar', 9, 22], ['rock', -13, 20], ['rock', 13, 12], ['palm', -9, 8], ['palm', 9, 8], ['palm', -11, -1, 0, 3], ['palm', 12, -3, 0, 3], ['bench', -8, 22, QUARTER]],
  },
  'cho-ben-thanh': {
    radius: 42, ground: 'stone', spawn: [0, 22],
    floors: [],
    walls: [
      // The hall's outer walls, with the clock tower's passage in front and a door each side.
      [-18, 1.6, -4, 2], [4, 1.6, 18, 2], [-4, 2, -1.8, 7], [1.8, 2, 4, 7],
      [-18, -24, -17.6, -12], [-18, -9, -17.6, 2], [17.6, -24, 18, -12], [17.6, -9, 18, 2], [-18, -24, 18, -23.6],
      ...MARKET_STALLS,
    ],
    rooms: [{ rect: [-18, -24, 18, 2], y: [-1, 8], roof: 'market' }, { rect: [-1.8, 2, 1.8, 7], y: [-1, 8], roof: 'market' }],
    spots: [{ id: 'food', kind: 'food', at: [0, -10] }, { id: 'photo', kind: 'photo', at: [8, 15] }],
    decor: [['table', -3, -20], ['table', 3, -20], ['table', -3, -15.6], ['table', 3, -15.6], ['stall', -12, 11], ['stall', 12, 11], ['cart', -7, 16, 0.5], ['cart', 14, 18, -0.5],
      ['bench', -16, 16, QUARTER], ['lamp', -6, 11], ['lamp', 6, 11], ['bigtree', -24, 8], ['bigtree', 24, 8], ['bigtree', -24, -20], ['bigtree', 24, -20]],
  },
  'trang-an': {
    radius: 34, ground: 'water', spawn: [0, 26],
    floors: [
      { rect: [-9, 18, 9, 32], y: 0.4 }, // the landing
      { rect: [-1.3, 8.5, 1.3, 18], y: 0.4 }, { rect: [-1.3, 8.5, 1.3, 11], y: [1.6, 0.4], along: 'z' }, // the boardwalk, rising…
      { rect: [-1.3, 5.5, 1.3, 8.5], y: 1.6, hollow: true }, // …over the boats' channel
      { rect: [-1.3, 3, 1.3, 5.5], y: [0.4, 1.6], along: 'z' }, { rect: [-1.3, -2, 1.3, 3], y: 0.4 },
      { rect: [-1.6, -16, 1.6, -2], y: 0.4 }, // through the cave
      { rect: [-8, -30, 8, -16], y: 0.4 }, // the temple's island
    ],
    walls: [
      [-9, -16, -1.6, -2], [1.6, -16, 9, -2], // the karst the cave runs through
      ...shell([-3, -27, 3, -21], 0.2, 0.3, 5, [-0.8, 0.8]), // the temple
      [-1.2, -26.8, 1.2, -25.8, 0.3, 3], // its altar
    ],
    rooms: [{ rect: [-1.6, -16, 1.6, -2], y: [0, 4], roof: 'cave' }, { rect: [-3, -27, 3, -21], y: [0, 5], roof: 'temple' }],
    spots: [{ id: 'lantern', kind: 'lantern', at: [-5, 19], y: 0.4, dir: [0, -1] }, { id: 'incense', kind: 'incense', at: [0, -24.6], y: 0.4 }, { id: 'photo', kind: 'photo', at: [5, -18.5], y: 0.4 }],
    decor: [['bench', -6, 28, 0, 0.4], ['bench', 6, 28, 0, 0.4], ['pot', -7, 22, 0, 0.4], ['pot', 7, 22, 0, 0.4], ['rock', 6.5, -28.5, 0, 0.4], ['lamp', -3, -18, 0, 0.4]],
  },
  'ruong-bac-thang-sa-pa': {
    radius: 30, ground: 'grass', spawn: [0, 16],
    floors: [...SAPA_TERRACES, { rect: [-1.2, -7, 1.2, 7], y: [5.4, 0], along: 'z', steps: 18 }, { rect: [-1.2, -7.6, 1.2, -6.98], y: 5.4 }],
    walls: [
      ...shell([-2.6, -15.5, 2.6, -11.5], 0.2, 5.3, 9, [-0.7, 0.7]), // a H'Mông house on the top terrace
      [-0.6, -14.2, 0.6, -13.2, 5.3, 6.2], // its hearth
    ],
    rooms: [{ rect: [-2.6, -15.5, 2.6, -11.5], y: [5, 9], roof: 'house' }],
    spots: [{ id: 'flute', kind: 'flute', at: [3.4, -9], y: 5.4 }, { id: 'photo', kind: 'photo', at: [6, -1], y: 2.7 }],
    decor: [['haystack', -10, 12], ['haystack', 11, 10], ['buffalo', -15, 14, 0.6], ['rock', 15, 13], ['bench', -6, 18]],
  },
}

for (const [id, furniture] of Object.entries(WALK_FURNITURE)) SCENES[id].decor.push(...furniture)
