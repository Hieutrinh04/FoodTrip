// Writes e2e/demo-community-seed.sql: a busy DEMO community across all
// 12 destinations — partner stays with owners and staff, a tour operator with
// guides and published tours in every city, travellers, posts and comments.
// Every name, address and phone number here is invented. Loading it into an
// online demo project is described in docs/DEMO-DATA.md.
//   node scripts/generate-demo-community.mjs
import { writeFileSync } from 'node:fs'
import { CITIES, PLACES } from '../src/data/destinations.js'
import { galleryFor, stayGalleryFor } from './tour-photo-galleries.mjs'

// No password is written into the file: whoever loads it chooses one with
//   set demo.password = '...';
// in the same psql session (see docs/DEMO-DATA.md).
const PASSWORD_SQL = "current_setting('demo.password')"
const q = (s) => (s == null ? 'null' : `'${String(s).replaceAll("'", "''")}'`)
const arr = (xs) => `array[${xs.map(q).join(',')}]::text[]`
let seq = 0
const id = (kind) => `d${kind}000000-0000-4000-8000-${String(++seq).padStart(12, '0')}`
// A deterministic pseudo-random sequence, so re-generating gives the same file.
let seed = 20261122
const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648)
const pick = (xs) => xs[Math.floor(rand() * xs.length)]

const CENTER = {
  hanoi: [21.0285, 105.8542], hoian: [15.8801, 108.338], danang: [16.0544, 108.2022], hcmc: [10.7769, 106.7009],
  dalat: [11.9404, 108.4583], hue: [16.4637, 107.5909], phuquoc: [10.2172, 103.9599], nhatrang: [12.2388, 109.1967],
  ninhbinh: [20.2506, 105.9745], cantho: [10.0452, 105.7469], sapa: [22.3364, 103.8438], phanthiet: [10.9333, 108.2833],
}

// Three invented places to stay per city: [name, type, street, stars, rooms tier].
const STAYS = {
  hanoi: [['Lantern Old Quarter Homestay', 'homestay', 'ngõ 12 Hàng Bạc, Hoàn Kiếm'], ['Hồ Gươm Boutique Hotel', 'hotel', '45 Hàng Gà, Hoàn Kiếm'], ['Tây Hồ Garden House', 'villa', '18 Quảng An, Tây Hồ']],
  hoian: [['Nhà Gỗ Riverside Homestay', 'homestay', '21 Nguyễn Phúc Chu, An Hội'], ['Faifo Lantern Hotel', 'hotel', '88 Lý Thường Kiệt, Hội An'], ['Ruộng Lúa Cẩm Thanh Villa', 'villa', 'thôn Võng Nhi, Cẩm Thanh']],
  danang: [['Sơn Trà Sea View Hotel', 'hotel', '12 Võ Văn Kiệt, Sơn Trà'], ['Cầu Rồng Hostel', 'hostel', '35 Bạch Đằng, Hải Châu'], ['An Bàng Garden Homestay', 'homestay', '7 An Thượng 2, Ngũ Hành Sơn']],
  hcmc: [['Saigon Alley Homestay', 'homestay', 'hẻm 76 Nguyễn Trãi, Quận 1'], ['Bến Thành Central Hotel', 'hotel', '102 Lê Thánh Tôn, Quận 1'], ['Thảo Điền Leafy Villa', 'villa', '15 đường số 44, Thảo Điền']],
  dalat: [['Đồi Thông Homestay', 'homestay', '9 Hoàng Hoa Thám, Phường 10'], ['Hồ Xuân Hương Boutique Hotel', 'hotel', '28 Trần Quốc Toản, Phường 1'], ['Mimosa Pine Villa', 'villa', '61 Mai Anh Đào, Phường 8']],
  hue: [['Nhà Rường Kim Long', 'homestay', '40 Kim Long, Phú Hiệp'], ['Hương Giang Riverside Hotel', 'hotel', '22 Lê Lợi, Vĩnh Ninh'], ['Vỹ Dạ Garden House', 'guesthouse', '14 Nguyễn Sinh Cung, Vỹ Dạ']],
  phuquoc: [['Dương Đông Sunset Homestay', 'homestay', '5 Trần Hưng Đạo, Dương Đông'], ['Ông Lang Beach Bungalow', 'villa', 'Ấp Ông Lang, Cửa Dương'], ['Night Market Hotel', 'hotel', '30 Bạch Đằng, Dương Đông']],
  nhatrang: [['Trần Phú Ocean Hotel', 'hotel', '96 Trần Phú, Lộc Thọ'], ['Xóm Bóng Homestay', 'homestay', '18 Đặng Tất, Vĩnh Phước'], ['Hòn Chồng Hostel', 'hostel', '3 Nguyễn Đình Chiểu, Vĩnh Phước']],
  ninhbinh: [['Tam Cốc Rice Field Homestay', 'homestay', 'thôn Văn Lâm, Ninh Hải'], ['Tràng An Valley Bungalow', 'villa', 'xóm 4, Ninh Xuân'], ['Hoa Lư Ancient Hotel', 'hotel', '15 Trần Hưng Đạo, TP. Ninh Bình']],
  cantho: [['Cồn Sơn Garden Homestay', 'homestay', 'Cồn Sơn, Bùi Hữu Nghĩa, Bình Thủy'], ['Ninh Kiều Riverside Hotel', 'hotel', '8 Hai Bà Trưng, Ninh Kiều'], ['Cái Răng Floating Lodge', 'guesthouse', '120 Lý Thái Tổ, Cái Răng']],
  sapa: [['Mường Hoa Valley Homestay', 'homestay', 'bản Lao Chải, Mường Hoa'], ['Fansipan Mist Hotel', 'hotel', '11 Mường Hoa, Sa Pa'], ['Cát Cát Wooden House', 'guesthouse', 'bản Cát Cát, San Sả Hồ']],
  phanthiet: [['Mũi Né Dune Homestay', 'homestay', '62 Huỳnh Thúc Kháng, Mũi Né'], ['Hàm Tiến Seaside Resort', 'villa', '108 Nguyễn Đình Chiểu, Hàm Tiến'], ['Phan Thiết Fishing Port Hotel', 'hotel', '24 Trưng Trắc, Phan Thiết']],
}
const ROOMS = {
  homestay: [['Phòng đôi nhìn vườn', 2, 3, 420000], ['Phòng gia đình', 4, 2, 720000], ['Giường dorm 4 người', 1, 4, 180000]],
  hostel: [['Giường dorm 6 người', 1, 12, 150000], ['Phòng đôi riêng', 2, 4, 390000], ['Phòng nhóm 4 người', 4, 2, 640000]],
  guesthouse: [['Phòng đôi tiêu chuẩn', 2, 5, 450000], ['Phòng hai giường', 2, 3, 480000], ['Phòng gia đình', 4, 2, 780000]],
  hotel: [['Superior giường đôi', 2, 10, 850000], ['Deluxe ban công', 2, 6, 1150000], ['Suite gia đình', 4, 3, 1750000]],
  villa: [['Bungalow giường đôi', 2, 4, 1200000], ['Villa 2 phòng ngủ', 4, 2, 2600000], ['Phòng đôi hướng vườn', 2, 3, 980000]],
}
const AMENITY_SETS = [
  ['wifi', 'aircon', 'breakfast', 'motorbike_rental', 'laundry'], ['wifi', 'aircon', 'front_desk_24h', 'elevator', 'non_smoking'],
  ['wifi', 'garden', 'bbq', 'kitchen', 'parking'], ['wifi', 'aircon', 'pool', 'breakfast', 'airport_shuttle', 'family_rooms'],
]
const POLICIES = ['flexible', 'moderate', 'flexible', 'strict']

