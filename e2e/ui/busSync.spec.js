import {approveItinerary, withCompletedItinerary} from '../fixtures/itineraryReview.js'
import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

const ticketId = '40000000-0000-4000-8000-000000000001'
const operatorId = '40000000-0000-4000-8000-000000000002'
const tripId = '40000000-0000-4000-8000-000000000003'
const ticket = () => ({ id:ticketId,status:'confirmed',payment_method:'direct',payment_status:'unpaid',seats:['01'],total_price:200000,phone:'0900000000',passenger_name:'Demo',payment_code:'FT1234567890',trip:{ id:tripId,departs_at:'2027-06-20T07:00:00+07:00',arrives_at:'2027-06-20T13:00:00+07:00',operator:{id:operatorId,name:'Demo Bus'},vehicle:{name:'Coach'},route:{from_name:'Hà Nội',to_name:'Sa Pa',pickup:'Bến xe',dropoff:'Bến xe'} } })

async function setup(page, { historyFails = false, owner = false, paidDirect = false, quoteFails = false, quoteAllowed = true, awaitingOnline = false } = {}) {
  const mock = await mockBackend(page, { role:'customer' })
  let current=ticket(), broken=historyFails, heldRead=false, releaseRead=null
  if (paidDirect) current={...current,status:'boarded',payment_status:'paid'}
  if (awaitingOnline) current={...current,status:'held',payment_method:'online',hold_until:new Date(Date.now()+900000).toISOString()}
  let quoteBroken=quoteFails,quoteToken='quote-v1'
  let notices=[]
  await page.route('**/rest/v1/notifications?*',r=>r.fulfill({json:notices}))
  const calls=[]
  await page.route('**/rest/v1/rpc/bus_*', async r => {
    const name=new URL(r.request().url()).pathname.split('/').at(-1)
    calls.push(name)
    if(name==='bus_my_operators') return r.fulfill({json:owner?[{id:operatorId,name:'Demo Bus',status:'approved',role:'owner',commission_pct:10,payment:{online:true,direct:true}}]:[]})
    if(name==='bus_ticket') {
      const snapshot=structuredClone(current)
      const requested=r.request().postDataJSON().p_ticket
      snapshot.id=requested
      if(requested!==ticketId) snapshot.passenger_name='mô phỏng vé thứ hai'
      if(heldRead && requested===ticketId) await new Promise(resolve=>{releaseRead=resolve})
      return r.fulfill({json:snapshot})
    }
    if(name==='bus_my_tickets') return broken?r.fulfill({status:503,json:{message:'network-unavailable'}}):r.fulfill({json:[current]})
    if(name==='bus_refund_quote') return quoteBroken?r.fulfill({status:503,json:{message:'quote-unavailable'}}):r.fulfill({json:{quote_token:quoteToken,cancellable:quoteAllowed,unpaid:current.payment_status!=='paid',refund:current.payment_status==='paid'?current.total_price:0}})
    if(name==='bus_cancel_ticket_checked') {
      if(r.request().postDataJSON().p_quote_token!==quoteToken)return r.fulfill({status:400,json:{message:'quote-changed'}})
      current={...current,status:'cancelled',payment_status:current.payment_status==='paid'?'refund_pending':current.payment_status}
      notices=[{id:'bus-cancel-notice',kind:'bus.cancelled',title:'Đã cập nhật huỷ vé xe',body:'Vé đã huỷ trên máy chủ',link:'/bus/ticket/'+ticketId,read_at:null,created_at:new Date().toISOString()}]
      return r.fulfill({json:current})
    }
    if(name==='bus_operator_overview') return r.fulfill({json:{vehicles:[],routes:[],trips:[]}})
    return r.fulfill({json:[]})
  })
  return { ...mock,calls,changeQuote:()=>{quoteToken='quote-v2'},changeStatus:status=>{current={...current,status}},pay:()=>{current={...current,status:'confirmed',payment_status:'paid'}},recoverQuote:()=>{quoteBroken=false},failHistory:()=>{broken=true},recoverHistory:()=>{broken=false},holdRead:()=>{heldRead=true},hasHeldRead:()=>!!releaseRead,release:()=>{heldRead=false;releaseRead?.()} }
}

