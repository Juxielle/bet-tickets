import { expect, it } from 'vitest'
import { autopsy20 } from './autopsy20'
import { makePick } from './generator'
import { defaults, type Match, type Ticket } from './types'

it('reconstruit un 18/20 en deux swaps et respecte les sélections verrouillées',()=>{
  const template:Match={id:'',home:'A',away:'B',sport:'Football',league:'',country:'',category:'',date:'',
    odds:{'1':2,X:3,'2':4,'1X':1.4,X2:1.7,'12':1.5}}
  const records=Object.fromEntries(Array.from({length:20},(_,i)=>{
    const match={...template,id:String(i)}
    return [match.id,{match,result:i<2?'X' as const:'1' as const}]
  }))
  const ticket:Ticket={id:'t',method:16,stake:0,picks:Object.values(records).map(({match})=>makePick(match,'12')!)}
  const config={...defaults,fixed:20,favorites:0}
  const open=autopsy20([ticket],records,config)
  expect(open.rows[0]).toMatchObject({hits:18,oneSwap:true})
  expect(open.rows[0].best?.changes).toHaveLength(2)
  expect(open.rows[0].errors[0].double).toBeDefined()
  expect(open.oracle[5].available).toBe(2)
  const locked={...ticket,picks:ticket.picks.map((p,i)=>i===0?{...p,locked:true}:p)}
  expect(autopsy20([locked],records,config).rows[0].best?.changes).toHaveLength(1)
})
