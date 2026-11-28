"""Updates the graduation report to the product as of 28/11/2026 and swaps in
the draw.io diagrams. Formatting of every paragraph is kept: only text changes.

    python update_report.py <in.docx> <out.docx>
"""
import copy
import sys
from pathlib import Path

import docx
from docx.shared import Emu
from PIL import Image

SRC, DST = sys.argv[1], sys.argv[2]
PNG = Path(__file__).resolve().parent.parent / 'png'
d = docx.Document(SRC)
done, missing = [], []


def set_text(p, text):
    runs = p.runs
    if not runs:
        p.add_run(text)
        return
    runs[0].text = text
    for r in runs[1:]:
        r._r.getparent().remove(r._r)


def para(prefix):
    for p in d.paragraphs:
        # the tables of contents repeat every heading and caption: skip them
        if p.style is not None and p.style.name.lower().startswith('toc'):
            continue
        if p.text.startswith(prefix):
            return p
    missing.append(prefix)
    return None


def replace(prefix, new):
    p = para(prefix)
    if p is not None:
        set_text(p, new)
        done.append(prefix)
    return p


def sub(prefix, old, new):
    p = para(prefix)
    if p is None:
        return
    if old not in p.text:
        missing.append(f'{prefix} :: {old}')
        return
    set_text(p, p.text.replace(old, new))
    done.append(prefix)


def insert_after(p, text):
    new = copy.deepcopy(p._p)
    p._p.addnext(new)
    q = docx.text.paragraph.Paragraph(new, p._parent)
    set_text(q, text)
    return q


def set_cell(cell, lines):
    ps = cell.paragraphs
    set_text(ps[0], lines[0])
    for extra in ps[1:]:
        extra._p.getparent().remove(extra._p)
    last = ps[0]
    for line in lines[1:]:
        last = insert_after(last, line)


def table(first_cell):
    for t in d.tables:
        if t.rows[0].cells[0].text.startswith(first_cell):
            return t
    missing.append(first_cell)
    return None


def row(t, label):
    for r in t.rows:
        if r.cells[0].text.strip() == label:
            return r
    missing.append(f'row {label}')
    return None


# --- Tóm tắt ---------------------------------------------------------------
sub('Về phương pháp, địa điểm', 'để nhận ra tên quán. Trợ lý FoodTrip trả lời câu hỏi về website và đọc yêu cầu lên lịch bằng bộ quy tắc, có sẵn cơ chế dùng mô hình PhoBERT tự huấn luyện khi được cấu hình.',
    'để nhận ra tên quán; chỉ khi bộ quy tắc không tìm được, mô hình ngôn ngữ lớn Gemini mới đọc lại và chỉ giữ tên viết nguyên văn trong video. Trợ lý FoodTrip kết hợp bộ quy tắc với mô hình PhoBERT tự huấn luyện để đọc ý định (đúng 97,1% trên tập kiểm thử sinh tự động và 98,4% trên tập câu viết tay), tìm câu trả lời trong 71 mục hỏi – đáp và dùng Gemini diễn đạt lại câu trả lời; cuộc trò chuyện của thành viên được lưu để mở lại về sau.')
replace('Hệ thống dùng React 19, Vite', 'Hệ thống dùng React 19, Vite và Tailwind CSS ở giao diện; Supabase (PostgreSQL với Row Level Security, Auth, Realtime, Storage và 23 Edge Functions) ở máy chủ; tích hợp bản đồ Track-Asia, Google Places, YouTube Data API, Gemini API, Hotelbeds và hai cổng thanh toán: chuyển khoản QR qua SePay (đã bật nhận tiền thật) và VNPay (sandbox). Cơ sở dữ liệu gồm 42 bảng qua 61 tệp migration. Sản phẩm phục vụ năm nhóm người dùng: khách vãng lai, thành viên, đối tác lưu trú, đơn vị tour và quản trị viên. Kết quả kiểm thử: 378/378 ca kiểm thử tự động và 92/92 ca kiểm thử giao diện đầu–cuối đạt.')

# --- Chương 1 --------------------------------------------------------------
sub('−\tMục tiêu hệ sinh thái', 'thanh toán qua VNPay (sandbox) và chuyển khoản QR qua SePay, chính sách huỷ và hoàn tiền;',
    'thanh toán chuyển khoản QR qua SePay và qua VNPay (sandbox), chính sách huỷ và hoàn tiền; đặt tour và thanh toán sau khi đơn vị tour xác nhận chỗ;')