// Two tours per city: [title, summary, start time, hours, price, meeting point].
const TOURS = {
  hanoi: [['Food tour phố cổ Hà Nội buổi tối', 'Đi bộ 3,5 giờ qua phố cổ: bún chả, phở cuốn, nem rán và cà phê trứng ở những quán gia đình mở mấy chục năm.', '17:30', 3.5, 650000, 'Đền Bạch Mã, 76 Hàng Buồm'], ['Sáng sớm Hồ Tây và chợ Long Biên bằng xe máy', 'Dậy sớm xem chợ đầu mối Long Biên, ăn bánh cuốn nóng, đạp quanh Hồ Tây và ghé chùa Trấn Quốc.', '05:30', 4, 720000, 'Cổng chợ Long Biên']],
  hoian: [['Hội An ăn vặt về đêm', 'Cao lầu, bánh mì, chè bắp và bánh xèo ở phố cổ khi đèn lồng lên, đi bộ có hướng dẫn viên người Hội An.', '17:00', 3, 590000, 'Chùa Cầu, Trần Phú'], ['Đạp xe làng rau Trà Quế và thúng chai Bảy Mẫu', 'Đạp xe ra làng rau, học trồng rau với nông dân, ăn trưa bánh xèo và đi thúng chai rừng dừa Bảy Mẫu.', '08:00', 5, 780000, 'Bãi xe Hội An, 2 Lê Lợi']],
  danang: [['Bình minh Sơn Trà và bánh canh chả cá', 'Xe máy lên bán đảo Sơn Trà ngắm bình minh, xem voọc chà vá rồi về ăn bánh canh chả cá ở chợ Cồn.', '05:00', 4, 690000, 'Cầu Rồng, đầu Trần Hưng Đạo']],
  hcmc: [['Sài Gòn về đêm bằng xe máy', 'Bốn quận trong một tối: ốc Quận 4, cơm tấm, bánh tráng trộn và cà phê hẻm, người địa phương chở bằng xe máy.', '18:00', 4, 750000, 'Nhà hát Thành phố, Đồng Khởi'], ['Chợ Lớn: dimsum, chùa và hiệu thuốc bắc', 'Sáng đi bộ khu người Hoa ở Quận 5, ăn dimsum, sủi cảo và ghé những hội quán trăm năm.', '07:30', 4, 680000, 'Chợ Bình Tây, Tháp Mười']],
  dalat: [['Đà Lạt ăn đêm chợ Âm Phủ', 'Bánh tráng nướng, bánh căn, sữa đậu nành và lẩu gà lá é quanh chợ Đà Lạt khi trời se lạnh.', '18:00', 3, 520000, 'Bậc thang chợ Đà Lạt'], ['Vườn dâu, đồi chè Cầu Đất và cà phê chồn', 'Nửa ngày bằng jeep qua đồi chè Cầu Đất, hái dâu trong vườn và uống cà phê ở trang trại trên đồi.', '07:30', 5, 890000, 'Hồ Xuân Hương, bờ Trần Quốc Toản']],
  hue: [['Ẩm thực cung đình và quán vỉa hè Huế', 'Bún bò, bánh khoái, các loại bánh bèo nậm lọc và chè Huế, từ quán vỉa hè đến nhà rường.', '16:30', 3.5, 560000, 'Cổng Ngọ Môn, Đại Nội'], ['Thuyền rồng sông Hương và lăng Tự Đức', 'Đi thuyền rồng lên chùa Thiên Mụ, thăm lăng Tự Đức và ăn trưa cơm hến ở Cồn Hến.', '08:00', 6, 820000, 'Bến thuyền Tòa Khâm']],
  phuquoc: [['Chợ đêm và hải sản Dương Đông', 'Bún quậy, gỏi cá trích, nhum nướng và kem cuộn ở chợ đêm Dương Đông, kết thúc ngắm hoàng hôn Dinh Cậu.', '17:00', 3, 640000, 'Dinh Cậu, Dương Đông'], ['Nhà thùng nước mắm và vườn tiêu', 'Tham quan nhà thùng nước mắm, vườn tiêu, cơ sở rượu sim rồi tắm biển Bãi Sao buổi chiều.', '08:30', 6, 790000, 'Chợ Dương Đông']],
  nhatrang: [['Nha Trang bánh căn, bún sứa và nem Ninh Hòa', 'Ba quán gia đình nổi tiếng của dân Nha Trang và ly sữa chua dẻo, đi xe máy dọc bờ biển.', '17:00', 3, 560000, 'Tháp Trầm Hương, Trần Phú'], ['Lặn ngắm san hô Hòn Mun và làng chài', 'Thuyền ra vịnh Nha Trang lặn ống thở ở Hòn Mun, ăn trưa hải sản trên bè ở làng chài.', '08:00', 7, 990000, 'Cảng Cầu Đá']],
  ninhbinh: [['Đạp xe Tam Cốc và cơm cháy dê núi', 'Đạp xe giữa đồng lúa Tam Cốc, leo Hang Múa ngắm toàn cảnh, ăn trưa cơm cháy và dê núi.', '07:30', 6, 690000, 'Bến thuyền Tam Cốc'], ['Thuyền Tràng An và cố đô Hoa Lư', 'Ngồi thuyền xuyên hang Tràng An, thăm đền vua Đinh, vua Lê ở cố đô Hoa Lư.', '08:00', 6, 760000, 'Bến thuyền Tràng An']],
  cantho: [['Chợ nổi Cái Răng lúc bình minh', 'Xuồng ra chợ nổi lúc trời sáng, ăn hủ tiếu trên ghe, ghé lò hủ tiếu và vườn trái cây.', '05:30', 5, 620000, 'Bến Ninh Kiều'], ['Miệt vườn Phong Điền và lẩu mắm', 'Đạp xe đường làng Phong Điền, hái trái cây trong vườn, học làm bánh xèo và ăn lẩu mắm.', '08:30', 6, 680000, 'Chợ Phong Điền']],
  sapa: [['Trek bản Lao Chải - Tả Van và thắng cố', 'Đi bộ 12 km qua ruộng bậc thang cùng hướng dẫn viên người H\'Mông, ăn trưa nhà dân bản Tả Van.', '08:30', 7, 850000, 'Nhà thờ Đá Sa Pa'], ['Chợ phiên Bắc Hà và rượu ngô', 'Chợ phiên Chủ nhật đông vui nhất vùng cao: thắng cố, rượu ngô Bản Phố và áo thổ cẩm.', '07:00', 8, 950000, 'Quảng trường Sa Pa']],
  phanthiet: [['Bình minh đồi cát và làng chài Mũi Né', 'Jeep ra đồi cát trắng ngắm bình minh, xem làng chài kéo lưới và ăn bánh căn Phan Thiết.', '04:30', 4, 590000, 'Cổng Mũi Né Bay, Huỳnh Thúc Kháng'], ['Hải sản Mũi Né và Suối Tiên', 'Đi bộ Suối Tiên đỏ rực chiều tà rồi ăn hải sản nướng ở bến thuyền Mũi Né.', '15:30', 4, 640000, 'Suối Tiên, Huỳnh Thúc Kháng']],
}
const OPERATORS = {
  hanoi: 'Hà Nội Phố Tours', hoian: 'Hội An Lantern Trails', danang: 'Sơn Trà Explorer', hcmc: 'Saigon Night Riders', dalat: 'Đà Lạt Sương Mù Tours',
  hue: 'Huế Xưa Tours', phuquoc: 'Đảo Ngọc Adventures', nhatrang: 'Nha Trang Bay Tours', ninhbinh: 'Tràng An Discovery', cantho: 'Miền Tây Sông Nước Tours',
  sapa: 'Sa Pa Bản Làng Trek', phanthiet: 'Mũi Né Dune Tours',
}

const FAMILY = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Huỳnh', 'Phan', 'Vũ', 'Võ', 'Đặng', 'Bùi', 'Đỗ', 'Hồ', 'Ngô', 'Dương', 'Lý']
const MIDDLE = ['Văn', 'Thị', 'Minh', 'Thu', 'Hoàng', 'Ngọc', 'Quốc', 'Thanh', 'Gia', 'Bảo', 'Hải', 'Phương']
const GIVEN = ['An', 'Bình', 'Chi', 'Dũng', 'Giang', 'Hà', 'Hải', 'Hạnh', 'Hiếu', 'Hoa', 'Hùng', 'Khánh', 'Linh', 'Long', 'Mai', 'Minh', 'Nam', 'Ngân', 'Nhung', 'Phong', 'Phúc', 'Quang', 'Quỳnh', 'Sơn', 'Tâm', 'Thảo', 'Trang', 'Trung', 'Tú', 'Vy', 'Yến', 'Đạt']
const usedNames = new Set()
function personName() {
  for (;;) { const n = `${pick(FAMILY)} ${pick(MIDDLE)} ${pick(GIVEN)}`; if (!usedNames.has(n)) { usedNames.add(n); return n } }
}
const phone = () => `09${Math.floor(10000000 + rand() * 89999999)}`

const sql = []
const accounts = []
function account(email, name) {
  const uid = id('1')
  accounts.push({ uid, email, name })
  return uid
}

const cityName = Object.fromEntries(CITIES.map((c) => [c.id, c.name.vi]))
const partnerPeople = {} // city → [{uid, name, role, org}]
const stays = []
const tours = []
const operatorOf = {} // city → { opId, guides }

// The first twelve destinations, in the order their ids were generated. New
// destinations are seeded after everything else so these ids never move.
const ORIGINAL_CITIES = ['hanoi', 'hoian', 'danang', 'hcmc', 'dalat', 'hue', 'phuquoc', 'nhatrang', 'ninhbinh', 'cantho', 'sapa', 'phanthiet']

