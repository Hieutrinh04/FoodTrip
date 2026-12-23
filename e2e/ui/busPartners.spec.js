import { openSection } from '../fixtures/portal.js'
import { test, expect } from '@playwright/test'
import { mockBackend } from '../fixtures/backend.js'

const id = '30000000-0000-4000-8000-000000000001'
const other = '30000000-0000-4000-8000-000000000002'
const route = { id:'route-1',from_stop:'hanoi',from_name:'Hà Nội',to_stop:'sapa',to_name:'Sa Pa',pickup:'Bến Mỹ Đình',dropoff:'Bến Sa Pa',duration_minutes:360 }
const brand = { id,name:'Nhà xe Hoa Ban',description:'Nhà xe kiểm thử hợp tác FoodTrip',status:'approved',is_simulated:false,routes:1,vehicles:1,phone:'0912345678',address:'Văn phòng Hà Nội' }

async function setup(page, { status = null, role = 'customer' } = {}) {
  const mock = await mockBackend(page, { role })
  let current = status, fields = null
  const history = [], submissions = []
  const operator = () => ({ ...brand,status:current,role:current === 'approved' ? 'owner' : 'applicant',commission_pct:10,review_note:current === 'rejected' ? 'Bổ sung khu vực hoạt động' : '' })
  const event = (action, note = '') => history.push({ id:String(history.length+1),action,note,created_at:new Date().toISOString() })
  await page.route('**/rest/v1/rpc/bus_*', async (r) => {
    const name = new URL(r.request().url()).pathname.split('/').at(-1), body = r.request().postDataJSON()
    if (name === 'bus_my_operators') return r.fulfill({ json:current ? [operator()] : [] })
    if (name === 'bus_submit_application') {
      submissions.push(body)
      fields=body.p
      event(current === 'rejected' ? 'resubmitted' : current ? 'updated' : 'submitted')
      current='pending'
      return r.fulfill({ json:id })
    }
    if (name === 'bus_partner_application') return r.fulfill({ json:{ ...operator(),name:fields?.name ?? brand.name,license:fields?.license ?? '',profile:fields,history } })
    if (name === 'bus_operator_overview') return r.fulfill({ json:{ vehicles:[],routes:[],trips:[] } })
    if (name === 'bus_operator_directory') return r.fulfill({ json:[brand] })
    if (name === 'bus_operator_profile') return r.fulfill({ json:{ ...brand,routes:[route],vehicles:[{ name:'Limousine 9 chỗ',kind:'limousine',seat_count:9 }] } })
    if (name === 'bus_trip_detail') return r.fulfill({ json:{ id:'trip-1',departs_at:'2027-06-20T07:00:00+07:00',arrives_at:'2027-06-20T13:00:00+07:00',price:300000,bookable:false,payment:{direct:true,online:true},vehicle:{name:'Coach',kind:'limousine'},operator:brand,route,taken:[] } })
    if (name === 'bus_route_pairs') return r.fulfill({ json:[] })
    if (name === 'bus_search') {
      const departure = { id:'trip-1',departs_at:'2027-06-20T07:00:00+07:00',arrives_at:'2027-06-20T13:00:00+07:00',price:300000,seats_left:9,payment:{ direct:true, online:true },vehicle:{ name:'Limousine',kind:'limousine' },route,operator:brand }
      return r.fulfill({ json:[departure,{ ...departure,id:'trip-2',operator:{ ...brand,id:other,name:'Nhà xe khác' } }] })
    }
    return r.fulfill({ json:[] })
  })
  return { ...mock,submissions,reject:() => { current='rejected'; event('rejected','Bổ sung khu vực hoạt động') },approve:() => { current='approved';event('approved') } }
}

async function businessFields(page) {
  await page.getByLabel('Tên thương hiệu nhà xe', { exact:true }).fill(brand.name)
  await page.getByLabel('Tên đơn vị kinh doanh', { exact:true }).fill('Công ty vận tải Hoa Ban')
  await page.getByLabel('Địa chỉ văn phòng / bến', { exact:true }).fill(brand.address)
  await page.getByRole('button', { name:'Tiếp tục',exact:true }).click()
}
async function contactFields(page) {
  await page.getByLabel('Người phụ trách hợp tác', { exact:true }).fill('Nguyễn An')
  await page.getByLabel('Số điện thoại liên hệ', { exact:true }).fill(brand.phone)
  await page.getByLabel('Email liên hệ', { exact:true }).fill('partner@example.test')
  await page.getByLabel('Số xe dự kiến tham gia', { exact:true }).fill('5')
  await page.getByLabel('Tuyến / khu vực đang hoạt động', { exact:true }).fill('Hà Nội - Sa Pa')
  await page.getByRole('button', { name:'Tiếp tục',exact:true }).click()
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name:'Gửi hồ sơ hợp tác',exact:true }).click()
}