test('changed cancellation quote requires review and success refreshes the bus bell immediately',async({page})=>{
  const mock=await setup(page)
  await page.goto('/bus/ticket/'+ticketId)
  await page.getByRole('button',{name:'Huỷ vé',exact:true}).click()
  const submit=page.getByRole('button',{name:'Xác nhận huỷ',exact:true})
  await expect(submit).toBeEnabled()
  mock.changeQuote()
  await submit.click()
  await expect(page.getByText(/Điều kiện huỷ hoặc số tiền hoàn vừa thay đổi/)).toBeVisible()
  await expect(page.getByTestId('bus-ticket')).toContainText('Đã xác nhận')
  await submit.click()
  await expect(page.getByTestId('bus-ticket')).toContainText('Đã huỷ')
  await expect(page.getByRole('button',{name:'Thông báo (1 chưa đọc)',exact:true})).toBeVisible()
  await page.getByRole('button',{name:'Thông báo (1 chưa đọc)',exact:true}).click()
  await page.getByRole('button',{name:'Vé xe',exact:true}).click()
  await expect(page.getByRole('menuitem',{name:/Đã cập nhật huỷ vé xe/})).toBeVisible()
  mock.assertNoErrors()
})

test('another FoodTrip tab signals a server refresh without sending private booking data',async({page,context})=>{
  const mock=await setup(page)
  await page.goto('/bus/ticket/'+ticketId)
  await expect(page.getByTestId('bus-ticket')).toContainText('Đã xác nhận')
  const other=await context.newPage()
  await other.goto('/contact')
  mock.changeStatus('cancelled')
  await other.evaluate(()=>{const c=new BroadcastChannel('foodtrip-booking-updates');c.postMessage('changed');c.close()})
  await expect(page.getByTestId('bus-ticket')).toContainText('Đã huỷ')
  await other.close()
  mock.assertNoErrors()
})

test('partially transferred funds require reconciliation instead of zero-refund cancellation',async({page})=>{
  const mock=await setup(page,{awaitingOnline:true})
  await page.route('**/rpc/bus_refund_quote',r=>r.fulfill({json:{cancellable:false,reason:'payment-in-progress',received:100000,refund:0,quote_token:'partial-v1'}}))
  await page.goto('/bus/ticket/'+ticketId)
  await page.getByRole('button',{name:'Huỷ vé',exact:true}).click()
  await expect(page.getByText(/Vé đã nhận một phần tiền chuyển khoản/)).toBeVisible()
  await expect(page.getByRole('button',{name:'Xác nhận huỷ',exact:true})).toBeDisabled()
  expect(mock.calls.filter(n=>n==='bus_cancel_ticket_checked')).toHaveLength(0)
  mock.assertNoErrors()
})

test('Back/Forward restores search fields with the submitted URL and preserves unsent drafts',async({page})=>{
  await setup(page)
  await page.goto('/bus?from=hanoi&to=sapa&date=2027-01-01&people=2')
  await page.getByRole('combobox',{name:'Điểm đi',exact:true}).selectOption('da-nang')
  await page.getByRole('combobox',{name:'Điểm đến',exact:true}).selectOption('hue')
  await page.getByRole('button',{name:'Tìm chuyến',exact:true}).click()
  await page.waitForURL(/from=da-nang/)
  await page.goBack({waitUntil:'domcontentloaded'})
  await expect(page.getByRole('combobox',{name:'Điểm đi',exact:true})).toHaveValue('hanoi')
  await expect(page.getByRole('combobox',{name:'Điểm đến',exact:true})).toHaveValue('sapa')
  await page.goForward({waitUntil:'domcontentloaded'})
  await expect(page.getByRole('combobox',{name:'Điểm đi',exact:true})).toHaveValue('da-nang')
  await page.getByLabel('Số khách',{exact:true}).fill('5')
  await expect(page).toHaveURL(/people=2$/)
})

test('bus history errors remain visible and retry restores tickets',async({page})=>{
  const mock=await setup(page,{historyFails:true})
  await page.goto('/bookings')
  await expect(page.locator('#bus [role="alert"]')).toContainText('Chưa tải được vé xe')
  await expect(page.locator('#bus')).not.toContainText('Chưa có vé xe nào')
  mock.recoverHistory()
  await page.locator('#bus').getByRole('button',{name:'Thử lại',exact:true}).click()
  await expect(page.locator(`#bus a[href="/bus/ticket/${ticketId}"]`)).toBeVisible()
  await expect(page.locator('#bus [role="alert"]')).toHaveCount(0)
  mock.failHistory()
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await expect(page.locator('#bus [role="alert"]')).toContainText('Chưa tải được vé xe')
  await expect(page.locator(`#bus a[href="/bus/ticket/${ticketId}"]`)).toBeVisible()
  mock.assertNoErrors()
})