function seedCity(city) {
  const c = city.id
  const [lat0, lng0] = CENTER[c]
  const places = PLACES.filter((p) => p.city === c)
  // Only photos of this city: a photo from elsewhere (another city's food, the
  // generic suitcase) would show travellers a place the listing is not in.
  const images = [city.image, ...places.map((p) => p.image)].filter(Boolean)
  partnerPeople[c] = []

  STAYS[c].forEach(([name, type, street], i) => {
    const owner = personName(); const staff = personName()
    const ownerId = account(`hotel-${c}-${i + 1}@demo.example.test`, owner)
    const staffId = account(`staff-${c}-${i + 1}@demo.example.test`, staff)
    const pid = id('2')
    const placeId = `ft-demo-${c}-${i + 1}`
    const lat = (lat0 + (rand() - 0.5) * 0.03).toFixed(5); const lng = (lng0 + (rand() - 0.5) * 0.03).toFixed(5)
    // Photos of the area around the stay (the booking page labels them so), never another city's food.
    const area = stayGalleryFor({ city: cityName[c], name })
    const gallery = area.length ? area : [...new Set([city.image, ...images])].filter(Boolean).slice(0, 4)
    const desc = `${name} nằm ở ${street}, ${cityName[c]}. Chủ nhà người địa phương, quen các quán ${places.filter((p) => p.category === 'food').map((p) => p.name.vi).slice(0, 2).join(' và ')} — hỏi lễ tân để được chỉ đường và giờ đông khách.`
    sql.push(`insert into public.properties(id,hotel_place_id,name,address,phone,email,property_type,city,lat,lng,description,self_listed,gallery,amenities,check_in_time,check_out_time,cancellation_policy,house_rules,contact_name,room_count,star_rating,active,inventory_enabled,terms_version,terms_accepted_at)
  values(${q(pid)},${q(placeId)},${q(name)},${q(`${street}, ${cityName[c]}`)},${q(phone())},${q(`hotel-${c}-${i + 1}@demo.example.test`)},${q(type)},${q(cityName[c])},${lat},${lng},${q(desc)},true,${arr(gallery)},${arr(AMENITY_SETS[(i + c.length) % AMENITY_SETS.length])},'14:00','12:00',${q(POLICIES[(i + c.length) % POLICIES.length])},'Không hút thuốc trong phòng. Giữ yên lặng sau 22:00.',${q(owner)},${ROOMS[type].reduce((n, r) => n + r[2], 0)},${type === 'hotel' ? 3 : 0},true,false,1,now())
  on conflict (id) do nothing;`)
    sql.push(`insert into public.property_managers(property_id,user_id,role) values(${q(pid)},${q(ownerId)},'owner') on conflict do nothing;`)
    sql.push(`insert into public.property_managers(property_id,user_id,role) values(${q(pid)},${q(staffId)},'staff') on conflict do nothing;`)
    for (const [room, cap, qty, price] of ROOMS[type]) {
      sql.push(`insert into public.room_inventory(id,property_id,name,capacity,quantity,nightly_price) values(${q(id('3'))},${q(pid)},${q(room)},${cap},${qty},${Math.round(price * (0.9 + rand() * 0.3) / 10000) * 10000}) on conflict do nothing;`)
    }
    sql.push(`insert into public.property_payouts(property_id,bank_name,account_number,account_holder) values(${q(pid)},${q(pick(['Vietcombank', 'Techcombank', 'BIDV', 'MB Bank', 'ACB']))},${q(String(Math.floor(1e11 + rand() * 9e11)))},${q(owner.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toUpperCase())}) on conflict do nothing;`)
    sql.push(`update public.properties set inventory_enabled = true where id = ${q(pid)} and not inventory_enabled;`)
    stays.push({ pid, name, city: c, ownerId, owner })
    partnerPeople[c].push({ uid: ownerId, name: owner, role: 'hotel', org: name }, { uid: staffId, name: staff, role: 'staff', org: name })
  })

  // One operator per city, its owner and two guides.
  const opOwner = personName()
  const opOwnerId = account(`tour-${c}@demo.example.test`, opOwner)
  const guides = [1, 2].map((n) => { const name = personName(); return { name, uid: account(`guide-${c}-${n}@demo.example.test`, name) } })
  const opId = id('4')
  const opPhone = phone()
  sql.push(`insert into public.tour_operators(id,applicant_id,name,contact,status,operator_type,cities,contact_name,contact_role,phone,description,terms_version,terms_accepted_at)
  values(${q(opId)},${q(opOwnerId)},${q(OPERATORS[c])},${q(`${opOwner} · ${opPhone}`)},'approved','food_tour',${arr([cityName[c]])},${q(opOwner)},'owner',${q(opPhone)},${q(`Nhóm hướng dẫn viên sinh ra và lớn lên ở ${cityName[c]}, dẫn nhóm nhỏ tối đa 10 khách đến những quán và nơi người địa phương thật sự lui tới.`)},3,now())
  on conflict (id) do nothing;`)
  sql.push(`insert into public.tour_members(operator_id,user_id,role,display_name) values(${q(opId)},${q(opOwnerId)},'owner',${q(opOwner)}) on conflict do nothing;`)
  for (const g of guides) sql.push(`insert into public.tour_members(operator_id,user_id,role,display_name) values(${q(opId)},${q(g.uid)},'guide',${q(g.name)}) on conflict do nothing;`)
  sql.push(`insert into public.tour_operator_payouts(operator_id,bank_name,account_number,account_holder) values(${q(opId)},'Vietcombank',${q(String(Math.floor(1e11 + rand() * 9e11)))},${q(opOwner.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toUpperCase())}) on conflict do nothing;`)
  operatorOf[c] = { opId, guides }
  partnerPeople[c].push({ uid: opOwnerId, name: opOwner, role: 'tour', org: OPERATORS[c] }, ...guides.map((g) => ({ uid: g.uid, name: g.name, role: 'guide', org: OPERATORS[c] })))

  TOURS[c].forEach(([title, summary, start, hours, price, meeting], ti) => {
    const tid = id('5')
    const stops = places.slice(ti, ti + 3).length >= 2 ? places.slice(ti, ti + 3) : places.slice(0, 3)
    const schedule = stops.map((p, si) => ({ title: `Chặng ${si + 1} — ${p.name.vi}`, meals: p.category === 'food' ? p.name.vi : '', body: p.shortDesc.vi }))
    // Photos of the places the tour goes (public/media/tours), never another city's food.
    const placed = galleryFor({ destination: cityName[c], title })
    const gallery = placed.length ? placed : [...new Set([...stops.map((p) => p.image).filter(Boolean), city.image])].slice(0, 5)
    sql.push(`insert into public.tours(id,operator_id,title,destination,description,meeting_point,published,summary,gallery,highlights,schedule,includes,excludes,transport,start_point,child_policy,cancel_policy,notes)
  values(${q(tid)},${q(opId)},${q(title)},${q(cityName[c])},${q(`${summary} Nhóm tối đa 10 khách, hướng dẫn viên người địa phương nói tiếng Việt và tiếng Anh.`)},${q(meeting)},false,${q(summary)},${arr(gallery)},${arr(['Nhóm nhỏ tối đa 10 khách', 'Hướng dẫn viên người địa phương', 'Quán gia đình lâu năm'])},${q(JSON.stringify(schedule))}::jsonb,${arr(['Đồ ăn và nước uống theo chương trình', 'Hướng dẫn viên', 'Bảo hiểm du lịch'])},${arr(['Đồ uống có cồn', 'Chi phí cá nhân'])},${q(hours >= 5 ? 'Xe riêng' : 'Đi bộ / xe máy')},${q(meeting)},'Trẻ dưới 6 tuổi miễn phí khi đi cùng phụ huynh.','Huỷ trước 48 giờ hoàn 100%. Trong vòng 48 giờ không hoàn tiền. Thời tiết xấu được dời ngày miễn phí.','Báo trước nếu bạn ăn chay hoặc dị ứng thực phẩm.')
  on conflict (id) do nothing;`)
    ;[1, 4, 9].forEach((day, di) => {
      const [h, m] = start.split(':').map(Number)
      const endMin = h * 60 + m + hours * 60
      const end = `${String(Math.floor(endMin / 60)).padStart(2, '0')}:${String(endMin % 60).padStart(2, '0')}`
      // Re-running moves departures nobody has booked to the coming days, so a demo loaded again always has trips this week.
      sql.push(`insert into public.tour_departures(id,tour_id,starts_at,ends_at,capacity,price,guide_id) values(${q(id('6'))},${q(tid)},((now() at time zone 'Asia/Ho_Chi_Minh')::date + ${day + ti} + time '${start}') at time zone 'Asia/Ho_Chi_Minh',((now() at time zone 'Asia/Ho_Chi_Minh')::date + ${day + ti} + time '${end}') at time zone 'Asia/Ho_Chi_Minh',10,${price},${q(guides[(di + ti) % 2].uid)}) on conflict (id) do update set starts_at = excluded.starts_at, ends_at = excluded.ends_at, status = 'open' where not exists (select 1 from public.tour_reservations r where r.departure_id = tour_departures.id);`)
    })
    sql.push(`update public.tours set published = true where id = ${q(tid)} and not published;`)
    // Children 6–11 pay 70 %; younger ones go free (matches the child policy text).
    sql.push(`update public.tours set child_price_pct = 70, child_age_min = 6, child_age_max = 11, tour_code = ${q(`${c.slice(0, 3).toUpperCase()}-${ti + 1}`)} where id = ${q(tid)};`)
    tours.push({ tid, title, city: c })
  })
}
for (const city of CITIES.filter((x) => ORIGINAL_CITIES.includes(x.id))) seedCity(city)

// Travellers who post and comment.
const travellers = Array.from({ length: 24 }, (_, i) => { const name = personName(); return { name, uid: account(`traveller-${i + 1}@demo.example.test`, name) } })

