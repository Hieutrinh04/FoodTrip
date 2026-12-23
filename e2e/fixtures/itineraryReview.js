import {user} from './data.js'
import {expect} from '@playwright/test'
export async function approveItinerary(page){
 const button=page.getByRole('button',{name:'Tôi đã xem lịch trình, tiếp tục',exact:true})
 await expect(button).toBeEnabled()
 await button.click()
}

export async function withCompletedItinerary(page){
 await page.addInitScript(owner=>{
  if(window.top!==window)return
  const plan={step:5,cityId:'hanoi',days:[[]],startDate:'2027-06-20'}
  const entries=Object.entries(plan).map(([key,value])=>[owner+'/planner:'+key,{value,at:Date.now()}])
  sessionStorage.setItem('foodtrip.drafts.v1',JSON.stringify({version:1,entries}))
 },user.id)
}
