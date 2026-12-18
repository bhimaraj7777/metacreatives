import test from 'node:test'
import assert from 'node:assert/strict'
import {pages,normalize,windowFor} from './meta/graph.mjs'
const base={ad_id:'1',date_start:'2026-03-10',objective:'OUTCOME_SALES'}
test('missing purchase is not zero',()=>{let r=normalize(base,'USD');assert.equal(r.purchases,undefined);assert.equal(r.objective,'Unclassified')})
test('no duplicate event sums or invented video holds',()=>{
let r=normalize({...base,actions:[{action_type:'purchase',value:'0'},{action_type:'omni_purchase',value:'5'}],video_thruplay_watched_actions:[{action_type:'video_view',value:'13'}]},'INR')
assert.equal(r.purchases,0);assert.equal(r.thru,13);assert.equal(r.fifteen,undefined);assert.equal(r.currency,'INR')})
test('time zones, initial and overlapping incremental windows',()=>{
const now=new Date('2026-03-10T23:30:00Z')
assert.deepEqual(windowFor(now,'Asia/Kolkata'),{since:'2026-02-10',until:'2026-03-11'})
assert.equal(windowFor(now,'America/New_York',now.toISOString()).since,'2026-03-02')})
const run=send=>pages('https://graph.facebook.com/v27.0/','me/adaccounts',{},'mock','secret',send,async()=>{})
test('rate limit then paginate only on Graph host',async()=>{
let n=0
let out=await run(async (url,options)=>{
assert.equal(new URL(url).hostname,'graph.facebook.com')
assert.equal(options.headers.Authorization,'Bearer mock')
assert.equal(url.includes('mock'),false)
if(!n++)return Response.json({error:{code:4}},{status:429})
if(n===2)return Response.json({data:[1],paging:{next:'https://example.invalid',cursors:{after:'abc'}}})
assert.equal(new URL(url).searchParams.get('after'),'abc')
return Response.json({data:[2]})})
assert.deepEqual(out,[1,2])})
test('expired authorization requires reconnect',()=>assert.rejects(run(async()=>Response.json({error:{code:190}},{status:400})),/Reconnect Meta/))
test('incomplete pagination fails without replacing data',()=>assert.rejects(run(async()=>Response.json({data:[],paging:{next:'more'}})),/Pagination incomplete/))