// Posts: every place gets one from a local partner and one from a traveller.
const PARTNER_POST = [
  (p, who) => `Khách ở ${who.org} hỏi nhiều nhất là ${p.category === 'food' ? 'ăn gì' : 'đi đâu'} gần đây — mình luôn chỉ ${p.name.vi}. ${p.shortDesc.vi} Đi sớm cho đỡ đông nhé.`,
  (p, who) => `Ghi chú của ${who.role === 'guide' ? 'hướng dẫn viên' : 'người địa phương'}: ${p.name.vi}. ${(p.longDesc?.vi?.split('. ').slice(0, 2).join('. ') ?? p.shortDesc.vi).replace(/\.+$/, '')}.`,
  (p) => `${p.name.vi} là điểm dừng khách đoàn mình thích nhất tuần này. ${p.shortDesc.vi} Ai ghé thì để ý giờ mở cửa ${p.hours ? `${p.hours.open}–${p.hours.close}` : 'theo mùa'}.`,
]
const TRAVELLER_POST = [
  (p) => `Hôm qua ghé ${p.name.vi}, đúng như mọi người nói: ${p.shortDesc.vi.charAt(0).toLowerCase()}${p.shortDesc.vi.slice(1)} Chấm ${Math.min(5, Math.round(p.rating ?? 4.5))}/5, sẽ quay lại.`,
  (p) => `Lần đầu đến ${cityName[p.city]}, đi ${p.name.vi} theo gợi ý trên FoodTrip. ${p.shortDesc.vi} Giá ${p.price === 1 ? 'rất mềm' : p.price === 2 ? 'vừa phải' : 'hơi cao nhưng xứng đáng'}.`,
  (p) => `Review nhanh ${p.name.vi}: không gian ${pick(['đông vui', 'mộc mạc', 'thoáng', 'nhỏ nhưng ấm cúng'])}, ${p.category === 'food' ? 'món ăn đậm vị' : 'cảnh rất đẹp'}. ${p.shortDesc.vi}`,
]
const COMMENTS = [
  'Cảm ơn bạn, mình lưu lại cho chuyến tháng sau!', 'Quán này mình ăn rồi, đúng là ngon thật.', 'Đi vào buổi sáng có đông không bạn?', 'Ghé đây nhớ gọi thêm phần nhỏ ăn thử nhé.',
  'Hôm trước mình đi, phải chờ 15 phút nhưng đáng.', 'Có chỗ gửi xe máy không bạn?', 'Bài viết có tâm quá, cảm ơn nha.', 'Mình đi cùng gia đình có trẻ nhỏ được không?',
  'Nhìn thèm quá trời.', 'Giá bây giờ có tăng không bạn?', 'Chuẩn luôn, người địa phương toàn ăn ở đây.', 'Tuần sau mình tới, sẽ thử!',
  'Ủa sao giờ mới biết chỗ này.', 'Đi tour với hướng dẫn viên ở đây vui lắm, recommend.', 'Mình thấy nên đi trước 7 giờ sáng cho mát.',
]
const posts = []
let minutesAgo = 20
function seedPosts(places) {
 const added = []
 for (const p of places) {
  const local = partnerPeople[p.city]
  const authors = [pick(local), pick(travellers)]
  authors.forEach((who, k) => {
    const pid = id('7')
    const body = (k === 0 ? pick(PARTNER_POST)(p, who) : pick(TRAVELLER_POST)(p)).slice(0, 2900)
    const [lat0, lng0] = CENTER[p.city]
    const jlat = (lat0 + (rand() - 0.5) * 0.02).toFixed(5); const jlng = (lng0 + (rand() - 0.5) * 0.02).toFixed(5)
    minutesAgo += Math.floor(rand() * 180) + 25
    sql.push(`insert into public.community_posts(id,user_id,author_name,body,place_name,address,lat,lng)
  values(${q(pid)},${q(who.uid)},${q(who.name)},${q(body)},${q(p.name.vi)},${q(p.address.vi)},
    coalesce((select k.lat from public.known_places k where k.name ilike ${q(`%${p.name.vi}%`)} limit 1), ${jlat}),
    coalesce((select k.lng from public.known_places k where k.name ilike ${q(`%${p.name.vi}%`)} limit 1), ${jlng}))
  on conflict (id) do update set body = excluded.body;`)
    // The validation trigger stamps a new post "now" and allows 5 a minute per
    // author: date it back at once, as if posted over the last weeks.
    sql.push(`update public.community_posts set created_at = now() - interval '${minutesAgo} minutes', updated_at = now() - interval '${minutesAgo} minutes' where id = ${q(pid)};`)
    posts.push({ pid, minutesAgo })
    added.push({ pid, minutesAgo })
  })
 }
 return added
}
// Comments, spread over every account so nobody hits the 20-a-minute limit.
let commenter = 0
function seedComments(forPosts, everyone) {
 for (const post of forPosts) {
  const n = 1 + Math.floor(rand() * 3)
  for (let i = 0; i < n; i++) {
    const who = everyone[commenter++ % everyone.length]
    const cid = id('8')
    sql.push(`insert into public.community_comments(id,post_id,user_id,author_name,body) values(${q(cid)},${q(post.pid)},${q(who.uid)},${q(who.name)},${q(pick(COMMENTS))}) on conflict (id) do nothing;`)
    sql.push(`update public.community_comments set created_at = now() - interval '${Math.max(1, post.minutesAgo - 5 - i * 7)} minutes' where id = ${q(cid)};`)
  }
 }
}
seedComments(seedPosts(PLACES.filter((p) => ORIGINAL_CITIES.includes(p.city))), [...travellers, ...Object.values(partnerPeople).flat()])
// ── A multi-day tour priced like a travel agency's: lodging standards, child
// rate, single supplement, a departure every day for two weeks. Written last
// so that every id above stays the same between versions of this script.
{
  const { opId, guides } = operatorOf.cantho
  const tid = id('9')
  const schedule = [
    { title: 'Ngày 1 — TP.HCM · Mỹ Tho · Bến Tre · Cần Thơ', meals: 'Ăn sáng, trưa, tối',
      body: '07:00 Xe đón tại Quận 1, ăn sáng trên đường.\n09:30 Đi thuyền trên sông Tiền, ghé cù lao trồng trái cây, nghe đờn ca tài tử.\n11:30 Đi xuồng ba lá trong rạch dừa nước, ăn trưa cá tai tượng chiên xù ở Bến Tre.\n14:00 Thăm lò kẹo dừa, đi xe ngựa đường làng.\n17:30 Về Cần Thơ nhận phòng khách sạn.\n19:00 Ăn tối và dạo bến Ninh Kiều.' },
    { title: 'Ngày 2 — Chợ nổi Cái Răng · Phong Điền · TP.HCM', meals: 'Ăn sáng, trưa',
      body: '05:30 Đi xuồng ra chợ nổi Cái Răng, ăn hủ tiếu trên ghe.\n08:00 Ghé lò hủ tiếu, vườn trái cây Phong Điền.\n11:30 Trả phòng, ăn trưa lẩu mắm.\n13:00 Khởi hành về TP.HCM, dự kiến tới Quận 1 lúc 17:00.' },
  ]
  sql.push(`insert into public.tours(id,operator_id,title,destination,description,meeting_point,published,summary,gallery,highlights,schedule,includes,excludes,transport,start_point,child_policy,cancel_policy,notes,tour_code,child_price_pct,child_age_min,child_age_max,lodging,lodging_options)
  values(${q(tid)},${q(opId)},'Miền Tây 2 ngày 1 đêm: Mỹ Tho – Bến Tre – Cần Thơ – chợ nổi Cái Răng','Cần Thơ',
    'Hai ngày đi xe từ TP.HCM về miền Tây: thuyền trên sông Tiền, xuồng ba lá rạch dừa, xe ngựa đường làng, một đêm ở Cần Thơ và chợ nổi Cái Răng lúc bình minh. Ăn theo chương trình 5 bữa với các món đặc sản miền sông nước.',
    'Văn phòng Miền Tây Sông Nước Tours, Quận 1, TP.HCM',false,
    'Tour 2 ngày 1 đêm từ TP.HCM: Mỹ Tho, Bến Tre, nghỉ đêm Cần Thơ, chợ nổi Cái Răng và miệt vườn Phong Điền. Chọn khách sạn 3 hoặc 4 sao.',
    ${arr(['/media/cities/cantho.jpg', '/media/cities/chaudoc.jpg'])},
    ${arr(['Chợ nổi Cái Răng lúc bình minh', 'Xuồng ba lá trong rạch dừa nước', 'Một đêm ở bến Ninh Kiều'])},
    ${q(JSON.stringify(schedule))}::jsonb,
    ${arr(['Xe du lịch máy lạnh đưa đón', 'Khách sạn 1 đêm theo hạng đã chọn (2–3 khách/phòng)', '5 bữa ăn theo chương trình', 'Thuyền, xuồng, xe ngựa và vé tham quan', 'Hướng dẫn viên suốt tuyến', 'Bảo hiểm du lịch'])},
    ${arr(['Ăn uống ngoài chương trình', 'Chi phí cá nhân', 'Phụ thu phòng đơn'])},
    'Xe du lịch + thuyền','TP.HCM (Quận 1)',
    'Trẻ dưới 4 tuổi miễn phí, ngủ chung với bố mẹ (tối đa 1 bé / 1 người lớn). Trẻ 4–11 tuổi tính 75% giá người lớn, có suất ăn và ghế riêng. Từ 12 tuổi tính như người lớn.',
    'Huỷ trước 7 ngày hoàn 100%. Từ 3 đến 7 ngày hoàn 50%. Trong vòng 3 ngày không hoàn tiền.',
    'Mang theo giấy tờ tuỳ thân để nhận phòng. Báo trước nếu ăn chay để đổi thực đơn.',
    'MT-2N1D',75,4,11,'1 đêm tại Cần Thơ, 2–3 khách/phòng.',
    ${q(JSON.stringify([{ name: 'Khách sạn 3 sao', extra: 0, single: 250000 }, { name: 'Khách sạn 4 sao', extra: 200000, single: 400000 }]))}::jsonb)
  on conflict (id) do nothing;`)
  for (let day = 1; day <= 14; day++) {
    sql.push(`insert into public.tour_departures(id,tour_id,starts_at,ends_at,capacity,price,guide_id) values(${q(id('9'))},${q(tid)},((now() at time zone 'Asia/Ho_Chi_Minh')::date + ${day} + time '07:00') at time zone 'Asia/Ho_Chi_Minh',((now() at time zone 'Asia/Ho_Chi_Minh')::date + ${day + 1} + time '17:00') at time zone 'Asia/Ho_Chi_Minh',25,1600000,${q(guides[day % 2].uid)}) on conflict (id) do update set starts_at = excluded.starts_at, ends_at = excluded.ends_at, status = 'open' where not exists (select 1 from public.tour_reservations r where r.departure_id = tour_departures.id);`)
  }
  sql.push(`update public.tours set published = true where id = ${q(tid)} and not published;`)
  tours.push({ tid, title: 'Miền Tây 2 ngày 1 đêm', city: 'cantho' })
}

