export default function BookingProgress({stage=0,lang='vi',selectionLabel,detailsLabel,complete=false}){
 const steps=lang==='vi'?[selectionLabel??'Chọn dịch vụ',detailsLabel??'Thông tin đặt chỗ','Xem lịch trình và đơn','Thanh toán']:[selectionLabel??'Choose service',detailsLabel??'Booking details','Review itinerary and order','Payment']
 const activeStep = complete ? steps.length - 1 : stage
 return (
   <ol aria-label={lang === 'vi' ? 'Tiến trình đặt dịch vụ' : 'Booking progress'}
     className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-4">
     {steps.map((label, index) => {
       const done = complete || index < stage
       const tone = done ? 'bg-herb/10 text-herb' : index === stage ? 'bg-chili/10 font-bold text-chili' : 'bg-paper-2 text-ink-muted'
       return (
         <li key={index} aria-current={!complete && index === stage ? 'step' : undefined}
           className={`${index === activeStep ? 'flex' : 'hidden sm:flex'} min-h-11 items-center gap-2 rounded-lg px-3 py-2 text-sm ${tone}`}>
           <span aria-hidden className="hidden font-bold sm:inline">{done ? '✓' : index + 1}</span>
           <span>{label}</span>
           <span className="ml-auto sm:hidden">{done ? '✓' : `${index + 1} / ${steps.length}`}</span>
         </li>
       )
     })}
   </ol>
 )
}
