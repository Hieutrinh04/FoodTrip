import { guideTitle } from './walkGuide.js'

const stop = (vi, en, noticeVi, noticeEn) => ({ story: { vi, en }, notice: { vi: noticeVi, en: noticeEn } })

// Historical context is separated from observations of the stylised scene.
// Sources support the destination context, not the simulated activities.
export const WALK_STORIES = {
  'chua-mot-cot': {
    photo: stop('Hãy bắt đầu từ dáng chùa soi xuống hồ. Hình tượng hoa sen giúp giải thích vì sao một công trình nhỏ lại trở thành biểu tượng quen thuộc của Hà Nội. Đứng xa một chút, bạn sẽ nhìn rõ mối quan hệ giữa mái, thân chùa và cột đỡ.', 'Start with the pagoda reflected in its pond. Its lotus imagery helps explain why this small building became a familiar Hanoi symbol. Step back to see how the roof, pavilion and supporting pillar fit together.', 'Thử đưa cả mặt hồ và chân cột vào khung hình, thay vì chỉ chụp mái chùa.', 'Try framing the pond and the base of the pillar, rather than only the roof.'),
    lantern: stop('Mặt nước là khoảng lặng quanh ngôi chùa. Trong cảnh tham quan, đèn hoa đăng tạo một điểm sáng nhỏ bên những lá sen, giúp bạn ngắm kiến trúc từ một góc thấp hơn. Bạn có thể đổi sang ban đêm để cảm nhận sự khác biệt.', 'The pond gives the pagoda a quiet setting. In this tour, a floating lantern adds a small pool of light among the lotus leaves and offers a lower view of the architecture. Switch to night to compare the atmosphere.', 'Nhìn theo chiếc đèn sau khi thả và so sánh ánh sáng của nó với màu mặt nước.', 'Follow the lantern after releasing it and compare its glow with the water.'),
    incense: stop('Từ bậc thang, không gian mở của hồ dần nhường chỗ cho gian thờ nhỏ. Hãy nhìn cách cột gỗ và mái cong bao lấy ban thờ. Hoạt động thắp hương trong tour gợi một khoảnh khắc dừng lại, không thay thế nghi thức tại di tích thật.', 'As you climb, the open pond gives way to a small shrine. Notice how the wooden posts and curved roof frame the altar. Lighting incense here offers a quiet pause in the tour rather than reproducing a ceremony at the real site.', 'Xoay góc nhìn nhẹ để tìm những lớp mái và khoảng trống giữa các cột.', 'Turn the view gently to notice the roof layers and the spaces between posts.'),
  },
  'ngo-mon-hue': {
    incense: stop('Từ sân trong, bạn có thể nhìn Ngọ Môn theo hướng ngược với lúc mới đến. Huế từng là kinh đô của triều Nguyễn; cách tổ chức cổng, sân và lầu giúp cảm nhận quy mô của không gian cung đình. Điểm thắp hương ở đây thuộc trải nghiệm mô phỏng.', 'From the inner courtyard, look back at the gate from the opposite side. Hue was the Nguyen imperial capital; the arrangement of gate, courtyard and pavilion conveys the scale of the royal setting. The incense stop belongs to this simulated experience.', 'So sánh lối xuyên cổng ở tầng dưới với khoảng sân và mái lầu phía trên.', 'Compare the ground-level passages with the terrace and roofs above.'),
    drum: stop('Trên lầu Ngũ Phụng, tầm nhìn mở ra giữa những hàng cột. Điểm trống cho bạn thêm một cách cảm nhận nhịp điệu của không gian: nghe tiếng vang ngắn, rồi nhìn sự lặp lại của cột và xà. Âm thanh ở điểm này là phần trải nghiệm của tour.', 'The Five Phoenix Pavilion opens out between rows of columns. The drum adds another way to sense its rhythm: hear a short resonance, then look at the repeated posts and beams. This sound is part of the tour experience.', 'Đánh trống một lần, rồi nhìn dọc hàng cột để thấy nhịp điệu của kiến trúc.', 'Beat the drum once, then look along the columns to notice the architectural rhythm.'),
    photo: stop('Từ sân thượng, những mảng mái và khoảng sân trở thành các lớp cảnh nối tiếp nhau. Quần thể di tích Huế được UNESCO ghi danh năm 1993. Hãy dành một khung hình cho toàn cảnh thay vì chỉ tập trung vào một chi tiết trang trí.', 'From the terrace, roofs and courtyards form successive layers. The Hue monument complex entered the World Heritage List in 1993. Give the whole setting a frame before concentrating on an ornament.', 'Thử đặt đường mái ở một phần ba khung hình để giữ lại cả khoảng sân phía dưới.', 'Try placing the roofline in a third of the frame so the courtyard remains visible.'),
  },
  'cau-rong': {
    photo: stop('Đứng bên bờ sông giúp bạn nhìn thấy dáng rồng trải dài qua mặt nước. Cây cầu là một hình ảnh quen thuộc của Đà Nẵng hiện đại. Trong cảnh 3D, bờ sông cũng là vị trí tốt để so sánh toàn cảnh ban ngày với ánh đèn ban đêm.', 'From the riverbank, the dragon stretches across the water as one continuous silhouette. The bridge is a familiar image of modern Da Nang. This viewpoint also lets you compare the daytime scene with the lights after dark.', 'Lùi góc nhìn để giữ cả đầu rồng, thân cầu và mặt nước trong cùng khung hình.', 'Pull back to keep the head, bridge span and water in the same frame.'),
    fire: stop('Tới gần đầu rồng, hãy chú ý sự tương phản giữa màu vàng của thân cầu và khoảng trời phía trước. Nút tương tác cho phép xem hiệu ứng lửa mô phỏng ngay trong tour. Lịch biểu diễn ngoài đời được dẫn ở phần thông tin địa điểm.', 'Near the dragon head, notice the contrast between the gold structure and open sky. The action button runs a simulated fire effect in the tour. Information about the real performance is linked in the destination details.', 'Xoay ngang một chút để quan sát hình dáng đầu rồng trước khi thử hiệu ứng.', 'Turn slightly to see the shape of the head before trying the effect.'),
    'photo-deck': stop('Trên mặt cầu, góc nhìn thay đổi từ một đường cong lớn thành các nhịp nối tiếp nhau. Hãy nhìn dọc thân rồng rồi ngoảnh về hai phía bờ sông. Điểm chụp này nhấn vào cảm giác đang ở giữa công trình thay vì ngắm nó từ xa.', 'On the deck, the broad silhouette becomes a sequence of spans. Look along the dragon and back towards both banks. This photo stop is about being within the structure rather than seeing it from a distance.', 'Tìm một góc có lan can làm đường dẫn mắt về phía thân rồng.', 'Use the railing as a leading line towards the dragon.'),
  },
  'chua-cau': {
    lantern: stop('Bên bến thả đèn, hãy ngắm mái cầu giữa những dãy nhà phố. Hội An từng là một thương cảng, nơi kiến trúc phản ánh nhiều lớp giao lưu văn hóa. Ánh đèn trong cảnh giúp kết nối mặt nước, cây cầu và không gian phố cổ.', 'At the lantern landing, look at the bridge roof among the town houses. Hoi An was a trading port whose architecture reflects cultural exchange. The lights in this scene connect the water, bridge and old-town streets.', 'So sánh màu đèn với tường nhà và mặt nước khi chuyển sang hoàng hôn.', 'Compare the lantern colours with the walls and water at sunset.'),
    incense: stop('Chùa Cầu kết hợp lối qua sông có mái che với một không gian thờ tự. Trong mô hình, nhịp bước chậm lại khi bạn đi từ sàn cầu vào gian miếu nhỏ. Nhìn mái, cột và mặt sàn để cảm nhận sự chuyển tiếp ấy.', 'The covered bridge combines a crossing with a small shrine. In this scene, the scale becomes more intimate as you move from the bridge deck into the shrine. Notice the roof, posts and floor as the space changes.', 'Nhìn từ gian miếu trở lại sàn cầu để thấy hai không gian nối với nhau.', 'Look back from the shrine to see how the two spaces connect.'),
    photo: stop('Từ phía phố, Chùa Cầu hiện ra như một phần của cả dãy nhà và đường đi. Phố cổ Hội An được UNESCO ghi danh năm 1999. Góc chụp này gợi bạn quan sát công trình trong bối cảnh đô thị, không chỉ như một vật thể đứng riêng.', 'From the street, the bridge belongs to a wider pattern of houses and paths. Hoi An Ancient Town entered the World Heritage List in 1999. This viewpoint invites you to frame the building within its urban setting.', 'Giữ một đoạn phố ở tiền cảnh để ảnh có thêm chiều sâu.', 'Keep part of the street in the foreground to add depth.'),
  },
  'thap-ba-ponagar': {
    drum: stop('Ở sân dưới chân đồi, các hàng cột gợi bước mở đầu trước khi lên khu tháp. Quần thể Po Nagar gắn với tín ngưỡng thờ nữ thần của người Chăm. Điểm trống trong tour tạo một nhịp dừng để bạn quan sát sự thay đổi độ cao.', 'At the lower courtyard, the rows of pillars introduce the climb to the towers. Po Nagar is associated with Cham worship of the goddess. The tour drum offers a pause before you explore the change in elevation.', 'Nhìn từ hàng cột lên đồi và tìm đường bậc thang dẫn tới các tháp.', 'Look up from the pillars and find the stairs towards the towers.'),
    photo: stop('Từ trên đồi, màu gạch đỏ nổi bật giữa cây xanh và khoảng trời. Các tháp Po Nagar thuộc di sản kiến trúc Chăm, với những khối tháp vươn cao và phần thân có nhiều chi tiết. Hãy thử ngắm tổng thể trước khi tiến sát từng bề mặt.', 'On the hill, red brick stands against foliage and sky. The Po Nagar towers belong to Cham architectural heritage, with rising volumes and detailed surfaces. Take in the group before moving closer to a single facade.', 'Chọn một khung hình có ít nhất hai tháp để thấy sự khác nhau về tỉ lệ.', 'Frame at least two towers to compare their proportions.'),
    incense: stop('Trong tháp chính, ánh sáng và kích thước không gian thay đổi rõ so với sân ngoài. Nữ thần Po Nagar là trung tâm tín ngưỡng của khu di tích. Khi tham quan mô hình, bạn có thể dừng trước ban thờ để ngắm các mảng gạch và cách ánh sáng đi vào.', 'The main tower feels different in scale and light from the open courtyard. The goddess Po Nagar is central to the sanctuary. Pause before the altar in this model to notice the brick surfaces and incoming light.', 'So sánh sắc gạch ở gần cửa với phần sâu hơn trong gian thờ.', 'Compare the brick colour near the doorway with the deeper interior.'),
  },
  'cho-ben-thanh': {
    photo: stop('Tháp đồng hồ ở cửa nam là dấu hiệu dễ nhận ra của chợ Bến Thành. Tòa chợ hiện nay được hoàn thành năm 1914. Từ ngoài cổng, hãy nhìn cách mặt tiền tạo điểm nhấn trước khi tour đưa bạn vào các lối hàng bên trong.', 'The south entrance clock tower is a recognisable feature of Ben Thanh Market. The present market building was completed in 1914. Look at the facade as a landmark before the tour takes you into the aisles.', 'Đặt tháp đồng hồ gần giữa ảnh, rồi thử một góc lệch để giữ thêm dãy mái chợ.', 'Start with the clock tower centred, then try an angled view that includes the market roof.'),
    food: stop('Bên trong chợ, các lối đi và quầy hàng tạo nên một nhịp sống khác với khoảng sân ngoài. Điểm ẩm thực mở danh sách món và địa điểm gần đây để bạn khám phá tiếp. Những gian hàng trong cảnh là một cách gợi không khí chợ, không phải danh sách quầy thực tế.', 'Inside, aisles and stalls create a different rhythm from the entrance square. The food stop opens nearby dishes and places for further exploration. The model stalls suggest the market atmosphere rather than representing a directory of actual vendors.', 'Quan sát những lối đi giao nhau trước khi mở gợi ý món ăn quanh đây.', 'Notice where the aisles meet before opening the nearby food suggestions.'),
  },
  'trang-an': {
    lantern: stop('Từ bến nước, những khối núi đá vôi mở đầu hành trình Tràng An. Quần thể này được UNESCO ghi danh năm 2014 với cả giá trị văn hóa và thiên nhiên. Chiếc đèn trong cảnh là một chi tiết để bạn dừng lại ngắm mặt nước trước khi đi tiếp.', 'Limestone hills frame the start of the journey from the landing. Trang An entered the World Heritage List in 2014 for both cultural and natural values. The lantern in this scene offers a moment to watch the water before continuing.', 'Nhìn bóng núi và chiếc thuyền, rồi so sánh chúng với chiếc đèn vừa thả.', 'Compare the hills and boat with the lantern you have just released.'),
    incense: stop('Lối xuyên hang trong mô hình dẫn bạn từ bến nước sang một khoảng đền yên tĩnh. Tràng An gắn cảnh quan đá vôi với dấu tích văn hóa của con người. Điểm dừng này gợi sự chuyển đổi từ không gian hang tối sang sân và gian thờ sáng hơn.', 'The model cave leads from the landing to a quiet temple setting. Trang An brings together limestone landscapes and traces of human culture. This stop highlights the transition from a darker passage to the courtyard and shrine.', 'Ngoảnh lại cửa hang để nhận ra khoảng sáng bạn vừa đi qua.', 'Look back towards the cave opening to recognise the light you passed through.'),
    photo: stop('Ở góc nhìn trên đảo đền, nước và núi tạo thành nhiều lớp xa gần. Hãy để mắt đi từ bờ gần tới mặt nước rồi lên các khối đá. Đây là một cách quan sát cảnh quan Tràng An bằng bố cục, thay vì chỉ tìm một công trình làm điểm nhấn.', 'At the temple island viewpoint, water and hills form layers of distance. Let your eye move from the near bank across the water and up the rocks. This is a way to read the landscape through composition rather than a single building.', 'Giữ một mép bờ hoặc đoạn lối đi ở tiền cảnh khi chụp ảnh.', 'Include a shoreline or part of the path in the foreground.'),
  },
  'ruong-bac-thang-sa-pa': {
    photo: stop('Các thửa ruộng ở Sa Pa uốn theo sườn dốc, tạo những đường cong nối tiếp. Đây cũng là cảnh quan canh tác của các cộng đồng địa phương. Trong mô hình, sự đổi màu giữa các tầng ruộng giúp bạn nhận ra nhịp điệu của địa hình.', 'Sa Pa rice fields follow the slopes in successive curves. They are also working landscapes of local communities. The changing colours between terraces in this model help reveal the rhythm of the terrain.', 'Nhìn chéo qua sườn đồi để thấy nhiều tầng ruộng chồng lên nhau.', 'Look diagonally across the hillside to see several terrace levels together.'),
    flute: stop('Trên ruộng cao, không gian mở về phía thung lũng và ngôi nhà nhỏ phía sau. Điểm sáo thêm một lớp âm thanh cho cảnh núi. Giai điệu trong tour là mô phỏng, gợi bạn dừng lại lắng nghe trước khi quay về quan sát những đường ruộng.', 'The upper terrace opens towards the valley, with a small house behind. The flute stop adds a layer of sound to the mountain setting. Its melody is simulated for the tour, inviting you to listen before looking again at the terraces.', 'Nghe một lượt sáo rồi xoay chậm về phía thung lũng để tìm các lớp ruộng xa gần.', 'Listen once, then turn slowly towards the valley to find the near and distant terraces.'),
  },
}