// ── More multi-day tours, one per other destination, priced the same way.
// Appended after everything above so existing ids never shift. Each entry:
// [city, code, title, summary, start point, meeting point, start time, days,
//  base price, lodging note, [[standard, extra, single]…], highlights, [[day title, meals, body]…]]
const MULTI_DAY = [
  ['hanoi', 'HN-HL2N', 'Hà Nội – Vịnh Hạ Long 2 ngày 1 đêm ngủ du thuyền', 'Xe từ phố cổ ra Hạ Long, một đêm trên du thuyền giữa vịnh, chèo kayak hang Luồn, học nấu nem và ngắm bình minh trên boong.', 'Hà Nội (phố cổ)', 'Nhà hát Lớn Hà Nội, 1 Tràng Tiền', '07:30', 2, 2450000, '1 đêm trên du thuyền, cabin 2 khách có ban công.', [['Du thuyền 3 sao', 0, 900000], ['Du thuyền 5 sao', 1200000, 1500000]], ['Ngủ đêm giữa vịnh', 'Chèo kayak hang Luồn', 'Lớp nấu nem trên tàu'],
    [['Ngày 1 — Hà Nội · Hạ Long · lên du thuyền', 'Ăn trưa, tối', '07:30 Đón tại phố cổ.\n11:30 Lên du thuyền, ăn trưa hải sản.\n14:00 Hang Sửng Sốt, chèo kayak hang Luồn.\n18:00 Lớp nấu nem, ăn tối trên boong.'], ['Ngày 2 — Bình minh trên vịnh · về Hà Nội', 'Ăn sáng, trưa', '06:00 Tập thái cực quyền trên boong.\n08:00 Thăm làng chài Vung Viêng.\n11:00 Ăn trưa, trả cabin.\n17:30 Về tới Hà Nội.']]],
  ['hoian', 'HA-CLC2N', 'Hội An – Cù Lao Chàm 2 ngày 1 đêm', 'Cano ra Cù Lao Chàm lặn ngắm san hô, ngủ homestay trên đảo, chiều về phố cổ thả đèn hoa đăng.', 'Hội An', 'Bến Cửa Đại, Hội An', '08:00', 2, 1750000, '1 đêm trên đảo Cù Lao Chàm.', [['Homestay trên đảo', 0, 300000], ['Bungalow nhìn biển', 450000, 600000]], ['Lặn ống thở san hô', 'Một đêm trên đảo', 'Thả đèn hoa đăng sông Hoài'],
    [['Ngày 1 — Cửa Đại · Cù Lao Chàm', 'Ăn trưa, tối', '08:00 Cano ra đảo.\n09:30 Lặn ngắm san hô Bãi Xếp.\n12:00 Ăn trưa hải sản.\n15:00 Thăm chùa Hải Tạng, giếng cổ.\n19:00 Ăn tối nướng bên bãi biển.'], ['Ngày 2 — Đảo · phố cổ Hội An', 'Ăn sáng, trưa', '07:00 Đi bộ rừng ven đảo.\n10:00 Cano về Cửa Đại.\n12:00 Ăn trưa cao lầu.\n17:30 Thả đèn hoa đăng, kết thúc tour.']]],
  ['danang', 'DN-BN3N', 'Đà Nẵng – Bà Nà – Hội An 3 ngày 2 đêm', 'Ba ngày trọn miền Trung: bán đảo Sơn Trà, cáp treo Bà Nà và Cầu Vàng, phố cổ Hội An về đêm.', 'Đà Nẵng', 'Sân bay Đà Nẵng hoặc khách sạn trung tâm', '08:00', 3, 3290000, '2 đêm tại Đà Nẵng, 2 khách/phòng.', [['Khách sạn 3 sao', 0, 700000], ['Khách sạn 4 sao gần biển', 650000, 1100000]], ['Cầu Vàng Bà Nà', 'Phố cổ Hội An về đêm', 'Chùa Linh Ứng Sơn Trà'],
    [['Ngày 1 — Sơn Trà · Ngũ Hành Sơn', 'Ăn trưa, tối', '08:00 Đón khách.\n09:00 Chùa Linh Ứng, ngắm vịnh Đà Nẵng.\n14:00 Ngũ Hành Sơn, làng đá Non Nước.\n19:00 Ăn tối hải sản Mỹ Khê.'], ['Ngày 2 — Bà Nà Hills', 'Ăn sáng, trưa', '08:00 Lên Bà Nà bằng cáp treo.\n09:30 Cầu Vàng, làng Pháp.\n12:00 Ăn trưa buffet.\n16:00 Về khách sạn tự do.'], ['Ngày 3 — Hội An', 'Ăn sáng, trưa', '08:00 Đi Hội An.\n09:00 Chùa Cầu, hội quán Phúc Kiến.\n12:00 Ăn trưa cơm gà.\n15:00 Tiễn khách.']]],
  ['hcmc', 'SG-VT2N', 'Sài Gòn – Vũng Tàu 2 ngày 1 đêm', 'Cuối tuần ra biển gần Sài Gòn: tượng Chúa Kitô, ngọn hải đăng, bánh khọt và hải sản chợ Xóm Lưới.', 'TP.HCM', 'Nhà hát Thành phố, Đồng Khởi, Quận 1', '07:00', 2, 1690000, '1 đêm tại Vũng Tàu, 2–3 khách/phòng.', [['Khách sạn 3 sao', 0, 350000], ['Resort 4 sao Bãi Sau', 500000, 700000]], ['Bánh khọt Gốc Vú Sữa', 'Ngọn hải đăng Vũng Tàu', 'Hải sản chợ Xóm Lưới'],
    [['Ngày 1 — Sài Gòn · Vũng Tàu', 'Ăn trưa, tối', '07:00 Khởi hành từ Quận 1.\n10:00 Tượng Chúa Kitô, Bạch Dinh.\n12:00 Ăn trưa bánh khọt.\n15:00 Tắm biển Bãi Sau.\n19:00 Hải sản chợ Xóm Lưới.'], ['Ngày 2 — Hải đăng · về Sài Gòn', 'Ăn sáng, trưa', '06:00 Ngắm bình minh ở hải đăng.\n09:00 Chợ hải sản khô.\n12:00 Ăn trưa, trả phòng.\n16:00 Về tới Quận 1.']]],
  ['dalat', 'DL-3N2D', 'Đà Lạt 3 ngày 2 đêm: Langbiang – đồi chè Cầu Đất – thác Datanla', 'Ba ngày se lạnh: jeep lên đỉnh Langbiang, đồi chè Cầu Đất lúc sương sớm, máng trượt thác Datanla và chợ đêm Đà Lạt.', 'Đà Lạt', 'Quảng trường Lâm Viên, Đà Lạt', '08:00', 3, 2790000, '2 đêm tại Đà Lạt, 2 khách/phòng.', [['Homestay đồi thông', 0, 500000], ['Khách sạn 4 sao trung tâm', 600000, 900000]], ['Đỉnh Langbiang bằng jeep', 'Đồi chè Cầu Đất', 'Máng trượt Datanla'],
    [['Ngày 1 — Langbiang · làng Cù Lần', 'Ăn trưa, tối', '08:00 Đón khách.\n09:00 Jeep lên đỉnh Langbiang.\n13:00 Làng Cù Lần, đi bộ rừng thông.\n19:00 Lẩu gà lá é, dạo chợ đêm.'], ['Ngày 2 — Cầu Đất · vườn dâu', 'Ăn sáng, trưa', '05:30 Săn mây đồi chè Cầu Đất.\n09:00 Vườn dâu tây.\n12:00 Ăn trưa.\n15:00 Tự do khám phá.'], ['Ngày 3 — Datanla · tiễn khách', 'Ăn sáng, trưa', '08:00 Máng trượt thác Datanla.\n10:30 Thiền viện Trúc Lâm.\n12:00 Ăn trưa, tiễn khách.']]],
  ['hue', 'HUE-PN2N', 'Huế – Phong Nha 2 ngày 1 đêm', 'Từ cố đô Huế ra Phong Nha – Kẻ Bàng: thuyền vào động Phong Nha, động Thiên Đường dài nhất châu Á.', 'Huế', 'Cổng Ngọ Môn, Đại Nội Huế', '07:00', 2, 2150000, '1 đêm tại Phong Nha, 2 khách/phòng.', [['Homestay ven sông Son', 0, 300000], ['Resort 4 sao Phong Nha', 550000, 800000]], ['Động Phong Nha bằng thuyền', 'Động Thiên Đường', 'Đêm yên tĩnh bên sông Son'],
    [['Ngày 1 — Huế · Phong Nha', 'Ăn trưa, tối', '07:00 Khởi hành từ Huế.\n11:30 Ăn trưa tại Phong Nha.\n13:30 Thuyền sông Son vào động Phong Nha.\n19:00 Ăn tối gà nướng.'], ['Ngày 2 — Động Thiên Đường · về Huế', 'Ăn sáng, trưa', '08:00 Động Thiên Đường.\n12:00 Ăn trưa.\n13:30 Về Huế, dự kiến 17:30.']]],
  ['phuquoc', 'PQ-3N2D', 'Phú Quốc 3 ngày 2 đêm: Nam đảo – câu cá lặn ngắm san hô – chợ đêm', 'Ba ngày đảo ngọc: cano 4 đảo phía Nam, câu cá và lặn ngắm san hô, nhà thùng nước mắm, hoàng hôn Dinh Cậu và chợ đêm.', 'Phú Quốc', 'Sân bay Phú Quốc hoặc khách sạn Dương Đông', '08:30', 3, 3390000, '2 đêm tại Phú Quốc, 2 khách/phòng.', [['Khách sạn 3 sao Dương Đông', 0, 800000], ['Resort 4 sao Bãi Trường', 900000, 1400000]], ['Cano 4 đảo phía Nam', 'Lặn ngắm san hô', 'Chợ đêm Dương Đông'],
    [['Ngày 1 — Bắc đảo · Dinh Cậu', 'Ăn trưa, tối', '08:30 Đón khách.\n09:30 Vườn tiêu, nhà thùng nước mắm.\n12:00 Ăn trưa bún quậy.\n17:30 Hoàng hôn Dinh Cậu, chợ đêm.'], ['Ngày 2 — Cano 4 đảo', 'Ăn sáng, trưa', '08:00 Cano ra Hòn Móng Tay, Hòn Gầm Ghì.\n10:00 Lặn ngắm san hô, câu cá.\n12:30 Ăn trưa trên đảo.\n16:00 Về khách sạn.'], ['Ngày 3 — Bãi Sao · tiễn khách', 'Ăn sáng, trưa', '08:00 Tắm biển Bãi Sao.\n12:00 Ăn trưa, tiễn khách.']]],
  ['nhatrang', 'NT-3N2D', 'Nha Trang 3 ngày 2 đêm: 4 đảo – tắm bùn – Tháp Bà Ponagar', 'Ba ngày biển Nha Trang: cano 4 đảo, tắm bùn khoáng nóng, Tháp Bà Ponagar và ẩm thực bánh căn, bún sứa.', 'Nha Trang', 'Tháp Trầm Hương, Trần Phú', '08:00', 3, 2990000, '2 đêm tại Nha Trang, 2 khách/phòng.', [['Khách sạn 3 sao', 0, 650000], ['Khách sạn 4 sao mặt biển', 700000, 1100000]], ['Cano 4 đảo', 'Tắm bùn khoáng', 'Bánh căn, bún sứa'],
    [['Ngày 1 — Tháp Bà · chợ Đầm', 'Ăn trưa, tối', '08:00 Đón khách.\n09:00 Tháp Bà Ponagar.\n11:00 Chợ Đầm.\n19:00 Ăn tối bánh căn, nem Ninh Hòa.'], ['Ngày 2 — Cano 4 đảo', 'Ăn sáng, trưa', '08:00 Hòn Mun lặn ngắm san hô.\n12:00 Ăn trưa trên bè.\n15:00 Bãi Tranh tắm biển.'], ['Ngày 3 — Tắm bùn · tiễn khách', 'Ăn sáng, trưa', '08:30 Tắm bùn khoáng nóng.\n12:00 Ăn trưa bún sứa, tiễn khách.']]],
  ['ninhbinh', 'NB-2N1D', 'Hà Nội – Ninh Bình 2 ngày 1 đêm: Tràng An – Hang Múa – Bái Đính', 'Hai ngày non nước Ninh Bình: thuyền Tràng An, leo Hang Múa ngắm Tam Cốc, chùa Bái Đính và đạp xe làng quê.', 'Hà Nội', 'Nhà hát Lớn Hà Nội, 1 Tràng Tiền', '07:30', 2, 1890000, '1 đêm tại Tam Cốc, 2 khách/phòng.', [['Homestay giữa đồng lúa', 0, 300000], ['Resort 4 sao Tràng An', 600000, 900000]], ['Thuyền Tràng An', 'Hang Múa lúc hoàng hôn', 'Chùa Bái Đính'],
    [['Ngày 1 — Hà Nội · Bái Đính · Tràng An', 'Ăn trưa, tối', '07:30 Đón tại Hà Nội.\n10:00 Chùa Bái Đính.\n12:00 Ăn trưa cơm cháy dê núi.\n14:00 Thuyền Tràng An.\n19:00 Ăn tối tại homestay.'], ['Ngày 2 — Hang Múa · Tam Cốc · về Hà Nội', 'Ăn sáng, trưa', '07:00 Leo Hang Múa.\n09:00 Đạp xe Tam Cốc.\n12:00 Ăn trưa.\n14:00 Về Hà Nội, dự kiến 16:30.']]],
  ['cantho', 'CT-CD3N', 'Cần Thơ – Châu Đốc – rừng tràm Trà Sư 3 ngày 2 đêm', 'Ba ngày miền Tây sông nước: chợ nổi Cái Răng, miếu Bà Chúa Xứ núi Sam, rừng tràm Trà Sư mùa nước nổi.', 'Cần Thơ', 'Bến Ninh Kiều, Cần Thơ', '06:00', 3, 2690000, '1 đêm Cần Thơ, 1 đêm Châu Đốc, 2 khách/phòng.', [['Khách sạn 3 sao', 0, 550000], ['Khách sạn 4 sao', 450000, 850000]], ['Chợ nổi Cái Răng', 'Rừng tràm Trà Sư', 'Núi Sam, Châu Đốc'],
    [['Ngày 1 — Chợ nổi · vườn trái cây', 'Ăn trưa, tối', '06:00 Chợ nổi Cái Răng.\n09:00 Lò hủ tiếu, vườn trái cây.\n12:00 Ăn trưa.\n19:00 Du thuyền Ninh Kiều.'], ['Ngày 2 — Châu Đốc · núi Sam', 'Ăn sáng, trưa, tối', '07:00 Đi Châu Đốc.\n11:00 Miếu Bà Chúa Xứ, núi Sam.\n12:30 Ăn trưa bún cá.\n19:00 Lẩu mắm.'], ['Ngày 3 — Rừng tràm Trà Sư', 'Ăn sáng, trưa', '07:00 Xuồng vào rừng tràm.\n12:00 Ăn trưa, về Cần Thơ.']]],
  ['sapa', 'SP-3N2D', 'Hà Nội – Sa Pa 3 ngày 2 đêm: Fansipan – bản Cát Cát – Tả Van', 'Ba ngày vùng cao: cáp treo lên đỉnh Fansipan, bản Cát Cát, trek Lao Chải – Tả Van và ẩm thực thắng cố, cá hồi.', 'Hà Nội', 'Phố cổ Hà Nội (đón tận khách sạn)', '06:30', 3, 3190000, '2 đêm tại Sa Pa, 2 khách/phòng.', [['Homestay bản Tả Van', 0, 400000], ['Khách sạn 4 sao thị trấn', 700000, 1000000]], ['Đỉnh Fansipan', 'Trek bản Lao Chải – Tả Van', 'Lẩu cá hồi Sa Pa'],
    [['Ngày 1 — Hà Nội · Sa Pa · bản Cát Cát', 'Ăn trưa, tối', '06:30 Xe giường nằm lên Sa Pa.\n12:00 Ăn trưa.\n14:00 Bản Cát Cát.\n19:00 Lẩu cá hồi.'], ['Ngày 2 — Fansipan', 'Ăn sáng, trưa', '08:00 Cáp treo lên đỉnh Fansipan.\n12:30 Ăn trưa.\n15:00 Tự do dạo thị trấn.'], ['Ngày 3 — Lao Chải · Tả Van · về Hà Nội', 'Ăn sáng, trưa', '08:00 Trek 10 km qua ruộng bậc thang.\n12:00 Ăn trưa nhà dân.\n14:00 Về Hà Nội, dự kiến 20:00.']]],
  ['phanthiet', 'MN-2N1D', 'Sài Gòn – Mũi Né 2 ngày 1 đêm: đồi cát bay – Bàu Trắng – làng chài', 'Hai ngày biển Mũi Né: jeep đồi cát Bàu Trắng lúc bình minh, Suối Tiên, làng chài và hải sản nướng.', 'TP.HCM', 'Nhà hát Thành phố, Đồng Khởi, Quận 1', '06:30', 2, 1990000, '1 đêm tại Mũi Né, 2–3 khách/phòng.', [['Khách sạn 3 sao', 0, 400000], ['Resort 4 sao ven biển', 650000, 900000]], ['Jeep đồi cát Bàu Trắng', 'Suối Tiên', 'Hải sản làng chài'],
    [['Ngày 1 — Sài Gòn · Mũi Né', 'Ăn trưa, tối', '06:30 Khởi hành từ Quận 1.\n11:30 Nhận phòng, ăn trưa.\n15:00 Suối Tiên, đồi cát đỏ.\n19:00 Hải sản nướng.'], ['Ngày 2 — Bàu Trắng · làng chài · về Sài Gòn', 'Ăn sáng, trưa', '04:30 Jeep ra Bàu Trắng ngắm bình minh.\n08:00 Làng chài Mũi Né.\n12:00 Ăn trưa, trả phòng.\n17:30 Về tới Sài Gòn.']]],
]
function seedMultiDay([c, code, title, summary, startPoint, meeting, start, days, price, lodgingNote, options, highlights, plan]) {
  const { opId, guides } = operatorOf[c]
  const tid = id('9')
  const city = CITIES.find((x) => x.id === c)
  const own = PLACES.filter((p) => p.city === c).map((p) => p.image).filter(Boolean)
  const placed = galleryFor({ destination: city.name.vi, title, highlights })
  const gallery = placed.length ? placed : [...new Set([city.image, ...own])].filter(Boolean).slice(0, 5)
  const schedule = plan.map(([dayTitle, meals, body]) => ({ title: dayTitle, meals, body }))
  sql.push(`insert into public.tours(id,operator_id,title,destination,description,meeting_point,published,summary,gallery,highlights,schedule,includes,excludes,transport,start_point,child_policy,cancel_policy,notes,tour_code,child_price_pct,child_age_min,child_age_max,lodging,lodging_options)
  values(${q(tid)},${q(opId)},${q(title)},${q(cityName[c])},${q(`${summary} Tour ${days} ngày ${days - 1} đêm, khởi hành hằng ngày, nhóm tối đa 25 khách, hướng dẫn viên suốt tuyến.`)},${q(meeting)},false,${q(summary)},
    ${arr(gallery)},${arr(highlights)},${q(JSON.stringify(schedule))}::jsonb,
    ${arr(['Xe du lịch máy lạnh đưa đón', `Lưu trú ${days - 1} đêm theo hạng đã chọn`, 'Ăn uống theo chương trình', 'Vé tham quan theo chương trình', 'Hướng dẫn viên suốt tuyến', 'Bảo hiểm du lịch'])},
    ${arr(['Ăn uống ngoài chương trình', 'Chi phí cá nhân', 'Phụ thu phòng đơn'])},
    ${q(days >= 3 ? 'Xe du lịch + phương tiện địa phương' : 'Xe du lịch')},${q(startPoint)},
    'Trẻ dưới 4 tuổi miễn phí, ngủ chung với bố mẹ (tối đa 1 bé / 1 người lớn). Trẻ 4–11 tuổi tính 75% giá người lớn, có suất ăn và ghế riêng. Từ 12 tuổi tính như người lớn.',
    'Huỷ trước 7 ngày hoàn 100%. Từ 3 đến 7 ngày hoàn 50%. Trong vòng 3 ngày không hoàn tiền.',
    'Mang theo giấy tờ tuỳ thân để nhận phòng. Báo trước nếu ăn chay hoặc dị ứng để đổi thực đơn.',
    ${q(code)},75,4,11,${q(lodgingNote)},
    ${q(JSON.stringify(options.map(([name, extra, single]) => ({ name, extra, single }))))}::jsonb)
  on conflict (id) do nothing;`)
  const [h, m] = start.split(':').map(Number)
  for (let day = 1; day <= 14; day++) {
    // Ends on the last day at 17:30 (or 2 hours after a late start).
    const endHour = Math.max(17, Math.min(23, h + 2))
    sql.push(`insert into public.tour_departures(id,tour_id,starts_at,ends_at,capacity,price,guide_id) values(${q(id('9'))},${q(tid)},((now() at time zone 'Asia/Ho_Chi_Minh')::date + ${day} + time '${start}') at time zone 'Asia/Ho_Chi_Minh',((now() at time zone 'Asia/Ho_Chi_Minh')::date + ${day + days - 1} + time '${String(endHour).padStart(2, '0')}:${String(m === 0 ? 30 : m).padStart(2, '0')}') at time zone 'Asia/Ho_Chi_Minh',25,${price},${q(guides[day % 2].uid)}) on conflict (id) do update set starts_at = excluded.starts_at, ends_at = excluded.ends_at, status = 'open' where not exists (select 1 from public.tour_reservations r where r.departure_id = tour_departures.id);`)
  }
  sql.push(`update public.tours set published = true where id = ${q(tid)} and not published;`)
  tours.push({ tid, title, city: c })
}
MULTI_DAY.forEach(seedMultiDay)

