export default function SmallTransferNotice({fare,amount,lang='vi'}){
  if(amount==null)return null
  const money=n=>Number(n).toLocaleString('vi-VN')+'đ'
  return <aside role="note" className="my-5 rounded-2xl border border-lantern/40 bg-lantern/10 p-4 text-sm leading-relaxed"><p className="font-bold">{lang==='vi'?'Thanh toán thử 1/1.000':'Test payment at 1/1,000'}</p><p>{lang==='vi'?`Giá minh hoạ ${money(fare)}. Mức thanh toán thử ${money(amount)}. Đây vẫn là chuyển khoản tiền thật; khoản hoàn tính theo mức thực trả và chính sách huỷ.`:`Illustrative fare ${money(fare)}. Test payment ${money(amount)}. This is a real bank transfer; refunds use the actual amount paid and the cancellation policy.`}</p></aside>
}