export const WALK_REFERENCES = {
  'chua-mot-cot': [{ title: 'Cục Du lịch Quốc gia Việt Nam · Chùa Một Cột', url: 'https://vietnamtourism.gov.vn/en/post/18092' }],
  'ngo-mon-hue': [{ title: 'UNESCO · Complex of Hué Monuments', url: 'https://whc.unesco.org/en/list/678' }],
  'cau-rong': [{ title: 'Cổng thông tin du lịch Đà Nẵng · Cầu Rồng', url: 'https://danangfantasticity.com/en/travel-information/key-times-to-save-for-your-da-nang-travel-itinerary' }],
  'chua-cau': [{ title: 'UNESCO · Hoi An Ancient Town', url: 'https://whc.unesco.org/en/list/948' }],
  'thap-ba-ponagar': [{ title: 'Vietnam Tourism · Cham heritage', url: 'https://vietnam.travel/things-to-do/vietnams-cham-legacy/' }],
  'cho-ben-thanh': [{ title: 'Cổng thông tin Chính phủ · Chợ Bến Thành', url: 'https://tphcm.chinhphu.vn/cho-ben-thanh-duoc-xep-hang-di-tich-cap-thanh-pho-101241120205021906.htm' }],
  'trang-an': [{ title: 'UNESCO · Trang An Landscape Complex', url: 'https://whc.unesco.org/en/list/1438' }],
  'ruong-bac-thang-sa-pa': [{ title: 'Vietnam Tourism · Sa Pa', url: 'https://vietnam.travel/place-to-go/northern-midlands-mountains/sapa/' }],
}