// ── Ten more destinations, seeded last so every id above stays put ──────────
Object.assign(CENTER, {
  halong: [20.9599, 107.0425], haiphong: [20.8449, 106.6881], hagiang: [22.8233, 104.9836], quangbinh: [17.4689, 106.6223],
  quynhon: [13.7829, 109.2196], phuyen: [13.0955, 109.3209], buonmathuot: [12.6667, 108.05], vungtau: [10.346, 107.0843],
  chaudoc: [10.7009, 105.1167], condao: [8.6833, 106.6],
})
Object.assign(STAYS, {
  halong: [['Bãi Cháy Bay View Hotel', 'hotel', '28 Hạ Long, Bãi Cháy'], ['Hòn Gai Homestay', 'homestay', '15 Cao Thắng, Hòn Gai']],
  haiphong: [['Cát Bà Garden Homestay', 'homestay', 'Núi Ngọc, thị trấn Cát Bà'], ['Lạch Tray Central Hotel', 'hotel', '62 Lạch Tray, Ngô Quyền']],
  hagiang: [['Đồng Văn Stone House', 'homestay', 'Phố cổ Đồng Văn'], ['Hà Giang Riverside Hostel', 'hostel', '18 Nguyễn Thái Học, TP. Hà Giang']],
  quangbinh: [['Phong Nha Riverside Homestay', 'homestay', 'Thôn Xuân Tiến, Sơn Trạch'], ['Nhật Lệ Beach Hotel', 'hotel', '45 Trương Pháp, Đồng Hới']],
  quynhon: [['Eo Gió Seaside Homestay', 'homestay', 'Thôn Lý Hưng, Nhơn Lý'], ['Quy Nhơn Ocean Hotel', 'hotel', '120 An Dương Vương, Quy Nhơn']],
  phuyen: [['Tuy Hòa Beach Hotel', 'hotel', '88 Độc Lập, Tuy Hòa'], ['Gành Đá Đĩa Homestay', 'homestay', 'Thôn Phú Thường, An Ninh Đông']],
  buonmathuot: [['Coffee Hill Homestay', 'homestay', '22 Y Wang, Buôn Ma Thuột'], ['Ban Mê Central Hotel', 'hotel', '35 Lê Thánh Tông, Buôn Ma Thuột']],
  vungtau: [['Bãi Sau Sea Breeze Hotel', 'hotel', '150 Thùy Vân, Vũng Tàu'], ['Núi Lớn Garden Villa', 'villa', '12 Trần Phú, Vũng Tàu']],
  chaudoc: [['Núi Sam Homestay', 'homestay', 'Phường Núi Sam, Châu Đốc'], ['Châu Đốc River Hotel', 'hotel', '5 Lê Lợi, Châu Đốc']],
  condao: [['Côn Sơn Bungalow', 'villa', '8 Nguyễn Đức Thuận, Côn Sơn'], ['Đầm Trầu Homestay', 'homestay', 'Khu Cỏ Ống, Côn Đảo']],
})
Object.assign(OPERATORS, {
  halong: 'Hạ Long Bay Explorer', haiphong: 'Cát Bà Adventure', hagiang: 'Hà Giang Loop Tours', quangbinh: 'Phong Nha Discovery',
  quynhon: 'Quy Nhơn Biển Xanh Tours', phuyen: 'Phú Yên Hoa Vàng Tours', buonmathuot: 'Ban Mê Coffee Trails', vungtau: 'Vũng Tàu Weekend Tours',
  chaudoc: 'An Giang Sông Nước Tours', condao: 'Côn Đảo Biển Xanh',
})
Object.assign(TOURS, {
  halong: [['Ăn sáng chợ Hạ Long và chả mực giã tay', 'Đi chợ Hạ Long 1 cùng người địa phương, xem giã chả mực, ăn bánh cuốn chả mực và bún bề bề.', '06:30', 3, 490000, 'Cổng chợ Hạ Long 1, Bạch Đằng']],
  haiphong: [['Hải Phòng ăn vặt: bánh đa cua, nem cua bể, bánh mì cay', 'Một buổi chiều đi bộ và xe máy qua các quán quen của người Hải Phòng.', '15:30', 3.5, 520000, 'Nhà hát Lớn Hải Phòng']],
  hagiang: [['Chợ phiên Đồng Văn và phố cổ', 'Sáng Chủ nhật xuống chợ phiên Đồng Văn, ăn thắng cố, uống rượu ngô, dạo phố cổ nhà trình tường.', '06:00', 4, 590000, 'Phố cổ Đồng Văn']],
  quangbinh: [['Thuyền sông Son vào động Phong Nha', 'Nửa ngày đi thuyền vào động Phong Nha và động Tiên Sơn, ăn trưa gà nướng làng.', '07:30', 5, 750000, 'Bến thuyền Phong Nha, Sơn Trạch']],
  quynhon: [['Cano Kỳ Co – Eo Gió lặn ngắm san hô', 'Cano từ Nhơn Lý ra Kỳ Co, lặn ngắm san hô Bãi Dứa, chiều ngắm hoàng hôn Eo Gió.', '07:30', 7, 690000, 'Làng chài Nhơn Lý']],
  phuyen: [['Bình minh Mũi Điện và Gành Đá Đĩa', 'Đón bình minh sớm nhất đất liền ở Mũi Điện, ghé bãi Môn rồi ra Gành Đá Đĩa.', '04:30', 7, 650000, 'Quảng trường 1/4, Tuy Hòa']],
  buonmathuot: [['Một ngày cà phê Ban Mê: rẫy, rang xay và bảo tàng', 'Thăm rẫy cà phê, xưởng rang xay thủ công và Bảo tàng Thế giới Cà phê, ăn bún đỏ.', '08:00', 6, 620000, 'Bảo tàng Thế giới Cà phê']],
  vungtau: [['Vũng Tàu bánh khọt, hải đăng và chợ Xóm Lưới', 'Ăn bánh khọt sáng, leo hải đăng, chiều chọn hải sản chợ Xóm Lưới.', '07:00', 6, 580000, 'Tượng Chúa Kitô, đường Hạ Long']],
  chaudoc: [['Xuồng vào rừng tràm Trà Sư mùa nước nổi', 'Xuồng máy và xuồng ba lá len giữa rừng tràm, lên đài quan sát chim, ăn bún cá Châu Đốc.', '06:30', 5, 560000, 'Miếu Bà Chúa Xứ, Núi Sam']],
  condao: [['Đi dọc di tích và biển Côn Đảo', 'Thăm khu di tích nhà tù có thuyết minh, chiều tắm biển Đầm Trầu, tối hải sản chợ Côn Đảo.', '08:00', 8, 790000, 'Bảo tàng Côn Đảo, Nguyễn Huệ']],
})
const MULTI_DAY_NEW = [
  ['halong', 'HL-CB3N', 'Hạ Long – Cát Bà 3 ngày 2 đêm: du thuyền vịnh Lan Hạ', 'Ba ngày trên vịnh: du thuyền Hạ Long, chèo kayak vịnh Lan Hạ, một đêm trên đảo Cát Bà.', 'Hạ Long', 'Cảng tàu khách quốc tế Tuần Châu', '08:00', 3, 3490000, '1 đêm trên du thuyền, 1 đêm trên đảo Cát Bà.', [['Du thuyền 3 sao + khách sạn Cát Bà', 0, 1000000], ['Du thuyền 5 sao + resort Cát Bà', 1500000, 1700000]], ['Ngủ đêm trên vịnh', 'Kayak vịnh Lan Hạ', 'Đảo Cát Bà'],
    [['Ngày 1 — Tuần Châu · vịnh Hạ Long', 'Ăn trưa, tối', '08:00 Lên du thuyền.\n12:00 Ăn trưa hải sản.\n14:00 Hang Sửng Sốt, đảo Ti Tốp.\n19:00 Ăn tối trên tàu.'], ['Ngày 2 — Vịnh Lan Hạ · Cát Bà', 'Ăn sáng, trưa, tối', '08:00 Chèo kayak vịnh Lan Hạ.\n12:00 Ăn trưa.\n15:00 Lên đảo Cát Bà, nhận phòng.\n19:00 Ăn tối hải sản.'], ['Ngày 3 — Cát Bà · về Hạ Long', 'Ăn sáng, trưa', '07:00 Đi bộ Vườn quốc gia Cát Bà.\n11:30 Ăn trưa.\n13:30 Tàu về Hạ Long.']]],
  ['haiphong', 'HP-CB2N', 'Hải Phòng – Cát Bà 2 ngày 1 đêm', 'Từ thành phố hoa phượng đỏ ra đảo Cát Bà: bánh đa cua, phà Đình Vũ, bãi Cát Cò và vịnh Lan Hạ.', 'Hải Phòng', 'Nhà hát Lớn Hải Phòng', '07:30', 2, 1690000, '1 đêm trên đảo Cát Bà, 2 khách/phòng.', [['Khách sạn 3 sao Cát Bà', 0, 350000], ['Resort 4 sao Cát Bà', 600000, 800000]], ['Bánh đa cua Hải Phòng', 'Bãi Cát Cò', 'Vịnh Lan Hạ'],
    [['Ngày 1 — Hải Phòng · Cát Bà', 'Ăn sáng, trưa, tối', '07:30 Ăn sáng bánh đa cua.\n09:00 Phà Đình Vũ ra Cát Bà.\n12:00 Ăn trưa.\n15:00 Tắm biển Cát Cò.'], ['Ngày 2 — Vịnh Lan Hạ · về Hải Phòng', 'Ăn sáng, trưa', '08:00 Tàu tham quan vịnh Lan Hạ.\n12:00 Ăn trưa.\n14:30 Về Hải Phòng.']]],
  ['hagiang', 'HG-3N2D', 'Hà Giang 3 ngày 2 đêm: cung đường Mã Pì Lèng – Lũng Cú', 'Ba ngày trên cao nguyên đá: Quản Bạ, Yên Minh, đèo Mã Pì Lèng, cột cờ Lũng Cú và phố cổ Đồng Văn.', 'Hà Giang', 'TP. Hà Giang (đón tại khách sạn)', '07:30', 3, 2890000, '1 đêm Yên Minh, 1 đêm Đồng Văn, homestay nhà trình tường.', [['Homestay nhà trình tường', 0, 300000], ['Khách sạn 3 sao Đồng Văn', 400000, 600000]], ['Đèo Mã Pì Lèng', 'Cột cờ Lũng Cú', 'Phố cổ Đồng Văn'],
    [['Ngày 1 — Quản Bạ · Yên Minh', 'Ăn trưa, tối', '07:30 Rời TP. Hà Giang.\n10:00 Cổng trời Quản Bạ, núi đôi.\n12:30 Ăn trưa.\n17:00 Nhận phòng Yên Minh.'], ['Ngày 2 — Lũng Cú · Đồng Văn', 'Ăn sáng, trưa, tối', '08:00 Dinh thự họ Vương.\n11:00 Cột cờ Lũng Cú.\n17:00 Phố cổ Đồng Văn.'], ['Ngày 3 — Mã Pì Lèng · về Hà Giang', 'Ăn sáng, trưa', '07:00 Đèo Mã Pì Lèng, sông Nho Quế.\n12:00 Ăn trưa Mèo Vạc.\n17:30 Về TP. Hà Giang.']]],
  ['quangbinh', 'QB-2N1D', 'Quảng Bình 2 ngày 1 đêm: Phong Nha – Thiên Đường – biển Nhật Lệ', 'Hai ngày hang động và biển: động Phong Nha, động Thiên Đường và chiều thong thả ở biển Nhật Lệ.', 'Quảng Bình', 'Ga Đồng Hới hoặc sân bay Đồng Hới', '07:30', 2, 1890000, '1 đêm tại Phong Nha, 2 khách/phòng.', [['Homestay ven sông Son', 0, 300000], ['Resort 4 sao Phong Nha', 600000, 800000]], ['Động Phong Nha', 'Động Thiên Đường', 'Biển Nhật Lệ'],
    [['Ngày 1 — Đồng Hới · Phong Nha', 'Ăn trưa, tối', '07:30 Đón khách.\n09:00 Thuyền vào động Phong Nha.\n12:00 Ăn trưa.\n15:00 Đạp xe làng Bong Lai.'], ['Ngày 2 — Thiên Đường · Nhật Lệ', 'Ăn sáng, trưa', '08:00 Động Thiên Đường.\n12:00 Ăn trưa cháo canh.\n15:00 Biển Nhật Lệ, tiễn khách.']]],
  ['quynhon', 'QN-3N2D', 'Quy Nhơn 3 ngày 2 đêm: Kỳ Co – Eo Gió – Ghềnh Ráng', 'Ba ngày biển Bình Định: cano Kỳ Co, Eo Gió, Ghềnh Ráng Tiên Sa, tháp Chăm Bánh Ít và bánh xèo tôm nhảy.', 'Quy Nhơn', 'Sân bay Phù Cát hoặc ga Diêu Trì', '08:00', 3, 2990000, '2 đêm tại Quy Nhơn, 2 khách/phòng.', [['Khách sạn 3 sao', 0, 650000], ['Resort 4 sao ven biển', 750000, 1100000]], ['Bãi Kỳ Co', 'Eo Gió', 'Tháp Bánh Ít'],
    [['Ngày 1 — Ghềnh Ráng · tháp Đôi', 'Ăn trưa, tối', '08:00 Đón khách.\n09:30 Ghềnh Ráng Tiên Sa.\n12:00 Ăn trưa bún chả cá.\n19:00 Bánh xèo tôm nhảy.'], ['Ngày 2 — Kỳ Co · Eo Gió', 'Ăn sáng, trưa', '07:30 Cano ra Kỳ Co, lặn ngắm san hô.\n12:00 Ăn trưa trên bãi.\n16:30 Hoàng hôn Eo Gió.'], ['Ngày 3 — Tháp Bánh Ít · tiễn khách', 'Ăn sáng, trưa', '08:00 Tháp Chăm Bánh Ít.\n12:00 Ăn trưa, tiễn khách.']]],
  ['phuyen', 'PY-2N1D', 'Phú Yên 2 ngày 1 đêm: xứ hoa vàng cỏ xanh', 'Gành Đá Đĩa, Mũi Điện, đầm Ô Loan và tháp Nhạn — hai ngày ở vùng biển còn yên bình của Phú Yên.', 'Phú Yên', 'Sân bay Tuy Hòa', '07:30', 2, 1790000, '1 đêm tại Tuy Hòa, 2 khách/phòng.', [['Khách sạn 3 sao', 0, 350000], ['Khách sạn 4 sao mặt biển', 500000, 700000]], ['Gành Đá Đĩa', 'Mũi Điện', 'Đầm Ô Loan'],
    [['Ngày 1 — Gành Đá Đĩa · đầm Ô Loan', 'Ăn trưa, tối', '07:30 Đón khách.\n09:30 Gành Đá Đĩa.\n12:00 Ăn trưa hải sản đầm Ô Loan.\n19:00 Mắt cá ngừ đại dương.'], ['Ngày 2 — Mũi Điện · tháp Nhạn', 'Ăn sáng, trưa', '04:30 Bình minh Mũi Điện.\n09:00 Bãi Môn.\n12:00 Ăn trưa, tháp Nhạn, tiễn khách.']]],
  ['buonmathuot', 'BMT-3N2D', 'Buôn Ma Thuột 3 ngày 2 đêm: cà phê – Buôn Đôn – thác Dray Nur', 'Ba ngày Tây Nguyên: rẫy cà phê, bản Buôn Đôn bên sông Sêrêpốk, thác Dray Nur và đêm cồng chiêng.', 'Buôn Ma Thuột', 'Sân bay Buôn Ma Thuột', '08:00', 3, 2690000, '2 đêm tại Buôn Ma Thuột, 2 khách/phòng.', [['Homestay nhà sàn', 0, 400000], ['Khách sạn 4 sao', 550000, 900000]], ['Rẫy cà phê và rang xay', 'Buôn Đôn', 'Thác Dray Nur'],
    [['Ngày 1 — Bảo tàng cà phê · rẫy cà phê', 'Ăn trưa, tối', '08:00 Đón khách.\n09:00 Bảo tàng Thế giới Cà phê.\n14:00 Rẫy và xưởng rang xay.\n19:00 Đêm cồng chiêng.'], ['Ngày 2 — Buôn Đôn', 'Ăn sáng, trưa, tối', '08:00 Cầu treo Buôn Đôn.\n12:00 Ăn trưa cơm lam gà nướng.\n15:00 Nhà sàn cổ.'], ['Ngày 3 — Thác Dray Nur · tiễn khách', 'Ăn sáng, trưa', '08:00 Thác Dray Nur.\n12:00 Ăn trưa bún đỏ, tiễn khách.']]],
  ['vungtau', 'VT-2N1D', 'Vũng Tàu – Long Hải 2 ngày 1 đêm', 'Hai ngày biển gần Sài Gòn: Vũng Tàu, Long Hải, Dinh Cô và chợ hải sản Phước Hải.', 'TP.HCM', 'Nhà hát Thành phố, Quận 1', '07:00', 2, 1590000, '1 đêm tại Long Hải, 2–3 khách/phòng.', [['Khách sạn 3 sao', 0, 350000], ['Resort 4 sao Long Hải', 550000, 750000]], ['Bánh khọt Vũng Tàu', 'Dinh Cô Long Hải', 'Chợ Phước Hải'],
    [['Ngày 1 — Sài Gòn · Vũng Tàu · Long Hải', 'Ăn trưa, tối', '07:00 Khởi hành.\n10:00 Hải đăng Vũng Tàu.\n12:00 Bánh khọt.\n16:00 Nhận phòng Long Hải.'], ['Ngày 2 — Dinh Cô · Phước Hải · về Sài Gòn', 'Ăn sáng, trưa', '07:00 Dinh Cô.\n09:00 Chợ hải sản Phước Hải.\n12:00 Ăn trưa.\n16:30 Về Sài Gòn.']]],
  ['chaudoc', 'CD-2N1D', 'Châu Đốc 2 ngày 1 đêm: Núi Sam – Trà Sư – làng Chăm', 'Hai ngày An Giang: miếu Bà Chúa Xứ, rừng tràm Trà Sư, làng Chăm Châu Giang và chợ mắm Châu Đốc.', 'Châu Đốc', 'Bến xe Châu Đốc', '07:00', 2, 1490000, '1 đêm tại Châu Đốc, 2 khách/phòng.', [['Khách sạn 3 sao', 0, 300000], ['Khách sạn 4 sao ven sông', 450000, 650000]], ['Rừng tràm Trà Sư', 'Núi Sam', 'Làng Chăm Châu Giang'],
    [['Ngày 1 — Núi Sam · Trà Sư', 'Ăn trưa, tối', '07:00 Miếu Bà Chúa Xứ.\n10:00 Rừng tràm Trà Sư.\n12:30 Ăn trưa.\n18:00 Lẩu mắm.'], ['Ngày 2 — Làng Chăm · chợ Châu Đốc', 'Ăn sáng, trưa', '07:00 Đò sang làng Chăm Châu Giang.\n10:00 Chợ mắm Châu Đốc.\n12:00 Ăn trưa bún cá, tiễn khách.']]],
  ['condao', 'CDA-3N2D', 'Côn Đảo 3 ngày 2 đêm: di tích – Hòn Bảy Cạnh – rùa biển', 'Ba ngày Côn Đảo: di tích nhà tù, nghĩa trang Hàng Dương, cano ra Hòn Bảy Cạnh và lặn ngắm san hô.', 'Côn Đảo', 'Sân bay Côn Đảo', '09:00', 3, 4290000, '2 đêm tại Côn Sơn, 2 khách/phòng.', [['Khách sạn 3 sao', 0, 900000], ['Resort 4 sao', 1500000, 2000000]], ['Di tích nhà tù Côn Đảo', 'Hòn Bảy Cạnh', 'Lặn ngắm san hô'],
    [['Ngày 1 — Di tích Côn Đảo', 'Ăn trưa, tối', '09:00 Đón tại sân bay.\n10:30 Nhà tù Côn Đảo, chuồng cọp.\n12:30 Ăn trưa.\n21:00 Nghĩa trang Hàng Dương.'], ['Ngày 2 — Hòn Bảy Cạnh', 'Ăn sáng, trưa', '07:30 Cano ra Hòn Bảy Cạnh.\n09:30 Lặn ngắm san hô.\n12:00 Ăn trưa trên đảo.'], ['Ngày 3 — Đầm Trầu · tiễn khách', 'Ăn sáng, trưa', '08:00 Bãi Đầm Trầu.\n12:00 Ăn trưa, tiễn khách.']]],
]
{
  const fresh = CITIES.filter((x) => !ORIGINAL_CITIES.includes(x.id))
  for (const city of fresh) seedCity(city)
  MULTI_DAY_NEW.forEach(seedMultiDay)
  const freshPeople = fresh.flatMap((city) => partnerPeople[city.id])
  // The first four places of each newer city were seeded first; places added
  // to the catalogue later get their posts and comments after, so the ids
  // already loaded never move.
  const freshPlaces = PLACES.filter((p) => !ORIGINAL_CITIES.includes(p.city))
  const firstFour = freshPlaces.filter((p) => freshPlaces.filter((x) => x.city === p.city).indexOf(p) < 4)
  seedComments(seedPosts(firstFour), [...travellers, ...freshPeople])
  seedComments(seedPosts(freshPlaces.filter((p) => !firstFour.includes(p))), [...travellers, ...freshPeople])
}