test('confirmed tickets refresh on focus and ticket history follows the same server state',async({page})=>{
  const mock=await setup(page)
  await page.goto('/bus/ticket/'+ticketId)
  await expect(page.getByTestId('bus-ticket')).toContainText('Đã xác nhận')
  mock.changeStatus('cancelled')
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await expect(page.getByTestId('bus-ticket')).toContainText('Đã huỷ')
  await expect(page.getByRole('button',{name:'Huỷ vé',exact:true})).toHaveCount(0)
  await page.locator('a[href="/bookings#bus"]').click()
  await expect(page.locator('#bus')).toContainText('Đã huỷ')
  mock.assertNoErrors()
})

test('confirmed tickets also poll without a focus event',async({page})=>{
  const mock=await setup(page)
  await page.clock.install()
  await page.goto('/bus/ticket/'+ticketId)
  await expect(page.getByTestId('bus-ticket')).toContainText('Đã xác nhận')
  mock.changeStatus('cancelled')
  await page.clock.fastForward(11000)
  await expect(page.getByTestId('bus-ticket')).toContainText('Đã huỷ')
  mock.assertNoErrors()
})

test('a slow earlier read cannot restore a locally cancelled ticket',async({page})=>{
  const mock=await setup(page)
  await page.goto('/bus/ticket/'+ticketId)
  await expect(page.getByTestId('bus-ticket')).toContainText('Đã xác nhận')
  mock.holdRead()
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await expect.poll(mock.hasHeldRead).toBe(true)
  try {
    await page.getByRole('button',{name:'Huỷ vé',exact:true}).click()
    await page.getByRole('button',{name:'Xác nhận huỷ',exact:true}).click()
    await expect(page.getByTestId('bus-ticket')).toContainText('Đã huỷ')
    const response=page.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/rpc/bus_ticket'))
    mock.release()
    await (await response).finished()
    await page.evaluate(()=>new Promise(resolve=>setTimeout(resolve,150)))
    await expect(page.getByTestId('bus-ticket')).toContainText('Đã huỷ')
  } finally {mock.release()}
  mock.assertNoErrors()
})

test('the account menu exposes only the assigned bus workspace',async({page})=>{
  const mock=await setup(page,{owner:true})
  await page.goto('/account')
  const mobile=page.viewportSize().width<1280
  await page.getByRole('button',{name:mobile?'Mở menu':'Tài khoản',exact:true}).click()
  const link=page.getByRole(mobile?'link':'menuitem',{name:'Quản lý nhà xe',exact:true})
  await expect(link).toHaveAttribute('href',`/partner/bus?operator=${operatorId}`)
  await link.click()
  await expect(page.getByRole('heading',{name:'Quản lý nhà xe',exact:true})).toBeVisible()
  mock.assertNoErrors()
})

test('hidden tabs pause polling and refresh immediately when visible again',async({page})=>{
  const mock=await setup(page)
  await page.clock.install()
  await page.goto('/bus/ticket/'+ticketId)
  await expect(page.getByTestId('bus-ticket')).toContainText('Đã xác nhận')
  await page.evaluate(()=>Object.defineProperty(document,'visibilityState',{get:()=>window.busHidden?'hidden':'visible',configurable:true}))
  await page.evaluate(()=>{window.busHidden=true;document.dispatchEvent(new Event('visibilitychange'))})
  const before=mock.calls.filter(n=>n==='bus_ticket').length
  mock.changeStatus('cancelled')
  await page.clock.fastForward(30000)
  expect(mock.calls.filter(n=>n==='bus_ticket').length).toBe(before)
  await page.evaluate(()=>{window.busHidden=false;document.dispatchEvent(new Event('visibilitychange'))})
  await expect(page.getByTestId('bus-ticket')).toContainText('Đã huỷ')
  mock.assertNoErrors()
})

