import { expect, it } from 'vitest'
import { historicalMatches } from './historical'
import { validateTicket } from './generator'
import { analyze } from './calculations'
import { chooseV11Policy, classifyV11, finishV11, lengthThresholds, v11Candidates, v11Portfolio, v11Reference } from './sizeAdaptive'

const archive=historicalMatches.filter(r=>r.day==='2024-10-05').slice(0,22).map(r=>r.match)

it('arrondit les seuils et traite les seuils identiques comme le même événement',()=>{
  expect(lengthThresholds(4)).toEqual([4,4,4])
  expect(lengthThresholds(15)).toEqual([15,14,12])
  expect(lengthThresholds(30)).toEqual([30,27,24])
  const settings={...v11Reference,fixed:4,count:4}
  const result=v11Candidates(archive,settings,1)
  const metrics=v11Portfolio(result.plans[0].tickets,result.rows,settings,512)
  expect(metrics.modeled).toEqual([metrics.exact,metrics.exact,metrics.exact])
  expect(metrics.matrix.every(r=>r.selections.length===4)).toBe(true)
})

it('adapte la recherche en gardant une taille fixe, les contraintes et les cotes originales',()=>{
  const settings={...v11Reference,fixed:15,count:4}
  const bundle=v11Candidates(archive,settings,2)
  const result=finishV11(bundle,'Équilibre')
  expect(result.tickets).toHaveLength(4)
  expect(result.algorithm).toContain('V11')
  expect(result.tickets.some(t=>t.picks.some(p=>p.market.length>1))).toBe(true)
  for(const t of result.tickets) {
    expect(t.picks).toHaveLength(15)
    expect(validateTicket(t.picks,settings,result.tickets.filter(r=>r!==t))).toBe('')
    for(const p of t.picks) {
      expect(p.odds).toBe(p.match.odds[p.market])
      expect(p.probability).toBeCloseTo(analyze(p.match).probability[p.market])
    }
  }
  const rows=classifyV11(archive,settings)
  expect(rows.every(r=>!r.pillar || !r.diversify)).toBe(true)
})

it('choisit le profil selon les résultats antérieurs pour la même longueur',()=>{
  expect(chooseV11Policy([],4)).toBe('Parfait')
  expect(chooseV11Policy([],20)).toBe('Robustesse')
  const history=[
    {policy:'Parfait' as const,size:20,max:19},{policy:'Parfait' as const,size:20,max:17},
    {policy:'Équilibre' as const,size:20,max:20},{policy:'Équilibre' as const,size:20,max:17},
    {policy:'Robustesse' as const,size:20,max:19},{policy:'Robustesse' as const,size:20,max:19},
  ]
  expect(chooseV11Policy(history,20)).toBe('Équilibre')
  expect(chooseV11Policy(history,10)).toBe('Équilibre')
})
