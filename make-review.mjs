import {fixture} from './pilot.mjs'
import {writeFileSync} from 'node:fs'
const {cases,asOfDate,timezone}=fixture()
const rows=cases.map(({id,checked,hours,holidayClosed})=>{
 const age=(Date.parse(asOfDate)-Date.parse(checked))/86400000
 return {id,checked,hours,holidayClosed,ageDays:age,stale:age>30,missingHours:hours===null,
  verdict:holidayClosed?'closed-holiday':hours===null||age>30?'unknown':'listed-only'}
})
const ids=k=>rows.filter(r=>r[k]).map(r=>r.id)
writeFileSync('pantry-01.json',JSON.stringify({
 record:'HOPE/pantry-01/r1',kind:'Synthetic public-good data quality exercise. No real locations.',
 asOfDate,timezone,source:'pilot.mjs fixture() in the same Git revision. Use the source fields on each row to reproduce.',
 criteria:['Stale if local calendar date minus checked date exceeds 30 days. Exactly 30 is current.',
 'Flag missing hours whenever the hours field is null, independently of freshness.',
 'For this exercise a holiday closure overrides the schedule. Otherwise stale or absent hours mean unknown.',
 'Listed-only means a schedule was supplied. Actual opening times are unverified. Never infer times.'],
 verdict:{stale:ids('stale'),missingHours:ids('missingHours'),holidayClosed:ids('holidayClosed')},
 review:'Unreviewed by an external party. A differing row is enough to challenge the verdict. State the rule, expected value, and missing evidence.',
 rows
},null,2)+'\n')