sub('−\tMục tiêu mở rộng', 'chuẩn bị dữ liệu và quy trình huấn luyện mô hình PhoBERT cho trợ lý.',
    'huấn luyện mô hình PhoBERT cho trợ lý và dùng mô hình ngôn ngữ lớn Gemini một cách có kiểm soát.')
sub('Đề tài tập trung vào các phân hệ', 'đặt tour dạng giữ chỗ;', 'đặt tour và thanh toán tour;')
replace('Đề tài không đi sâu', 'Đề tài không đi sâu vào: cổng VNPay ở môi trường thật (VNPay chạy sandbox), kho phòng có hợp đồng của nhà cung cấp lớn (giá Hotelbeds chỉ mang tính tham khảo từ môi trường thử nghiệm), ứng dụng di động gốc.')
sub('Mô hình ra quyết định đa tiêu chí', 'xử lý ngôn ngữ tự nhiên tiếng Việt theo hướng quy tắc và mô hình PhoBERT;',
    'xử lý ngôn ngữ tự nhiên tiếng Việt theo hướng kết hợp quy tắc, mô hình PhoBERT tự huấn luyện và mô hình ngôn ngữ lớn có kiểm soát;')

# --- Chương 2 --------------------------------------------------------------
sub('React là thư viện', 'gồm hơn 40 tuyến đường', 'gồm 46 tuyến trang')
sub('React là thư viện', 'khoảng 29.600 dòng', 'khoảng 34.000 dòng')
replace('−\tPostgreSQL: 39 bảng', '−\tPostgreSQL: 42 bảng nghiệp vụ, khoảng 7.100 dòng SQL trong 61 tệp migration, hàm SQL (RPC) cho các thao tác cần tính nguyên tử như đặt phòng, duyệt đối tác, đối soát.')
sub('−\tRealtime và Storage', 'ảnh cơ sở lưu trú và ảnh tour.', 'ảnh cơ sở lưu trú, ảnh tour và ảnh đại diện.')
replace('−\tpg_cron:', '−\tpg_cron: 9 tác vụ định kỳ như huỷ đơn quá hạn thanh toán, huỷ yêu cầu tour quá 48 giờ, nhắc lịch du khách và đội ngũ đối tác, mời đánh giá, gửi email, dọn bộ nhớ đệm và dữ liệu vị trí, giữ máy chủ mô hình trợ lý luôn sẵn sàng.')
replace('Edge Functions là các hàm', 'Edge Functions là các hàm TypeScript chạy trên môi trường Deno ở phía máy chủ [8]. FoodTrip có 23 hàm, đảm nhận những việc không được làm ở trình duyệt vì cần khoá bí mật hoặc cần kiểm tra phía máy chủ: tạo và xác minh thanh toán VNPay, SePay; tìm khách sạn qua Hotelbeds; đọc dữ liệu công khai của video TikTok, YouTube và nhận diện quán; tra cứu chi tiết địa điểm; trợ lý FoodTrip và đọc yêu cầu lên lịch; gửi thông báo; xoá tài khoản theo yêu cầu của chủ tài khoản; kiểm tra trạng thái sẵn sàng của hệ thống.')
sub('VNPay là cổng thanh toán', 'theo nội dung chuyển khoản.', 'theo nội dung chuyển khoản. Ở thời điểm viết báo cáo, SePay đã chuyển sang chế độ nhận tiền thật; VNPay vẫn ở môi trường sandbox.')
h = para('2.9. PhoBERT')
if h is not None:
    set_text(h, '2.9. PhoBERT, Gemini và các công cụ học máy')
