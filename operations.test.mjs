import test from 'node:test'
import assert from 'node:assert/strict'
import {createHmac} from 'node:crypto'
import {nextDelivery,reportWindow,health,summary,renderReport,cleanBrand} from './operations/report.mjs'
import {signed,validRecipient,entitlement,billingReady} from './operations/billing.mjs'
test('monthly schedule uses full leap month',()=>assert.deepEqual(reportWindow('monthly','2024-03-01T01:00:00Z'),['2024-02-01','2024-02-29']))
test('weekly period includes Sunday and rolls across a year',()=>assert.deepEqual(reportWindow('weekly','2025-01-06T10:00:00Z'),['2024-12-30','2025-01-05']))
test('UTC scheduling never returns an elapsed time',()=>{
const d=new Date('2026-12-07T01:00Z')
assert.equal(nextDelivery('daily',1,d),'2026-12-08T01:00:00.000Z')
assert.equal(nextDelivery('weekly',1,d),'2026-12-14T01:00:00.000Z')
assert.equal(nextDelivery('monthly',2,d),'2027-01-01T02:00:00.000Z')})
test('no delivery produces no snapshot',()=>assert.equal(summary([],{},'2026-01-01','2026-01-01','USD'),null))
test('snapshot escapes client content and uses weighted totals',()=>{
const report=summary([1,2].map(n=>({name:'<b>Ad</b>',id:String(n),day:'2026-02-02',spend:n*20,revenue:60,objective:'Purchase'})),{agency:'Agency & Co',notes:'<script>bad</script>',logo:'data:image/png;base64,AAA='},'2026-02-01','2026-02-07','INR')
assert.equal(report.totals.ROAS,2);const html=renderReport(report)
assert.ok(html.includes('Agency &amp; Co')&&html.includes('&lt;b&gt;Ad')&&!html.includes('<script>'));assert.ok(!renderReport(report,true).includes('data:image'))})
test('reject unsafe logo and style inputs',()=>{const b=cleanBrand({logo:'https://invalid',color:'red;display:none'});assert.equal(b.color,'#4f46e5');assert.equal(b.logo,'')})
test('webhooks require valid signatures and recent timestamps',async()=>{
const time=Math.floor(Date.now()/1000),raw='{"value":42}',h='t='+time+',v1='+createHmac('sha256','fixture').update(time+'.'+raw).digest('hex')
assert.ok(await signed(raw,h,'fixture'));assert.ok(!await signed(raw+' ',h,'fixture'));assert.ok(!await signed(raw,h,'fixture',(time+301)*1000));assert.ok(!await signed(raw,h,''))})
test('only current approved prices grant a paid tier',()=>{
const prices={Pro:'price_one',Agency:'price_two'},s={status:'active',id:'sub_test',items:{data:[{price:{id:'price_two'}}]}}
assert.equal(entitlement(s,prices).tier,'Agency');assert.equal(entitlement({...s,status:'past_due'},prices).tier,'Free');assert.throws(()=>entitlement(s,{}));assert.equal(billingReady(()=>''),false)})
test('single email only',()=>{assert.ok(validRecipient('test+foo@example.com'));assert.ok(!validRecipient('test@example.com\nCC: other@example.com'))})
test('detect delayed worker',()=>{let now=Date.now();assert.deepEqual(health({database_at:new Date(now).toISOString(),worker_at:new Date(now-3600000).toISOString()},now),{database:true,worker:false})})
