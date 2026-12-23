import process from 'node:process'
import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { mockBackend } from '../fixtures/backend.js'
import { user } from '../fixtures/data.js'

// Opt-in snapshot replay. No live credentials, direct network requests or mutations.
const path = process.env.FOODTRIP_ROLE_SNAPSHOT
const snapshot = path && JSON.parse(readFileSync(path,'utf8').replace(/^\uFEFF/,''))
test.skip(!path, 'Set FOODTRIP_ROLE_SNAPSHOT to a local file containing the role audit report')

for (const role of ['admin','guest','hotel','staff','tour','guide','bus']) {
  test('server snapshot ' + role, async ({ page }, info) => {
    const data = snapshot[role]
    const c = data.checks
    expect(c.admin).toBe(role === 'admin')
    for (const rpc of ['admin_overview','admin_partner_overview']) expect(c[rpc]).toBe(c.admin?'object':'42501')
    expect(c.property_statement).toBe(['admin','hotel'].includes(role)?'object':'42501')
    if (!['admin','hotel'].includes(role)) expect(c.property_team).toBe('0')
    expect(c.other_bus_team).toBe('42501')
    if(role==='bus') expect(Number(c.bus_team)).toBeGreaterThan(0)
    else expect(c.bus_team).toBe('42501')
    const mock = await mockBackend(page,{role:'customer'})
    const serve = (table,json) => page.route('**/rest/v1/'+table+'*', route => route.fulfill({json}))
    await serve('rpc/is_admin',c.admin)
    async function check(url,name,title) {
      await page.goto(url)
      await expect(title).toBeVisible()
      await page.evaluate(()=>document.fonts.ready)
      expect(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)).toBeLessThanOrEqual(0)
      const panel = page.locator('#portal-content')
      if (await panel.count()) {
        await expect(panel).not.toContainText(/undefined|NaN/)
        expect(await panel.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1)
      }
      await page.screenshot({path:info.outputPath(name+'.png'),animations:'disabled'})
    }
    const panel = page.locator('#portal-content')
    if (role==='admin') {
      await serve('rpc/admin_overview',data.admin_overview)
      await serve('rpc/admin_partner_overview',data.admin_partner_overview)
      await check('/admin?tab=overview',role,page.getByText('Toàn hệ thống',{exact:true}))
    } else if (role==='guest') {
      await page.goto('/admin')
      await expect(page.getByText('Toàn hệ thống',{exact:true})).toHaveCount(0)
      await expect(page.getByText(/không có quyền|không được phép|chỉ dành cho|chỉ quản trị/i).first()).toBeVisible()
    } else if (c.hotelRole) {
      await serve('property_managers',[{role:c.hotelRole,property:data.property,user_id:user.id}])
      await serve('room_inventory',data.rooms)
      await check('/partner?tab=rooms',role,panel.getByText(data.rooms[0].name,{exact:false}).first())
      if (role==='hotel') {
        await serve('rpc/property_statement',data.property_statement)
        await check('/partner?tab=money','money',panel.getByText('Các lần đối soát',{exact:true}))
      } else {
        await expect(panel.getByRole('button',{name:'Thêm loại phòng'})).toHaveCount(0)
        await expect(page.locator('option[value="money"],option[value="team"]')).toHaveCount(0)
      }
    } else if(c.tourRole) {
      await serve('tour_operators',[data.operator])
      await serve('tour_members',[{operator_id:data.operator.id,role:c.tourRole,user_id:user.id}])
      await serve('tours',data.tours ?? [])
      await serve('tour_departures',data.departures ?? [])
      await serve('rpc/tour_guide_manifest',[])
      if(role==='guide') {
        expect(c.tour_guide_manifest).toBe('0')
        await check('/partner/tours?tab=team',role,page.locator('#portal-content[aria-label="Đoàn của tôi"]'))
        await expect(page.locator('select[aria-controls="portal-content"] option')).toHaveCount(1)
      } else {
        await check('/partner/tours?tab=departures',role,panel.locator('tbody tr').first())
      }
    } else {
      expect(data.operator.role).toBe('owner')
      await serve('rpc/bus_my_operators',[data.operator])
      await serve('rpc/bus_operator_overview',{...data.catalog,trips:[]})
      await check('/partner/bus?tab=routes','routes',panel.getByText(data.catalog.routes[0].from_name,{exact:false}).first())
      await check('/partner/bus?tab=vehicles','vehicles',panel.getByText(data.catalog.vehicles[0].name,{exact:false}).first())
    }
    mock.assertNoErrors()
  })
}
