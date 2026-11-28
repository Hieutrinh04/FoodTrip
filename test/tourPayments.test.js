import { test } from 'node:test'
import assert from 'node:assert/strict'
import { tourCanPay, tourCancelMode, tourPaymentLabel, PAID_CANCEL_HOURS } from '../src/lib/tours.js'

const now = new Date('2026-11-19T10:00:00+07:00')
const inHours = (h) => new Date(now.getTime() + h * 3600 * 1000).toISOString()
const r = (over) => ({ status: 'confirmed', payment_status: 'unpaid', starts_at: inHours(72), ...over })

test('a tour is payable only once confirmed, unpaid and still ahead', () => {
  assert.equal(tourCanPay(r(), now), true)
  assert.equal(tourCanPay(r({ status: 'requested' }), now), false, 'the operator has not confirmed yet')
  assert.equal(tourCanPay(r({ payment_status: 'paid' }), now), false)
  assert.equal(tourCanPay(r({ starts_at: inHours(-1) }), now), false, 'the tour has started')
  assert.equal(tourCanPay(r({ payment_status: undefined }), now), true, 'rows from before the migration count as unpaid')
})

test('cancelling: free when unpaid, full refund up to 48 hours before, then contact the operator', () => {
  assert.equal(tourCancelMode(r(), now), 'free')
  assert.equal(tourCancelMode(r({ status: 'requested' }), now), 'free')
  assert.equal(tourCancelMode(r({ payment_status: 'paid', starts_at: inHours(PAID_CANCEL_HOURS) }), now), 'refund')
  assert.equal(tourCancelMode(r({ payment_status: 'paid', starts_at: inHours(PAID_CANCEL_HOURS - 1) }), now), 'too-late')
  assert.equal(tourCancelMode(r({ status: 'cancelled' }), now), 'none')
  assert.equal(tourCancelMode(r({ status: 'completed', starts_at: inHours(-30) }), now), 'none')
})

test('the payment label shows a pending refund over the paid state', () => {
  assert.equal(tourPaymentLabel(r()), 'Chưa thanh toán')
  assert.equal(tourPaymentLabel(r({ payment_status: 'paid' }), 'en'), 'Paid')
  assert.equal(tourPaymentLabel(r({ payment_status: 'paid', refund_status: 'pending' })), 'Đang chờ hoàn tiền')
  assert.equal(tourPaymentLabel(r({ payment_status: 'refunded', refund_status: 'completed' }), 'en'), 'Refunded')
})
