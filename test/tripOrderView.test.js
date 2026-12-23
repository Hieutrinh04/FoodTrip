import {test} from 'node:test'
import assert from 'node:assert/strict'
import {tripHoldLeft,tripServiceLabel,tripOrderLabel} from '../src/lib/tripOrderView.js'
test('hold countdown follows server time even when the phone clock is wrong',()=>{
 const order={server_now:'2027-01-01T00:00:00Z',hold_until:'2027-01-01T00:00:10Z'}
 assert.equal(tripHoldLeft(order,1000,1000),10)
 assert.equal(tripHoldLeft(order,12000,1000),0)
 assert.equal(tripHoldLeft({hold_until:null},1000,1000),0)
})
test('refund and service states have readable labels in both languages',()=>{
 assert.equal(tripServiceLabel('refund_pending'),'Chờ hoàn tiền')
 assert.equal(tripServiceLabel('guest_cancelled','en'),'Cancelled by guest')
 assert.equal(tripServiceLabel('future-state'),'Đang cập nhật')
})

test('order labels track all tour approvals and distinguish cancellation from completed refunds',()=>{
 const o={state:'awaiting_confirmation',items:[{kind:'tour',service:{status:'confirmed'}},{kind:'hotel'}]}
 assert.equal(tripOrderLabel(o),'Tour đã xác nhận')
 o.items.push({kind:'tour',service:{status:'requested'}})
 assert.equal(tripOrderLabel(o),'Chờ nhà tour xác nhận')
 const paid={state:'paid',transfer_total:4900,summary:{services:2,cancelled_services:1,refund_pending:800}}
 assert.equal(tripOrderLabel(paid),'Đã thanh toán · Đã huỷ một phần · Chờ hoàn tiền')
 paid.summary={services:2,cancelled_services:2,refunded:4900}
 assert.equal(tripOrderLabel(paid),'Đã thanh toán · Đã huỷ toàn bộ · Đã ghi nhận hoàn tiền')
 assert.equal(tripServiceLabel('checked_in'),'Đang lưu trú')
})