// Tours appear in the community feed at their publication time: spread the
// demo tours over the last ten days instead of all at the moment of loading.
tours.forEach((tour, i) => {
  sql.push(`update public.tours set published_at = now() - interval '${(i * 37) % 230 + 2} hours' where id = ${q(tour.tid)} and published;`)
})

const accountSql = accounts.map(({ uid, email, name }) => `insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change_token_new,email_change)
  values('00000000-0000-0000-0000-000000000000',${q(uid)},'authenticated','authenticated',${q(email)},extensions.crypt(${PASSWORD_SQL},extensions.gen_salt('bf',6)),now(),'{"provider":"email","providers":["email"]}',${q(JSON.stringify({ full_name: name }))}::jsonb,now(),now(),'','','','') on conflict (id) do nothing;
insert into auth.identities(id,user_id,provider_id,identity_data,provider,last_sign_in_at,created_at,updated_at)
  values(${q(uid)},${q(uid)},${q(uid)},${q(JSON.stringify({ sub: uid, email }))}::jsonb,'email',now(),now(),now()) on conflict do nothing;`)

// Every property in the database must have an owner and a staff member,
// including ones created before this seed (e2e fixtures, the first demo).
const ownershipSql = `do $$
declare p record; v_uid uuid; v_slug text; v_role text;
begin
  for p in select pr.id, pr.hotel_place_id, pr.name from public.properties pr loop
    foreach v_role in array array['owner', 'staff'] loop
      if not exists (select 1 from public.property_managers m where m.property_id = p.id and m.role = v_role) then
        v_uid := gen_random_uuid();
        v_slug := regexp_replace(lower(p.hotel_place_id), '[^a-z0-9]+', '-', 'g');
        insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,raw_app_meta_data,raw_user_meta_data,created_at,updated_at,confirmation_token,recovery_token,email_change_token_new,email_change)
          values('00000000-0000-0000-0000-000000000000', v_uid, 'authenticated', 'authenticated', v_role || '-' || v_slug || '@demo.example.test',
            extensions.crypt(${PASSWORD_SQL}, extensions.gen_salt('bf', 6)), now(), '{"provider":"email","providers":["email"]}',
            jsonb_build_object('full_name', case v_role when 'owner' then 'Chủ ' else 'Lễ tân ' end || p.name), now(), now(), '', '', '', '')
          on conflict do nothing;
        if found then
          insert into auth.identities(id,user_id,provider_id,identity_data,provider,last_sign_in_at,created_at,updated_at)
            values(v_uid, v_uid, v_uid::text, jsonb_build_object('sub', v_uid, 'email', v_role || '-' || v_slug || '@demo.example.test'), 'email', now(), now(), now());
          insert into public.property_managers(property_id, user_id, role) values(p.id, v_uid, v_role);
        end if;
      end if;
    end loop;
  end loop;
end $$;`