test('payment collected by the operator is labelled correctly on the ticket',async({page})=>{
  await setup(page,{paidDirect:true})
  await page.goto('/bus/ticket/'+ticketId)
  await expect(page.getByTestId('bus-ticket')).toContainText('Đã thanh toán trực tiếp cho nhà xe')
  await expect(page.getByTestId('bus-ticket')).not.toContainText('Đã thanh toán qua FoodTrip')
})

test('a stalled read times out, keeps the last ticket and can recover without stale overwrite',async({page})=>{
  const mock=await setup(page)
  await page.clock.install()
  await page.goto('/bus/ticket/'+ticketId)
  await expect(page.getByTestId('bus-ticket')).toContainText('Đã xác nhận')
  mock.holdRead()
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await expect.poll(mock.hasHeldRead).toBe(true)
  try {
    await page.clock.fastForward(16000)
    await expect(page.getByRole('alert')).toContainText('Chưa cập nhật được vé')
    await expect(page.getByTestId('bus-ticket')).toContainText('Đã xác nhận')
    mock.changeStatus('cancelled')
    mock.release()
    await page.getByRole('button',{name:'Thử lại',exact:true}).click()
    await expect(page.getByTestId('bus-ticket')).toContainText('Đã huỷ')
    await expect(page.getByRole('alert')).toHaveCount(0)
  } finally {mock.release()}
  mock.assertNoErrors()
})

test('cancellation quote failure has a retry and never sends cancellation prematurely',async({page})=>{
  const mock=await setup(page,{quoteFails:true})
  await page.goto('/bus/ticket/'+ticketId)
  await page.getByRole('button',{name:'Huỷ vé',exact:true}).click()
  const form=page.getByRole('heading',{name:'Huỷ vé này?',exact:true}).locator('..')
  await expect(form.getByRole('alert')).toContainText('Chưa tải được điều kiện huỷ')
  await expect(form.getByRole('button',{name:'Xác nhận huỷ',exact:true})).toBeDisabled()
  expect(mock.calls.filter(n=>n==='bus_cancel_ticket_checked')).toHaveLength(0)
  mock.recoverQuote()
  await form.getByRole('button',{name:'Thử lại',exact:true}).click()
  await expect(form.getByRole('button',{name:'Xác nhận huỷ',exact:true})).toBeEnabled()
  await form.getByRole('button',{name:'Xác nhận huỷ',exact:true}).click()
  await expect(page.getByTestId('bus-ticket')).toContainText('Đã huỷ')
  mock.assertNoErrors()
})

test('payment arriving with cancellation open refreshes the refund quote and preserves the reason',async({page})=>{
  const mock=await setup(page,{awaitingOnline:true})
  await page.goto('/bus/ticket/'+ticketId)
  await page.getByRole('button',{name:'Huỷ vé',exact:true}).click()
  await expect(page.getByText('Vé chưa trả tiền, huỷ không mất phí.',{exact:true})).toBeVisible()
  await page.getByLabel('Lý do (không bắt buộc)',{exact:true}).fill('Đổi lịch')
  mock.pay()
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await expect(page.getByLabel('Ngân hàng',{exact:true})).toBeVisible()
  await expect(page.getByLabel('Lý do (không bắt buộc)',{exact:true})).toHaveValue('Đổi lịch')
  await page.getByRole('button',{name:'Xác nhận huỷ',exact:true}).click()
  expect(mock.calls.filter(n=>n==='bus_cancel_ticket_checked')).toHaveLength(0)
  await page.getByLabel('Ngân hàng',{exact:true}).fill('TEST')
  await page.getByLabel('Số tài khoản',{exact:true}).fill('0123456789')
  await page.getByLabel('Chủ tài khoản',{exact:true}).fill('NGUYEN AN')
  await page.getByRole('button',{name:'Xác nhận huỷ',exact:true}).click()
  await expect(page.getByTestId('bus-ticket')).toContainText('Đã huỷ')
  mock.assertNoErrors()
})

test('a non-cancellable quote cannot be submitted',async({page})=>{
  const mock=await setup(page,{quoteAllowed:false})
  await page.goto('/bus/ticket/'+ticketId)
  await page.getByRole('button',{name:'Huỷ vé',exact:true}).click()
  await expect(page.getByText('Vé này không còn đủ điều kiện huỷ.',{exact:true})).toBeVisible()
  await expect(page.getByRole('button',{name:'Xác nhận huỷ',exact:true})).toBeDisabled()
  expect(mock.calls.filter(n=>n==='bus_cancel_ticket_checked')).toHaveLength(0)
})

