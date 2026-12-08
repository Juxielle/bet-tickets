import { describe, expect, it } from 'vitest'
import { analyze, distance, implied, overlap, product, ticketStats } from './calculations'
import { generate, makePick, validateTicket } from './generator'
import { importMatches } from './io'
import { parseMatch } from './schemas'
import { demo } from './store'
import { defaults, type Match, type Pick } from './types'
const match: Match = {...demo[0],odds:{'1':2,X:4,'2':5}}
const pick=(m:Match)=>makePick(m,analyze(m).favorite)!
describe('Analyse de marché',()=>{
  it('convertit une cote en probabilité brute',()=>expect(implied(4)).toBe(.25))
  it('normalise le 1X2 et estime la marge',()=>{
    const a=analyze({...match,odds:{'1':1.5,X:4,'2':5}})
    expect(a.probability['1']+a.probability.X+a.probability['2']).toBeCloseTo(1)
    expect(a.margin).toBeCloseTo(1/1.5+.25+.2-1)
  })
  it('sélectionne le favori, l’alternative et l’outsider',()=>{
    const a=analyze(match)
    expect([a.favorite,a.alternative,a.outsider]).toEqual(['1','X','2'])
  })
  it('additionne les issues couvertes par les doubles chances',()=>{
    const {probability:p}=analyze(match)
    expect(p['1X']).toBeCloseTo(p['1']+p.X)
    expect(p.X2).toBeCloseTo(p.X+p['2'])
    expect(p['12']).toBeCloseTo(p['1']+p['2'])
  })
  it('calcule les cotes et gains combinés',()=>{
    expect(product([2,3,4])).toBe(24)
    const stats=ticketStats({id:'t',method:1,picks:[pick(match),pick({...match,id:'m2'})],stake:10})
    expect(stats).toMatchObject({odds:4,gross:40,profit:30})
  })
  it('laisse les doubles chances manquantes et rejette le 1X2 incomplet',()=>{
    expect(makePick(match,'1X')).toBeUndefined()
    expect(analyze(match).probability['1X']).toBeGreaterThan(.5)
    expect(()=>parseMatch({...match,odds:{'1':2,'2':3}})).toThrow()
    expect(()=>parseMatch({...match,odds:{...match.odds,'12':1}})).toThrow()
  })
})
describe('Portefeuilles',()=>{
  const left=[pick(demo[0]),pick(demo[1])]
  const right=[makePick(demo[0],'X')!,pick(demo[2])]
  it('mesure les matchs communs même si le marché change',()=>expect(overlap(left,right)).toEqual({count:1,ratio:.5}))
  it('mesure la distance sur l’union des matchs',()=>{
    expect(distance(left,right)).toBe(1)
    expect(distance(left,[left[0],right[1]])).toBeCloseTo(2/3)
    expect(distance(left,[...left].reverse())).toBe(0)
  })
  it('garantit taille, unicité, exposition et chevauchement',()=>{
    const config={...defaults,count:4,fixed:3,exposure:2}
    const tickets=generate(demo,config)
    const exposure = new Map<string,number>()
    expect(tickets).toHaveLength(4)
    for(const t of tickets){
      expect(t.picks).toHaveLength(3)
      expect(new Set(t.picks.map(p=>p.match.id)).size).toBe(3)
      expect(validateTicket(t.picks,config,tickets.filter(other=>other!==t))).toBe('')
      for(const p of t.picks)exposure.set(p.match.id,(exposure.get(p.match.id)??0)+1)
    }
    expect(Math.max(...exposure.values())).toBeLessThanOrEqual(2)
  })
  it('explique les contraintes impossibles',()=>{
    expect(()=>generate(demo.slice(0,2),defaults)).toThrow(/taille/)
    expect(()=>generate(demo,{...defaults,count:4,fixed:3,exposure:1})).toThrow(/exposition/)
    expect(()=>generate(demo.slice(0,3),{...defaults,overlap:0})).toThrow(/chevauchement/)
  })
  it('reproduit la génération pondérée à graine fixe',()=>{
    const config={...defaults,method:17,seed:2026}
    expect(generate(demo,config)).toEqual(generate(demo,config))
  })
  it('régénère un ticket en conservant les verrous et en changeant le scénario',()=>{
    const tickets=generate(demo,defaults)
    const [previous,...others]=tickets
    const locked:Pick={...previous.picks[0],locked:true}
    const [replacement]=generate(demo,{...defaults,seed:51},others,[locked],1,previous)
    expect(replacement.picks).toContainEqual(locked)
    expect(distance(replacement.picks,previous.picks)).toBeGreaterThan(0)
  })
  it.each(Array.from({length:17},(_,i)=>i+1))('génère un portefeuille valide avec la méthode %i',(method)=>{
    const c={...defaults,method,count:2}
    const tickets=generate(demo,c)
    expect(tickets).toHaveLength(2)
    expect(tickets.every(t=>!validateTicket(t.picks,c,tickets.filter(q=>q!==t)))).toBe(true)
  })
})
it('importe des décimales françaises, des guillemets et les doubles chances vides',()=>{
  const [m]=importMatches('\uFEFFid;home;away;1;X;2;1X\r\nabc;"AS ""Nord""";Sud;2,20;3,40;4,50;')
  expect(m).toMatchObject({id:'abc',home:'AS "Nord"',odds:{'1':2.2,X:3.4,'2':4.5}})
  expect(m.odds['1X']).toBeUndefined()
})
