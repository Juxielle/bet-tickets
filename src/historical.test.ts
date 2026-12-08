import { expect,it } from 'vitest'
import { changePortfolioMethod, generate } from './generator'
import { fillArchivedDoubles,historicalConfig,historicalDays,historicalMatches } from './historical'
import { parseMatch } from './schemas'

it('contient quatre dates réelles avec au moins 20 matchs et des cotes 1X2 valides',()=>{
  expect(historicalDays).toHaveLength(4)
  expect(new Set(historicalMatches.map(row=>row.match.id)).size).toBe(historicalMatches.length)
  for(const day of historicalDays) {
    const games=historicalMatches.filter(game=>game.day===day)
    expect(games.length).toBeGreaterThanOrEqual(20)
    const matches=games.map(({match})=>parseMatch(match))
    const tickets=generate(matches,historicalConfig)
    expect(tickets).toHaveLength(4)
    for(const ticket of tickets) {
      expect(ticket.picks).toHaveLength(4)
      expect(ticket.picks.every(p=>p.match.date.startsWith(day))).toBe(true)
    }
  }
})

it.each([false,true])('applique la méthode à toute la série avec verrou = %s',locked=>{
  const matches=historicalMatches.filter(game=>game.day===historicalDays[0]).map(game=>game.match)
  const original=generate(matches,historicalConfig).map((ticket,index)=>({...ticket,stake:10+index}))
  original[1].picks[0]={...original[1].picks[0],locked}
  const updated=changePortfolioMethod(matches,{...historicalConfig,method:7},original)
  expect(updated.map(({id,stake,method})=>({id,stake,method}))).toEqual(original.map(({id,stake})=>({id,stake,method:7})))
  if(locked) expect(updated[1].picks).toContainEqual(original[1].picks[0])
})
it('archive les 480 cotes double chance avec une fiche et une heure avant match',()=>{
  const sources = new Set<string>()
  expect(historicalMatches).toHaveLength(160)
  for(const {match,doubleChanceSource} of historicalMatches) {
    expect(doubleChanceSource?.bookmaker).toBe('1xbet')
    expect(doubleChanceSource?.publishedAt.localeCompare(match.date)).toBeLessThan(0)
    expect(doubleChanceSource?.source).toMatch(/^https:\/\/tipsterarea\.com\/match\//)
    sources.add(doubleChanceSource!.source)
    expect([match.odds['1X'],match.odds.X2,match.odds['12']].every(n=>n!==undefined && Number.isFinite(n) && n>1)).toBe(true)
  }
  expect(sources.size).toBe(160)
  const match=historicalMatches[0].match
  const saved={...match,odds:{'1':match.odds['1'],X:match.odds.X,'2':match.odds['2'],'1X':1.23}}
  expect(fillArchivedDoubles(saved).odds).toMatchObject({'1X':1.23,X2:match.odds.X2,'12':match.odds['12']})
})