const GUARD = `do $$ begin
  if char_length(coalesce(current_setting('demo.password', true), '')) < 10 then
    raise exception 'Đặt mật khẩu demo trước: set demo.password = ''...''; (ít nhất 10 ký tự)';
  end if;
end $$;`

const header = `-- GENERATED by scripts/generate-demo-community.mjs — do not edit by hand.
-- DEMO DATA. Invented partners, people and posts for a busy demo community.
-- ${accounts.length} accounts, ${stays.length} stays, ${CITIES.length} tour operators, ${tours.length} tours, ${posts.length} posts.
-- Every account gets the password set beforehand with: set demo.password = '...';
-- Emails: hotel-<city>-<n>, staff-<city>-<n>, tour-<city>, guide-<city>-<n>, traveller-<n> @demo.example.test
-- Cities: ${CITIES.map((c) => c.id).join(', ')}
`
writeFileSync(new URL('../e2e/demo-community-seed.sql', import.meta.url),
  `${header}begin;\n${GUARD}\n${accountSql.join('\n')}\n${sql.join('\n')}\n${ownershipSql}
-- Dating posts back went through the update trigger, which stamps updated_at
-- "now" and would label every post "edited". Line them up with triggers off.
set local session_replication_role = replica;
update public.community_posts set updated_at = created_at where id::text like 'd7%';
update public.community_comments set updated_at = created_at where id::text like 'd8%';
commit;\n`)
console.log(`${accounts.length} accounts, ${stays.length} stays, ${tours.length} tours, ${posts.length} posts`)
