import test from 'node:test'
import assert from 'node:assert/strict'
import {saveItinerary,normalizeItinerary} from '../src/lib/itineraries.js'
function fixture(responses=[{data:{id:'saved-trip'},error:null}]){
 const writes=[]
 const client={from(table){let method,payload;const filters=[];const q={insert(value){method='insert';payload=value;return q},update(value){method='update';payload=value;return q},eq(k,v){filters.push([k,v]);return q},select(){return q},async single(){writes.push({table,method,payload:structuredClone(payload),filters});return responses.shift()??{data:{id:'saved-trip'},error:null}}};return q}}
 return {client,writes}
}
const args={userId:'owner',cityId:'hanoi',duration:2,startDate:'2027-02-09',budget:1500000,people:2,transport:'walk',prefs:[],originId:'hcmc',days:[[],[{placeId:'test-stop',time:'10:00'}]],hotels:[]}
test('saving keeps trip origin when the first day has no free stops',async()=>{
 const f=fixture();await saveItinerary(args,f)
 const row=f.writes[0].payload
 assert.equal(row.days[1][0]._tripOrigin,'hcmc')
 assert.equal(normalizeItinerary(row).origin_id,'hcmc')
 assert.equal(normalizeItinerary(row).start_date,'2027-02-09')
})
test('editing updates the same owner-scoped trip, retains visibility and clears removed tours',async()=>{
 const f=fixture();await saveItinerary({...args,id:'existing-trip'},f)
 const write=f.writes[0]
 assert.equal(write.method,'update')
 assert.deepEqual(write.filters,[['id','existing-trip'],['user_id','owner']])
 assert.equal(Object.hasOwn(write.payload,'is_public'),false)
 assert.deepEqual(write.payload.tours,[])
})
test('schema fallback retries the same update without inserting a duplicate',async()=>{
 const f=fixture([{data:null,error:{code:'PGRST204',message:'Missing start_date column'}},{data:{id:'existing-trip'},error:null}])
 await saveItinerary({...args,id:'existing-trip',isPublic:true},f)
 assert.deepEqual(f.writes.map(w=>w.method),['update','update'])
 assert.equal(f.writes[1].payload.is_public,true)
 assert.equal(Object.hasOwn(f.writes[1].payload,'start_date'),false)
 assert.equal(normalizeItinerary(f.writes[1].payload).start_date,args.startDate)
})
test('an itinerary fully occupied by tours keeps its start date and home city',async()=>{
 const f=fixture();await saveItinerary({...args,days:[[],[]],tours:[{id:'tour-1',title:'Full-day tour'}]},f)
 const row=f.writes[0].payload
 assert.equal(normalizeItinerary(row).origin_id,'hcmc')
 assert.equal(row.tours[0].id,'tour-1')
})