export function stopStory(placeId, spot, lang = 'vi') {
  const content = WALK_STORIES[placeId]?.[spot?.id]
  return content ? { title: guideTitle(placeId, spot, lang), story: content.story[lang], notice: content.notice[lang] } : null
}

export function introStory(landmark) {
  return {title:landmark.name.vi,story:landmark.blurb.vi,notice:'Chọn một điểm trên bản đồ nhỏ, rồi nhìn cảnh từ góc cao và góc thấp để tìm những chi tiết khác nhau.'}
}

const HINTS = {
  incense: ['Tới vòng sáng ở ban thờ, dừng lại rồi chọn Thắp hương hoặc nhấn E.', 'Enter the altar ring, stop, then choose Light incense or press E.'],
  lantern: ['Tới vòng sáng bên bờ, chọn Thả đèn hoa đăng rồi nhìn theo chiếc đèn trên nước.', 'Enter the landing ring, choose Float a lantern and follow it on the water.'],
  drum: ['Đứng gần trống, chọn Đánh trống hoặc nhấn E và nghe nhịp trống mô phỏng.', 'Stand by the drum, choose Beat the drum or press E to hear the simulated beats.'],
  fire: ['Tới vòng sáng trên cầu rồi chọn Cho rồng phun lửa để xem hiệu ứng mô phỏng.', 'Reach the bridge ring and choose the fire action to see the simulated effect.'],
  photo: ['Tới điểm chụp, kéo để chỉnh góc nhìn rồi chọn Chụp ảnh lưu niệm để lưu ảnh cảnh 3D.', 'Reach the photo spot, drag to frame your view and choose Take a souvenir photo to save the 3D scene.'],
  food: ['Tới quầy, chọn Thưởng thức món ngon để mở các gợi ý ẩm thực quanh địa điểm.', 'Reach the stall and choose Taste the local food to open nearby food suggestions.'],
  flute: ['Tới vòng sáng trên ruộng cao rồi chọn Thổi sáo để nghe giai điệu mô phỏng.', 'Reach the upper-terrace ring and choose the flute action to hear a simulated melody.'],
}
export function activityHint(kind, lang = 'vi') { return HINTS[kind]?.[lang === 'en' ? 1 : 0] ?? '' }