p = replace('PhoBERT là mô hình', 'PhoBERT là mô hình ngôn ngữ tiền huấn luyện cho tiếng Việt dựa trên kiến trúc RoBERTa [16]. Đề tài huấn luyện trên Google Colab hai mô hình dựa trên PhoBERT-base cho trợ lý: một mô hình hai đầu ra, gồm đầu phân loại ý định (20 ý định) và đầu gắn nhãn BIO cho 10 loại thông tin trong câu; và một bộ tìm câu trả lời trong 71 mục hỏi – đáp. Hai mô hình được xuất sang ONNX, nén int8 để vừa 512 MB bộ nhớ và chạy trên một dịch vụ Render. Máy chủ trợ lý để bộ quy tắc quyết định trước và chỉ dùng mô hình khi quy tắc kém chắc chắn (dưới 0,7) còn mô hình đủ chắc chắn (từ 0,8). Cách kết hợp này đọc đúng ý định 97,1% trên tập kiểm thử sinh tự động và 98,4% trên tập câu viết tay, so với 91,1% và 93,8% khi chỉ dùng quy tắc; bộ tìm câu trả lời đạt 73,8% ở vị trí đầu, so với 48,5% của cách so khớp từ.')
if p is not None:
    insert_after(p, 'Gemini là mô hình ngôn ngữ lớn của Google, được gọi qua Gemini API [21]. FoodTrip dùng Gemini ở bốn chỗ có kiểm soát: diễn đạt lại câu trả lời hỏi – đáp từ dữ liệu tìm được (RAG); đọc câu mô tả chuyến đi thành các trường của trình lập lịch ở chế độ JSON; viết nhận xét quán từ điểm và bình luận thật; tìm tên quán trong video khi bộ quy tắc không tìm được. Kết quả của Gemini luôn được kiểm tra lại: chỉ nhận giá trị nằm trong danh sách hợp lệ, chỉ giữ tên quán có nguyên văn trong video. Các phần xếp lịch trình, giá, đặt phòng, thanh toán và hoàn tiền không dùng AI.')
sub('Hình 2.1 thể hiện', 'bằng khoá giới hạn tên miền.', 'bằng khoá giới hạn tên miền. Edge Function assistant gọi mô hình trợ lý tự huấn luyện và Gemini; pg_cron dùng pg_net để gọi các Edge Function định kỳ, còn SePay gọi lại máy chủ qua webhook khi có tiền vào.')

# --- Chương 3 --------------------------------------------------------------
sub('−\tĐặt phòng tại khách sạn đối tác', 'thanh toán VNPay hoặc chuyển khoản QR', 'thanh toán chuyển khoản QR qua SePay hoặc VNPay (sandbox)')
replace('−\tĐặt tour dạng', '−\tĐặt tour: gửi yêu cầu giữ chỗ, thanh toán chuyển khoản sau khi đơn vị tour xác nhận chỗ; đánh giá sau chuyến đi.')
p = replace('−\tTrợ lý FoodTrip trên mọi trang', '−\tTrợ lý FoodTrip trên mọi trang: trả lời câu hỏi, ước tính chi phí, dự báo thời tiết, mở sẵn trình lập lịch; thành viên lưu và mở lại lịch sử trò chuyện.')
if p is not None:
    insert_after(p, '−\tQuản lý tài khoản: ảnh đại diện, thông tin cá nhân, đổi mật khẩu và tự xoá tài khoản.')

t = table('UC-06')
if t is not None:
    set_cell(row(t, 'Luồng sự kiện chính').cells[1], [
        '1. Người dùng mở khung chat ở góc màn hình và gõ câu hỏi.',
        '2. Edge Function assistant ẩn số điện thoại, email; bộ quy tắc đọc ý định và thông tin trong câu, mô hình PhoBERT tự huấn luyện hỗ trợ khi quy tắc kém chắc chắn.',
        '3. Với câu hỏi về website, chính sách: tìm mục hỏi – đáp phù hợp và để Gemini diễn đạt lại; với yêu cầu lên lịch: điền các trường của trình lập lịch và đưa liên kết mở trang Lịch trình; với câu hỏi chi phí, thời tiết, sự kiện, đơn của tôi: tính từ dữ liệu, không gửi cho AI.',
        '4. Người dùng đánh giá câu trả lời hữu ích hay không; thành viên mở lại cuộc trò chuyện cũ trong mục Lịch sử.'])
    set_cell(row(t, 'Hậu điều kiện').cells[1], ['Tin nhắn được lưu ẩn danh cùng đánh giá để làm dữ liệu huấn luyện; cuộc trò chuyện của thành viên được lưu vào tài khoản (30 cuộc gần nhất).'])
    done.append('UC-06')
t = table('UC-08')
if t is not None:
    set_cell(row(t, 'Mô tả').cells[1], ['Thanh toán đơn bằng chuyển khoản QR qua SePay hoặc qua VNPay (sandbox).'])
    done.append('UC-08')