test('switching ticket routes ignores a delayed response from the previous ticket',async({page})=>{
  const mock=await setup(page)
  await page.goto('/bus/ticket/'+ticketId)
  await expect(page.getByTestId('bus-ticket')).toContainText('Đã xác nhận')
  mock.holdRead()
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')))
  await expect.poll(mock.hasHeldRead).toBe(true)
  try {
    const next='40000000-0000-4000-8000-000000000009'
    await page.evaluate(id=>{history.pushState({},'', '/bus/ticket/'+id);window.dispatchEvent(new PopStateEvent('popstate'))},next)
    await expect(page.getByTestId('bus-ticket')).toContainText("mô phỏng vé thứ hai")
    const response=page.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/rpc/bus_ticket')&&r.request().postDataJSON().p_ticket===ticketId)
    mock.release()
    await (await response).finished()
    await page.evaluate(()=>new Promise(resolve=>setTimeout(resolve,150)))
    await expect(page.getByTestId('bus-ticket')).toContainText("mô phỏng vé thứ hai")
  } finally {mock.release()}
  mock.assertNoErrors()
})

test('signing out removes the private ticket immediately',async({page})=>{
  const mock=await setup(page)
  await page.goto('/bus/ticket/'+ticketId)
  await expect(page.getByTestId('bus-ticket')).toContainText('Đã xác nhận')
  const mobile=page.viewportSize().width<1280
  await page.getByRole('button',{name:mobile?'Mở menu':'Tài khoản',exact:true}).click()
  await page.getByRole(mobile?'button':'menuitem',{name:'Đăng xuất',exact:true}).click()
  await expect(page.getByTestId('bus-ticket')).toHaveCount(0)
  await expect(page.getByRole('heading',{name:'Đăng nhập để sử dụng chức năng này',exact:true})).toBeVisible()
  mock.assertNoErrors()
})

test('a stalled QR request times out and retry loads transfer details',async({page})=>{
  const mock=await setup(page,{awaitingOnline:true})
  let stalled=true, release=null
  await page.route('**/functions/v1/sepay-create-payment',async route=>{
    if(stalled) await new Promise(resolve=>{release=resolve})
    await route.fulfill({json:{status:'ok',qrUrl:'/favicon.svg',amount:200000,content:'FT1234567890',bank:'TEST BANK',accountNumber:'0123456789',accountName:'TEST HOLDER'}})
  })
  await page.clock.install()
  await withCompletedItinerary(page)
  await page.goto('/bus/ticket/'+ticketId)
  await approveItinerary(page)
  try {
    await expect.poll(()=>!!release).toBe(true)
    await page.clock.fastForward(16000)
    await expect(page.getByRole('heading',{name:'Chưa tải được mã thanh toán.',exact:true})).toBeVisible()
    stalled=false
    await page.getByRole('button',{name:'Thử lại',exact:true}).click()
    await expect(page.getByRole('img',{name:/VietQR/})).toBeVisible()
    await expect(page.getByText('TEST BANK',{exact:true})).toBeVisible()
  } finally {release?.()}
  mock.assertNoErrors()
})

test('the payment QR disappears immediately when the hold deadline passes',async({page})=>{
  const mock=await setup(page,{awaitingOnline:true})
  await page.route('**/functions/v1/sepay-create-payment',route=>route.fulfill({json:{status:'ok',qrUrl:'/favicon.svg',amount:200000,content:'FT1234567890',bank:'TEST BANK',accountNumber:'0123456789'}}))
  await page.clock.install()
  await withCompletedItinerary(page)
  await page.goto('/bus/ticket/'+ticketId)
  await approveItinerary(page)
  await expect(page.getByRole('img',{name:/VietQR/})).toBeVisible()
  await page.clock.fastForward(901000)
  await expect(page.getByRole('img',{name:/VietQR/})).toHaveCount(0)
  await expect(page.getByText('Hết 15 phút giữ ghế nên ghế đã mở bán lại.',{exact:true})).toBeVisible()
  mock.assertNoErrors()
})