export function narrationScript(content, kind, lang) {
  return content ? [content.title, content.story, content.notice, activityHint(kind, lang)].filter(Boolean) : []
}

export function tourInstruction(status, lang = 'vi') {
  const hints = {
    planning: ['Đường đang được chuẩn bị. Bạn có thể xem trước câu chuyện của điểm đến.', 'Your route is being prepared. You can preview the destination story.'],
    finding: ['Đang tìm lối đi phù hợp tới điểm bạn chọn. Bạn có thể đọc trước câu chuyện trong lúc chờ.', 'A walking route to your stop is being prepared. Preview the story while it is found.'],
    following: ['Đường vàng đã sẵn sàng. Bạn có thể đi tay theo chỉ dẫn hoặc chọn Tự đi đến đây.', 'The gold trail is ready. Follow it manually or choose Walk here automatically.'],
    walking: ['Nhân vật đang tự đi. Kéo cảnh để nhìn quanh; dùng WASD hoặc cần điều hướng để chuyển sang đi tay.', 'Auto walking is active. Drag to look around; use WASD or the joystick to take manual control.'],
    paused: ['Tự đi đã tạm dừng. Khi muốn tiếp tục, chọn Tự đi tiếp để tìm đường từ vị trí hiện tại.', 'Auto walking is paused. Choose Resume walking to find a route from your current position.'],
    blocked: ['Nhân vật đã dừng trước đoạn bị cản. Chọn Thử đi tiếp hoặc điều khiển tay sang một vị trí khác.', 'The visitor stopped before an obstruction. Try walking again or move manually to another position.'],
    waiting: ['Tour đang dừng cho bạn khám phá. Thử tương tác, nghe câu chuyện rồi chọn Điểm tiếp theo khi sẵn sàng.', 'The tour is waiting for you to explore. Try the activity, listen to the story and choose Next stop when ready.'],
    arrived: ['Bạn đã tới nơi. Chọn nút hoạt động trên màn hình hoặc nhấn E để tương tác.', 'You have arrived. Choose the on-screen activity or press E to interact.'],
    complete: ['Tour đã kết thúc. Bạn có thể chọn thêm điểm hoặc tiếp tục khám phá tự do.', 'The tour has ended. Choose another stop or keep exploring freely.'],
  }
  return (hints[status] ?? ['Chọn một điểm trên bản đồ nhỏ để xem đường đi hoặc bắt đầu tour tham quan.', 'Choose a stop on the mini map for directions or start a guided tour.'])[lang === 'en' ? 1 : 0]
}