t = table('UC-10')
if t is not None:
    set_cell(row(t, 'Mô tả').cells[1], ['Gửi yêu cầu giữ chỗ cho một lịch khởi hành của tour và thanh toán sau khi đơn vị tour xác nhận.'])
    set_cell(row(t, 'Luồng sự kiện chính').cells[1], [
        '1. Người dùng chọn tour và ngày khởi hành, nhập số người lớn, trẻ em, hạng lưu trú, tên, số điện thoại.',
        '2. Hệ thống tính giá ở máy chủ, kiểm tra sức chứa, lưu yêu cầu kèm bản chụp thông tin tour và thông báo cho đơn vị tour.',
        '3. Đơn vị tour xác nhận trong vòng 48 giờ và phân công hướng dẫn viên.',
        '4. Nếu đơn vị thu tiền qua FoodTrip, du khách quét mã QR để thanh toán; hệ thống nhắc lịch lúc 8 giờ sáng hôm trước.'])
    set_cell(row(t, 'Hậu điều kiện').cells[1], ['Yêu cầu ở trạng thái đã xác nhận và đã thanh toán (hoặc thanh toán trực tiếp với đơn vị); tour được xếp vào lịch trình nếu người dùng chọn.'])
    done.append('UC-10')
sub('Cơ sở dữ liệu gồm 39 bảng', 'Cơ sở dữ liệu gồm 39 bảng trong schema public, được tạo qua 53 tệp migration.',
    'Cơ sở dữ liệu gồm 42 bảng trong schema public, được tạo qua 61 tệp migration. Hai sơ đồ thể hiện các bảng chính cùng khoá chính, khoá ngoại và một số cột quan trọng; đường nét đứt là liên kết logic không đặt khoá ngoại (theo mã địa điểm).')

# --- Chương 4 --------------------------------------------------------------
replace('➢\tÁp dụng 53 tệp migration', '➢\tÁp dụng 61 tệp migration theo thứ tự bằng Supabase CLI để tạo bảng, hàm, chính sách RLS, bucket lưu ảnh và tác vụ pg_cron.')
replace('➢\tTriển khai 22 Edge Functions', '➢\tTriển khai 23 Edge Functions; lưu các khoá bí mật bằng lệnh supabase secrets set (khoá Google Places, YouTube, Hotelbeds, Gemini, VNPay, SePay, dịch vụ email, địa chỉ và mã truy cập của mô hình trợ lý).')
replace('Tại thời điểm viết báo cáo', 'Tại thời điểm viết báo cáo, cơ sở dữ liệu trên Supabase đã được áp dụng đủ 61 migration (ngày 28/11/2026) và mọi Edge Function đã chạy bản mới nhất. Webhook SePay đã được cấu hình với tài khoản ảo BIDV, xác thực bằng API key, và chế độ thanh toán thử đã tắt. Mô hình trợ lý chạy trên Render, được một tác vụ định kỳ gọi mỗi 10 phút để không rơi vào trạng thái ngủ. Giao diện đã có cấu hình triển khai cho Cloudflare Pages và Vercel, đang chờ chốt tên miền.')
p = para('Hình 4.3: Giao diện trợ lý')
if p is not None:
    nxt = p._p.getnext()
    q = docx.text.paragraph.Paragraph(nxt, p._parent)
    if q.text.strip():
        set_text(q, 'Khung chat trợ lý có trên mọi trang. Bên trái: câu hỏi “giữ phòng bao lâu” được trả lời theo chính sách, kèm tình trạng đơn của chính tài khoản và các câu hỏi gợi ý tiếp theo. Bên phải: thành viên đã đăng nhập bấm nút Lịch sử ở đầu khung chat để mở lại hoặc xoá các cuộc trò chuyện trước. Ảnh chụp với máy chủ giả lập.')
        done.append('4.3 note')
replace('Hệ thống được kiểm thử ở ba mức', 'Hệ thống được kiểm thử ở ba mức: (1) kiểm thử đơn vị và tích hợp bằng node --test cho thuật toán, nghiệp vụ và phân quyền; (2) kiểm thử phân quyền trên toàn bộ lược đồ bằng cách áp dụng cả 61 migration lên PGlite; (3) kiểm thử giao diện đầu–cuối bằng Playwright ở hai độ rộng 375 px và 1280 px với máy chủ giả lập, không ghi dữ liệu thật. Lần chạy ngày 28/11/2026: 378/378 ca kiểm thử đơn vị và tích hợp đạt; kiểm thử giao diện đầu–cuối với máy chủ giả lập: 92/92 ca đạt (46 kịch bản trên mỗi độ rộng màn hình). Lần chạy ngày 18/11/2026 với Supabase chạy cục bộ trên Docker, dùng Auth và PostgreSQL thật: 8/8 ca đạt.')
t = next((x for x in d.tables if x.rows[0].cells[0].text.strip() == 'STT' and x.rows[0].cells[1].text.strip() == 'Tên testcase'), None)
if t is not None and t.rows[-1].cells[0].text.strip() == '30':
    new_rows = [
        ('31', 'Lịch sử trò chuyện với trợ lý', 'Thành viên hỏi trợ lý, mở mục Lịch sử, mở lại cuộc cũ, xoá; tài khoản khác thử đọc', 'Lưu sau mỗi lượt; mở lại đúng nội dung; chỉ chủ tài khoản đọc được; giữ 30 cuộc gần nhất; xoá theo tài khoản', 'Đạt'),
        ('32', 'Thanh toán khách sạn qua giao diện', 'Chọn phòng đối tác, đặt phòng, quét QR (chế độ thật và mô phỏng)', 'Hiện QR, số tài khoản, số tiền; tự chuyển sang “Đã nhận thanh toán” khi tiền về', 'Đạt'),
        ('33', 'Ghi công ảnh theo giấy phép', 'Mở trang tour, khách sạn có ảnh Wikimedia; mở trang Nguồn ảnh', 'Mỗi ảnh hiện tác giả, giấy phép; trang Nguồn ảnh liệt kê đủ 181 ảnh', 'Đạt'),
    ]
    for cells in new_rows:
        tr = copy.deepcopy(t.rows[-1]._tr)
        t._tbl.append(tr)
        r = t.rows[-1]
        for c, v in zip(r.cells, cells):
            set_cell(c, [v])
    done.append('test rows')
