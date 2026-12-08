import { expect, it } from 'vitest'
import { portfolioExactHitProbability, refineExactHits } from './exactHits'
import { makePick, validateTicket } from './generator'
import { simulate } from './simulation'
import { defaults, type Market, type Match, type Ticket } from './types'

const one:Match={id:'a',home:'A',away:'B',sport:'Football',date:'',country:'',league:'',category:'',
  odds:{'1':3,X:3,'2':3,'1X':1.5,X2:1.5,'12':1.5}}
const two={...one,id:'b'}
const make=(id:string,first:Market,second:Market):Ticket=>({
  id,method:16,stake:0,picks:[makePick(one,first)!,makePick(two,second)!],
})
const config={...defaults,count:2,fixed:2,favorites:0,draws:2,alternatives:2,outsiders:true,overlap:100,exposure:0}

it('compte une seule fois les scénarios parfaits partagés',()=>{
  const a=make('a','1X','1X')
  const b=make('b','X2','1X')
  expect(portfolioExactHitProbability([a],config)).toBeCloseTo(4/9)
  expect(portfolioExactHitProbability([a,a],config)).toBeCloseTo(4/9)
  expect(portfolioExactHitProbability([a,b],config)).toBeCloseTo(2/3)
  const [result]=simulate([[a,b]],{iterations:1000,seed:42})
  expect(result.maximumDistribution[2]).toBeCloseTo(result.any)
})

it('améliore la probabilité du portefeuille sous les contraintes existantes',()=>{
  const initial=[make('a','1','X'),make('b','X','X')]
  initial[0].picks[0].locked=true
  const result=refineExactHits(initial,config)
  expect(portfolioExactHitProbability(result.tickets,config)).toBeGreaterThan(portfolioExactHitProbability(initial,config))
  expect(result.tickets[0].picks[0]).toBe(initial[0].picks[0])
  expect(result.swaps.every(s=>s.deltaExact>=-1e-12)).toBe(true)
  for(const t of result.tickets) expect(validateTicket(t.picks,config,result.tickets.filter(other=>other!==t))).toBe('')
})

it('préserve les tickets au-delà du 32e bit',()=>{
  const a=make('a','1X','1X')
  const b=make('b','X2','1X')
  const portfolio=[...Array.from({length:49},(_,i)=>({...a,id:String(i)})),b]
  expect(portfolioExactHitProbability(portfolio,config)).toBeCloseTo(2/3)
})
