import {Link} from 'react-router-dom'
import {useLanguage} from '../../i18n/LanguageContext.jsx'
export function TripLinkRetry({retry}){
 const {lang}=useLanguage()
 return <button type="button" onClick={retry} className="min-h-11 text-sm font-semibold underline">{lang==='vi'?'Chưa kiểm tra được đơn chung. Thử lại':'Could not check the combined order. Retry'}</button>
}
export default function TripOrderPaymentLink({orderId,service}){

 const {lang}=useLanguage()
 if(service) return <Link to={'/checkout/order/'+service.order_id} className="inline-flex min-h-11 items-center text-sm font-semibold text-chili underline">
  {['pending','awaiting_confirmation'].includes(service.state)
    ? (lang==='vi'?'Thanh toán hoặc huỷ trong đơn chung':'Pay or cancel in combined order')
    : (lang==='vi'?'Xem đơn chung':'View combined order')}
 </Link>
 return <div className="mt-4 rounded-xl border border-line-strong bg-surface p-4 text-sm"><p>{lang==='vi'?'Dịch vụ này thuộc đơn chuyến đi thanh toán chung.':'This service belongs to a combined trip order.'}</p><Link to={'/checkout/order/'+orderId} className="mt-2 inline-flex min-h-11 items-center font-semibold text-chili underline">{lang==='vi'?'Mở đơn & thanh toán chung':'Open combined order & payment'}</Link></div>
}