replace('Sau khi có Docker', 'Sau khi có Docker, các nội dung trước đây chưa kiểm thử được đã được kiểm thử với Supabase chạy cục bộ: đăng ký, đăng nhập qua giao diện với Supabase Auth thật và hai kết nối độc lập cùng tranh phòng cuối cùng. Toàn bộ luồng đặt phòng và thanh toán đã được dựng lại trên PostgreSQL dạng WebAssembly với đủ 61 migration (đặt phòng, mô phỏng chuyển khoản, đơn chuyển sang đã thanh toán). Chế độ nhận tiền thật của SePay đã được bật nhưng chưa có giao dịch chuyển khoản thật đầu tiên tại thời điểm viết báo cáo. Những nội dung chưa kiểm thử được: email thật, GPS trên hai điện thoại thật và kiểm thử tải.')

# --- Chương 5 --------------------------------------------------------------
sub('−\tXây dựng website FoodTrip', 'với hơn 40 tuyến đường', 'với 46 tuyến trang')
replace('−\tChia sẻ quán từ video TikTok, YouTube bằng bộ quy tắc', '−\tChia sẻ quán từ video TikTok, YouTube bằng bộ quy tắc kết hợp cơ sở dữ liệu quán; Gemini chỉ được dùng khi bộ quy tắc không tìm được và chỉ giữ tên quán có nguyên văn trong video; dựng lại kế hoạch khi video là lịch trình.')
replace('−\tHệ sinh thái đặt chỗ', '−\tHệ sinh thái đặt chỗ: khách sạn đối tác với tồn phòng theo ngày, thanh toán chuyển khoản QR qua SePay (đã bật nhận tiền thật) và VNPay sandbox, giữ phòng 30 phút, bốn mức chính sách huỷ và hoàn tiền; tour giữ chỗ với xác nhận trong 48 giờ và thanh toán chuyển khoản sau khi đơn vị xác nhận.')
replace('−\tCơ sở dữ liệu 39 bảng', '−\tCơ sở dữ liệu 42 bảng với RLS cho mọi bảng, 9 tác vụ định kỳ; 23 Edge Functions chạy trực tuyến.')
p = replace('−\t290 ca kiểm thử', '−\t378 ca kiểm thử tự động đạt; 100 ca kiểm thử đầu–cuối đạt, gồm 92 ca với máy chủ giả lập và 8 ca với Supabase thật chạy cục bộ.')
if p is not None:
    q = insert_after(p, '−\tTrợ lý FoodTrip: mô hình PhoBERT tự huấn luyện (nén int8, chạy trên Render) kết hợp bộ quy tắc đọc đúng ý định 97,1% / 98,4%; bộ tìm câu trả lời trong 71 mục hỏi – đáp; Gemini diễn đạt lại câu trả lời; thành viên lưu và mở lại lịch sử trò chuyện.')
    insert_after(q, '−\tTài khoản và nội dung: ảnh đại diện, tự xoá tài khoản; 181 ảnh minh hoạ từ Wikimedia Commons được ghi tác giả và giấy phép ngay dưới ảnh và trên trang Nguồn ảnh.')