test('nhà xe gửi hồ sơ, nhận phản hồi, bổ sung và được cấp khu vực vận hành sau duyệt', async ({ page }, info) => {
  const mock = await setup(page)
  await page.goto('/partner/bus?view=application')
  await businessFields(page)
  await contactFields(page)
  await expect(page.getByText('Chờ FoodTrip duyệt', { exact:false })).toBeVisible()
  expect(mock.submissions).toHaveLength(1)
  expect(mock.submissions[0]).toMatchObject({ p_operator:null,p:{ accepted:true,contact_email:'partner@example.test',fleet_size:'5' } })
  await expect(page.locator('select[aria-controls="portal-content"] option[value="vehicles"]')).toHaveCount(0)
  mock.reject()
  await page.getByRole('button', { name:'Kiểm tra trạng thái',exact:true }).click()
  await expect(page.getByText('Bổ sung khu vực hoạt động', { exact:false }).first()).toBeVisible()
  await page.getByRole('button', { name:'Bổ sung và gửi lại hồ sơ',exact:true }).click()
  await expect(page.getByLabel('Tên thương hiệu nhà xe', { exact:true })).toHaveValue(brand.name)
  await page.getByRole('button', { name:'Tiếp tục',exact:true }).click()
  await page.getByLabel('Tuyến / khu vực đang hoạt động', { exact:true }).fill('Hà Nội - Sa Pa - Ninh Bình')
  await page.getByRole('button', { name:'Tiếp tục',exact:true }).click()
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name:'Gửi hồ sơ hợp tác',exact:true }).click()
  expect(mock.submissions[1].p_operator).toBe(id)
  await expect(page.getByText('Đã gửi lại hồ sơ', { exact:true })).toBeVisible()
  mock.approve()
  await page.getByRole('button', { name:'Kiểm tra trạng thái',exact:true }).click()
  await expect(page.locator('select[aria-controls="portal-content"] option[value="vehicles"]')).toHaveText('Xe & sơ đồ ghế')
  await expect(page.getByRole('link', { name:'Xem trang nhà xe',exact:true })).toHaveAttribute('href', `/bus/operators/${id}`)
  await openSection(page, 'Xe & sơ đồ ghế')
  await expect(page.getByRole('heading', { name:'Thêm xe từ mẫu',exact:true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false)
  await page.screenshot({ path:info.outputPath('bus-owner-workspace.png'),fullPage:true })
  mock.assertNoErrors()
})

test('khách xem thương hiệu và chỉ tìm chuyến của đúng nhà xe, có thể bỏ bộ lọc', async ({ page }, info) => {
  const mock = await setup(page, { role:'guest' })
  await page.goto('/bus/operators')
  await page.getByRole('link', { name:'Xem nhà xe',exact:true }).click()
  await expect(page.getByRole('heading', { name:brand.name,exact:true })).toBeVisible()
  await expect(page.getByText('Limousine 9 chỗ', { exact:true })).toBeVisible()
  await page.getByRole('link', { name:'Tìm chuyến nhà xe này',exact:true }).click()
  await expect(page.getByRole('link', { name:'Chọn ghế',exact:true })).toHaveCount(1)
  await expect(page.getByRole('link', { name:'Nhà xe khác',exact:true })).toHaveCount(0)
  await page.getByRole('link', { name:'Chọn ghế',exact:true }).click()
  await expect(page.getByRole('link', { name:'Danh sách chuyến',exact:true })).toHaveAttribute('href',new RegExp(`operator=${id}$`))
  await page.getByRole('link', { name:'Danh sách chuyến',exact:true }).click()
  await expect(page.getByRole('link', { name:'Chọn ghế',exact:true })).toHaveCount(1)
  await page.getByRole('button', { name:'Xem tất cả nhà xe',exact:true }).click()
  await expect(page.getByRole('link', { name:'Chọn ghế',exact:true })).toHaveCount(2)
  await page.screenshot({ path:info.outputPath('bus-network-search.png'),fullPage:true })
  mock.assertNoErrors()
})

test('trang hợp tác công khai dẫn tới đăng nhập, không cấp quyền tự động', async ({ page }) => {
  const mock = await setup(page, { role:'guest' })
  await page.goto('/hop-tac/nha-xe')
  await expect(page.getByRole('heading', { name:'Đưa nhà xe của bạn lên FoodTrip.',exact:true })).toBeVisible()
  await page.getByRole('link', { name:'Đăng ký hợp tác',exact:true }).click()
  await expect(page.getByRole('heading', { name:'Đăng nhập để sử dụng chức năng này',exact:true })).toBeVisible()
  expect(mock.submissions).toHaveLength(0)
  mock.assertNoErrors()
})
