import { matchInstant } from './temporalForm'
import archivedQuotes from './historical-double-chance.json'
import archive from './historical-data.json'
import { defaults, doubles, type Match, type Single } from './types'
export const historicalSource = 'https://www.football-data.co.uk/englandm/index.php'
export const historicalConfig = { ...defaults, fixed: 4 }
export const historicalDays = ['2024-09-14','2024-09-21','2024-09-28','2024-10-05']
const quotesById: Partial<Record<string,{ odds:Record<typeof doubles[number],number>;bookmaker:string;source:string;publishedAt:string }>> = archivedQuotes
export const historicalMatches = archive.map(({day,time,homeGoals,awayGoals,...row}) => {
  const doubleChanceSource=quotesById[row.id]
  const match: Match = {...row,odds:{...row.odds,...doubleChanceSource?.odds},date:time ? day+'T'+time : day,sport:'Football',country:'Angleterre',category:'Seniors'}
  const result: Single = homeGoals > awayGoals ? '1' : homeGoals < awayGoals ? '2' : 'X'
  // Football-Data gives the played date and final score, but no final whistle timestamp.
  // Use a conservative availability boundary instead of treating kickoff as a final result.
  const kickoff=matchInstant(match)
  const finalAt=Number.isFinite(kickoff)?new Date(kickoff+(time?24:48)*3600000).toISOString():undefined
  return {day,match,result,status:'final' as const,finalAt,goals:{home:homeGoals,away:awayGoals},doubleChanceSource,score:homeGoals+'–'+awayGoals}
})
export const historicalResults = new Map(historicalMatches.map(game=>[game.match.id,game]))
export const historicalDate = (day: string) => new Intl.DateTimeFormat('fr-FR',{dateStyle:'long',timeZone:'UTC'}).format(new Date(day))

export function archiveWithQuotedDoubles(day:string,saved:Match[]) {
  const byId=new Map(saved.map(match=>[match.id,match]))
  return historicalMatches.filter(row=>row.day===day).map(row=>{
    const base=row.match
    const supplied=byId.get(base.id)
    if(!supplied || supplied.home!==base.home || supplied.away!==base.away || supplied.date!==base.date) return row
    const quotes=Object.fromEntries(doubles.flatMap(market=>{
      const odds=supplied.odds[market]
      return odds!==undefined && Number.isFinite(odds) && odds>1 ? [[market,odds]] : []
    }))
    return {...row,match:{...base,odds:{...base.odds,...quotes}}}
  })
}
export function fillArchivedDoubles(match:Match):Match {
  const source=historicalResults.get(match.id)?.match
  if(!source || source.home!==match.home || source.away!==match.away || source.date!==match.date) return match
  const odds={...match.odds}
  for(const market of doubles) if(odds[market]===undefined && source.odds[market]!==undefined) odds[market]=source.odds[market]
  return {...match,odds}
}