t = table('Mục tiêu')
if t is not None:
    r = row(t, 'Đặt phòng, thanh toán')
    if r is not None:
        set_cell(r.cells[1], ['Tồn phòng theo ngày, chuyển khoản QR SePay đã bật nhận tiền thật, VNPay sandbox'])
        set_cell(r.cells[3], ['Hoàn thành; VNPay còn sandbox'])
    r = row(t, 'Đặt tour')
    if r is not None:
        set_cell(r.cells[1], ['Giữ chỗ, xác nhận 48 giờ, thanh toán QR sau xác nhận, nhắc lịch, đánh giá'])
        set_cell(r.cells[3], ['Hoàn thành'])
    r = row(t, 'Trợ lý FoodTrip')
    if r is not None:
        set_cell(r.cells[1], ['Quy tắc kết hợp mô hình PhoBERT, 71 mục hỏi – đáp, Gemini diễn đạt, đọc yêu cầu lên lịch, lịch sử trò chuyện'])
        set_cell(r.cells[3], ['Hoàn thành'])
    r = row(t, 'Mô hình PhoBERT cho trợ lý')
    if r is not None:
        set_cell(r.cells[1], ['Đã huấn luyện, nén int8, chạy trên Render; đúng ý định 97,1% / 98,4%'])
        set_cell(r.cells[3], ['Hoàn thành; mô hình sinh câu trả lời LoRA chưa bật'])
    done.append('table 5.1')
replace('−\tMô hình PhoBERT cho trợ lý chưa', '−\tMô hình sinh câu trả lời (LoRA) đã huấn luyện nhưng chưa bật vì từng bịa tên quán khi thiếu dữ liệu quán và chạy chậm trên máy chủ CPU miễn phí; Gemini đang đảm nhận phần diễn đạt. Mô hình nhận dạng tên quán (NER) đã huấn luyện một lần nhưng F1 trên chú thích thật chỉ đạt 40,13% nên không được tích hợp.')
replace('−\tGiao diện chưa được triển khai công khai', '−\tGiao diện chưa được triển khai công khai với tên miền riêng (đã có cấu hình cho Cloudflare Pages và Vercel); email xác nhận và email thông báo chưa gửi qua dịch vụ email riêng.')
replace('−\tThanh toán mới ở môi trường thử nghiệm', '−\tVNPay mới ở môi trường sandbox; giá Hotelbeds chỉ là tham khảo. Hai tour (vườn dâu Đà Lạt, bảo tàng cà phê Buôn Ma Thuột) chưa có ảnh đúng địa điểm vì chưa tìm được ảnh có giấy phép tự do phù hợp.')
replace('−\tChưa kiểm thử tải', '−\tChưa kiểm thử tải với khối lượng dữ liệu lớn và chưa thực hiện giao dịch chuyển khoản thật đầu tiên qua SePay để kiểm chứng trọn luồng trên máy chủ thật.')
replace('−\tHuấn luyện mô hình PhoBERT trên Google Colab', '−\tDùng các tin nhắn thật đã được đánh giá để huấn luyện lại mô hình trợ lý và bộ tìm câu trả lời (bổ sung các mục hỏi – đáp mới về tài khoản); thêm bước kiểm tra chặn tên quán không có thật trước khi bật mô hình sinh câu trả lời tự huấn luyện.')
replace('−\tTriển khai giao diện lên dịch vụ lưu trữ web', '−\tTriển khai giao diện lên Cloudflare Pages hoặc Vercel với tên miền riêng; cấu hình Resend để gửi email xác nhận đăng ký và email thông báo.')
replace('−\tChuyển VNPay sang môi trường thật', '−\tChuyển VNPay sang môi trường thật sau khi hoàn tất thủ tục với cổng thanh toán.')

# --- Tài liệu tham khảo -------------------------------------------------------
p = para('[20]')
if p is not None and para('[21]') is None:
    insert_after(p, '[21]\tGoogle, “Gemini API documentation.” [Trực tuyến]. Available: https://ai.google.dev/gemini-api/docs.')
    done.append('ref 21')

