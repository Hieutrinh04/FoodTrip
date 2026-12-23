import { requestedStop } from '../src/lib/walkLife.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { guideRequest, guideAnswer } from '../supabase/functions/walk-guide/guide.js'
import { LANDMARKS, SCENES } from '../src/data/landmarks.js'
import { introStory, stopStory, narrationScript } from '../src/data/walkStories.js'
import { recordedNarration } from '../src/lib/recordedTourNarrator.js'

test('An receives server-selected stories with matching recorded audio at every stop',()=>{
  for (const site of LANDMARKS) {
    const prompt=guideRequest({placeId:site.id,message:'Kể thêm đi',context:'FAKE_CONTEXT'})
    assert.ok(prompt.system.includes(site.name.vi))
    assert.ok(!prompt.system.includes('FAKE_CONTEXT'))
    for (const spot of [null,...SCENES[site.id].spots]) {
      const story=spot?stopStory(site.id,spot,'vi'):introStory(site)
      assert.ok(prompt.system.includes(story.title))
      const audio=recordedNarration(site.id+':'+(spot?.id??'intro')+':vi',narrationScript(story,spot?.kind,'vi'))
      assert.ok(audio && existsSync('public'+audio.src),site.id+' '+story.title)
    }
  }
})

test('invalid questions and unknown sites never reach the provider',()=>{
  for(const body of [null,{}, {placeId:'__proto__',message:'ok'}, {placeId:'trang-an',message:'x'.repeat(501)}])
    assert.equal(guideRequest(body),null)
})

test('only six recent, redacted turns are forwarded and failed generation returns null',async()=>{
  const history=Array(10).fill({role:'user',text:'example@example.com'})
  const req=guideRequest({placeId:'trang-an',message:'0901234567',history})
  assert.equal(JSON.parse(req.user).history.length,6)
  assert.doesNotMatch(req.user,/example|0901234567/)
  assert.equal(await guideAnswer(req,{}),null)
})

test('Vietnamese questions suggest a recording only when the activity exists here',()=>{
  assert.equal(requestedStop(SCENES['chua-cau'],'Chỗ thả đèn ở đâu?').kind,'lantern')
  assert.equal(requestedStop(SCENES['cau-rong'],'Chỗ thả đèn ở đâu?'),undefined)
})
