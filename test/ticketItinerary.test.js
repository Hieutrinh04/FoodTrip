import test from 'node:test'
import assert from 'node:assert/strict'
import {ticketItineraryRows} from '../src/lib/ticketItinerary.js'
import {buildItineraryWorkbook} from '../src/lib/exportItinerary.js'
import {getCity} from '../src/data/destinations.js'

test('flight preview keeps passenger names and seats for both legs',()=>{
 const ticket={passengers:['Demo Nguyễn An'],legs:[{origin:'SGN',destination:'HAN',number:'FT-OUT',departs_at:'2027-02-09T06:00:00+07:00',arrives_at:'2027-02-09T08:00:00+07:00',seats:['1A']},{origin:'HAN',destination:'SGN',number:'FT-BACK',departs_at:'2027-02-10T18:00:00+07:00',arrives_at:'2027-02-10T20:00:00+07:00',seats:['2B']}]}
 const rows=ticketItineraryRows(ticket)
 assert.equal(rows.length,2)
 assert.match(rows[0].summary,/Demo Nguyễn An · 1A/)
 assert.match(rows[1].summary,/HAN → SGN/)
 assert.match(rows[1].summary,/2B/)
})
test('the exported itinerary includes the services awaiting payment',()=>{
 const services=[{title:'Vé máy bay',summary:'SGN → HAN · 09/02/2027 · 1A',total:1000000}]
 const book=buildItineraryWorkbook({city:getCity('hanoi'),days:[[]],startDate:'2027-02-09',people:1,budget:1500000,transport:'walk',services})
 const sheet=book.Sheets['Dịch vụ trong đơn']
 assert.ok(sheet)
 assert.equal(sheet.A2.v,'Vé máy bay')
 assert.match(sheet.B2.v,/1A/)
 assert.equal(sheet.C2.v,1000000)
})