# --- Phụ lục: ba bảng mới --------------------------------------------------------
sub('Phụ lục trình bày chi tiết các cột của 39 bảng', '39 bảng', '42 bảng')
cap = para('Bảng PL.39')
ptab = table('Tên cột') if cap is None else None
if cap is not None:
    # the content_reports table follows its caption
    tbl_el = cap._p.getnext()
    while not tbl_el.tag.endswith('}tbl'):
        tbl_el = tbl_el.getnext()
    anchor = tbl_el
    extra = [
        ('Bảng PL.40: Bảng assistant_conversations (Lịch sử trò chuyện với trợ lý)', [
            ('id', 'uuid', 'Khoá chính'), ('user_id', 'uuid', 'Chủ cuộc trò chuyện (FK → auth.users, xoá theo tài khoản)'),
            ('title', 'text', 'Câu hỏi đầu tiên, dùng làm tên trong danh sách'), ('state', 'jsonb', 'Các tin nhắn, chuyến đi đang bàn, câu trợ lý đang hỏi lại'),
            ('created_at', 'timestamptz', 'Thời điểm tạo'), ('updated_at', 'timestamptz', 'Lần lưu gần nhất')]),
        ('Bảng PL.41: Bảng tour_operator_payouts (Tài khoản nhận tiền của đơn vị tour)', [
            ('operator_id', 'uuid', 'Khoá chính, đơn vị tour (FK)'), ('bank_name', 'text', 'Ngân hàng'),
            ('account_number', 'text', 'Số tài khoản'), ('account_holder', 'text', 'Chủ tài khoản'), ('updated_at', 'timestamptz', 'Thời điểm cập nhật')]),
        ('Bảng PL.42: Bảng mock_sepay_requests (Giao dịch SePay mô phỏng)', [
            ('user_id', 'uuid', 'Khoá chính, người mô phỏng (FK)'), ('request_key', 'uuid', 'Khoá chính, chống gửi trùng'),
            ('booking_id', 'uuid', 'Đơn được mô phỏng (FK)'), ('scenario', 'text', 'Tình huống: đủ tiền, thiếu tiền, bù tiền, sai mã, sai tài khoản'),
            ('transaction_id', 'bigint', 'Mã giao dịch mô phỏng (số âm, không trùng giao dịch thật)')]),
    ]
    for caption, rows in extra:
        new_cap = copy.deepcopy(cap._p)
        anchor.addnext(new_cap)
        set_text(docx.text.paragraph.Paragraph(new_cap, cap._parent), caption)
        new_tbl = copy.deepcopy(tbl_el)
        new_cap.addnext(new_tbl)
        tb = docx.table.Table(new_tbl, cap._parent)
        while len(tb.rows) > len(rows) + 1:
            tb._tbl.remove(tb.rows[-1]._tr)
        for r, vals in zip(tb.rows[1:], rows):
            for c, v in zip(r.cells, vals):
                set_cell(c, [v])
        anchor = new_tbl
    done.append('appendix')

# --- Sơ đồ ------------------------------------------------------------------
diagrams = ['2.1-kien-truc', '3.1-uc-tong-quat', '3.2-uc-khach-vang-lai', '3.3-uc-thanh-vien', '3.4-uc-doi-tac-luu-tru',
            '3.5-uc-don-vi-tour', '3.6-uc-quan-tri-vien', '3.7-hd-dang-nhap', '3.8-hd-lap-lich-trinh', '3.9-hd-chia-se-video',
            '3.10-hd-dat-phong', '3.11-hd-dat-tour', '3.12-hd-duyet-doi-tac', '3.13-hd-tro-ly', '3.14-tt-dang-nhap',
            '3.15-tt-lap-luu-lich-trinh', '3.16-tt-chia-se-video', '3.17-tt-thanh-toan-vnpay', '3.18-tt-thanh-toan-sepay',
            '3.19-tt-tro-ly', '3.20-tt-duyet-doi-tac', '3.21-csdl-du-khach-cong-dong', '3.22-csdl-dat-cho-doi-tac']
shapes = list(d.inline_shapes)
assert len(shapes) == 44, len(shapes)
MAX_W = max(s.width for s in shapes[2:25])
MAX_H = Emu(int(MAX_W * 1.42))   # leave room for the caption on a portrait page
for shape, name in zip(shapes[2:25], diagrams):
    path = PNG / f'{name}.png'
    w, hgt = Image.open(path).size
    blip = shape._inline.graphic.graphicData.pic.blipFill.blip
    part = d.part.related_parts[blip.embed]
    part._blob = path.read_bytes()
    width = MAX_W
    height = int(width * hgt / w)
    if height > MAX_H:
        height = MAX_H
        width = int(height * w / hgt)
    shape.width, shape.height = Emu(width), Emu(height)
done.append('23 diagrams')

# --- Ảnh giao diện mới (chụp với máy chủ giả lập, dữ liệu kiểm thử) ---------------
SHOTS = Path(__file__).resolve().parents[2] / 'anh-moi'


def fit_picture(shape, path, max_w):
    w, hgt = Image.open(path).size
    shape.width, shape.height = Emu(int(max_w)), Emu(int(max_w * hgt / w))


