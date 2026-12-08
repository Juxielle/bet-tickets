import { expect, it } from 'vitest'
import type { HistoricalMatch } from './backtesting'
import { createFormIndex, dayStart, matchDay, prepareTemporalReplay } from './temporalForm'
import type { Match } from './types'

const fixture=(id:string,date:string,home='Alpha',away='Bêta'):Match=>({
  id,date,home,away,sport:'Football',league:'Test',country:'',category:'Seniors',odds:{'1':2,X:3,'2':4},
})
const recorded=(id:string,date:string,finalAt?:string,extras:Partial<HistoricalMatch>={}):HistoricalMatch=>({
  match:fixture(id,date,'Alpha','Gamma'),result:'1',finalAt,...extras,
})

it('applique la journée et le coup d’envoi à la seconde près',()=>{
  const target=fixture('target','2026-11-24T20:00:00+01:00')
  const records=[
    recorded('morning','2026-11-24T10:00:00+01:00','2026-11-24T12:00:00+01:00'),
    recorded('later','2026-11-24T21:00:00+01:00','2026-11-24T23:00:00+01:00'),
    recorded('tomorrow','2026-11-25T10:00:00+01:00','2026-11-25T12:00:00+01:00'),
    recorded('late-final','2026-11-24T18:00:00+01:00','2026-11-24T20:00:00+01:00'),
    recorded('cancelled','2026-11-23T14:00:00+01:00','2026-11-23T16:00:00+01:00',{status:'cancelled'}),
    recorded('abandoned','2026-11-23T14:00:00+01:00','2026-11-23T16:00:00+01:00',{status:'abandoned'}),
    recorded('unknown-final','2026-11-23T13:00:00+01:00'),
  ]
  const read=createFormIndex(records)
  const form=read(target,'2026-11-24')!
  expect(form.cutoff).toBe('2026-11-24T19:00:00.000Z')
  expect(form.home.games.map(g=>g.id)).toEqual(['morning'])
  expect(form.away.games).toEqual([])
  expect(read(target,'2026-11-24','day')?.home.games).toEqual([])
  expect(read(target,'2026-11-23')?.home.games).toEqual([])
  expect(read(target,'')?.home.games).toBeUndefined()
})

it('retient dix résultats définitifs, du plus récent au plus ancien, sans polluer une journée ancienne',()=>{
  const rows=Array.from({length:12},(_,i)=>{
    const day='2026-11-'+String(i+1).padStart(2,'0')
    return recorded(String(i+1),day+'T14:00:00Z',day+'T16:00:00Z')
  }).reverse()
  const target=fixture('target','2026-11-23T20:00:00Z')
  const read=createFormIndex(rows)
  const form=read(target,'2026-11-23')!
  expect(form.home.games.map(g=>g.id)).toEqual(['12','11','10','9','8','7','6','5','4','3'])
  expect(form.home.wins).toBe(10)
  const added=recorded('new','2026-11-24T14:00:00Z','2026-11-24T16:00:00Z')
  const late=recorded('entered-late','2026-11-22T14:00:00Z',undefined,{observedAt:'2026-12-01T01:00:00Z'})
  expect(createFormIndex([...rows,added,late])(target,'2026-11-23')).toEqual(form)
  const future=fixture('future','2026-12-05T20:00:00Z')
  expect(createFormIndex([...rows,added,late])(future,'2026-12-05')?.home.games[0].id).toBe('new')
})

it('prépare le backtest sans lire les résultats de la journée testée ou de dates ultérieures',()=>{
  const forbidden=(id:string,date:string,finalAt:string):HistoricalMatch=>({
    match:fixture(id,date),finalAt,
    get result():never{throw new Error('Le résultat futur a été consulté pendant la préparation')},
  })
  const target=fixture('test','2026-11-24T17:00:00Z')
  const old=recorded('old','2026-11-23T12:00:00Z','2026-11-23T14:00:00Z')
  const prepared=prepareTemporalReplay([target],[
    old,forbidden('test','2026-11-24T17:00:00Z','2026-11-24T19:00:00Z'),
    forbidden('same-day','2026-11-24T10:00:00Z','2026-11-24T12:00:00Z'),
    forbidden('late','2026-11-23T10:00:00Z','2026-11-24T00:00:00Z'),
    forbidden('future','2026-11-25T14:00:00Z','2026-11-25T16:00:00Z'),
  ],'2026-11-24')
  expect(prepared.past).toEqual([old])
  expect(prepared.matches).toEqual([target])
  expect(prepared.forms[0].home.games.map(g=>g.id)).toEqual(['old'])
  expect(prepared.forms[0].cutoff).toBe('2026-11-23T23:00:00.000Z')
})

it('attribue les coups d’envoi proches de minuit à la bonne journée de Libreville',()=>{
  expect(matchDay(fixture('test','2026-11-23T23:15:00Z'))).toBe('2026-11-24')
  expect(new Date(dayStart('2026-11-24')).toISOString()).toBe('2026-11-23T23:00:00.000Z')
})