# Hình 4.3: khung chat và danh sách lịch sử trò chuyện, đặt cạnh nhau.
chat = shapes[27]
blip = chat._inline.graphic.graphicData.pic.blipFill.blip
d.part.related_parts[blip.embed]._blob = (SHOTS / 'tro-ly-ghep.png').read_bytes()
fit_picture(chat, SHOTS / 'tro-ly-ghep.png', min(chat.width, MAX_W * 0.8))
done.append('figure 4.3')

# Hai hình quản trị dời số để nhường chỗ cho Hình 4.18 mới.
sub('Hình 4.19: Giao diện vai trò', 'Hình 4.19', 'Hình 4.20')
sub('Hình 4.18: Giao diện trang quản trị', 'Hình 4.18', 'Hình 4.19')
sub('Ghi chú: các hình', '4.17, 4.18 được chụp', '4.17, 4.18, 4.19 được chụp')
t = table('Mục tiêu')
if t is not None:
    for label, old, new in [('Quản trị', 'Hình 4.18', 'Hình 4.19'), ('Đặt phòng, thanh toán', 'UC-07 đến UC-09', 'UC-07 đến UC-09, Hình 4.18')]:
        r = row(t, label)
        if r is not None and old in r.cells[2].text:
            set_cell(r.cells[2], [r.cells[2].text.replace(old, new)])

# Mục 4.6.3 mới: trang thanh toán chuyển khoản QR, sau phần mô tả Hình 4.17.
cap17 = para('Hình 4.17:')
if cap17 is not None:
    desc17 = docx.text.paragraph.Paragraph(cap17._p.getnext(), cap17._parent)
    img17 = docx.text.paragraph.Paragraph(cap17._p.getprevious(), cap17._parent)
    head17 = docx.text.paragraph.Paragraph(img17._p.getprevious(), cap17._parent)
    new_head = copy.deepcopy(head17._p)
    new_img = copy.deepcopy(img17._p)
    new_cap = copy.deepcopy(cap17._p)
    new_desc = copy.deepcopy(desc17._p)
    desc17._p.addnext(new_head)
    new_head.addnext(new_img)
    new_img.addnext(new_cap)
    new_cap.addnext(new_desc)
    P = lambda el: docx.text.paragraph.Paragraph(el, cap17._parent)
    set_text(P(new_head), '4.6.3. Giao diện đặt phòng và thanh toán tại cơ sở đối tác')
    set_text(P(new_cap), 'Hình 4.18: Giao diện thanh toán chuyển khoản QR')
    set_text(P(new_desc), 'Sau khi đặt phòng tại cơ sở đối tác, du khách được chuyển tới trang thanh toán: mã VietQR đã điền sẵn số tiền và nội dung là mã đơn, kèm thông tin để chuyển khoản thủ công và thời hạn giữ phòng 30 phút. Trang tự kiểm tra trạng thái đơn và chuyển sang “Đã nhận thanh toán” kèm phiếu đặt phòng khi webhook SePay báo tiền về. Ảnh chụp với máy chủ giả lập; số tài khoản là số minh hoạ.')
    rid, _ = d.part.get_or_add_image(str(SHOTS / 'thanh-toan-qr.png'))
    from docx.oxml.ns import qn as _qn
    nb = new_img.find('.//' + _qn('a:blip'))
    nb.set(_qn('r:embed'), rid)
    ext = new_img.find('.//' + _qn('wp:extent'))
    w, hgt = Image.open(SHOTS / 'thanh-toan-qr.png').size
    cx = int(MAX_W)
    cy = int(cx * hgt / w)
    ext.set('cx', str(cx)); ext.set('cy', str(cy))
    for xfrm in new_img.iter(_qn('a:xfrm')):
        a_ext = xfrm.find(_qn('a:ext'))
        if a_ext is not None:
            a_ext.set('cx', str(cx)); a_ext.set('cy', str(cy))
    # a copied drawing must not reuse the original's id
    for doc_pr in new_img.iter(_qn('wp:docPr')):
        doc_pr.set('id', '9418'); doc_pr.set('name', 'Hình 4.18')
    done.append('figure 4.18')

# Ask Word to refresh the tables of contents when the file is opened.
settings = d.settings.element
from docx.oxml.ns import qn
if settings.find(qn('w:updateFields')) is None:
    el = settings.makeelement(qn('w:updateFields'), {qn('w:val'): 'true'})
    settings.append(el)

d.save(DST)
print('done', len(done))
print('missing', missing)
