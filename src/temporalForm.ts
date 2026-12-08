import type { HistoricalMatch } from './backtesting'
import { singles, type Match, type Single } from './types'

export type FormFixture=Pick<Match,'id'|'date'|'country'|'home'|'away'|'sport'>

export const referenceZone='Africa/Libreville'
const dateOnly=/^\d{4}-\d{2}-\d{2}$/
const wall=/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/
const offset=/(?:Z|[+-]\d{2}:\d{2})$/i
const formatters=new Map<string,Intl.DateTimeFormat>()
function civil(ms:number,zone:string) {
  let format=formatters.get(zone)
  if(!format) {
    format=new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',
      hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'})
    formatters.set(zone,format)
  }
  const parts=Object.fromEntries(format.formatToParts(ms).map(({type,value})=>[type,value]))
  return parts.year+'-'+parts.month+'-'+parts.day+'T'+parts.hour+':'+parts.minute+':'+parts.second
}

function validDay(day:string) {
  if(!dateOnly.test(day)) return false
  const stamp=Date.parse(day+'T00:00:00Z')
  return Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0,10)===day
}

export function zonedInstant(value:string,zone=referenceZone) {
  if(offset.test(value) && wall.test(value.replace(offset,'')) && validDay(value.slice(0,10))) return Date.parse(value)
  const text=dateOnly.test(value)?value+'T00:00':value
  if(!wall.test(text) || !validDay(text.slice(0,10))) return NaN
  const nominal=Date.parse(text+'Z')
  if(!Number.isFinite(nominal)) return NaN
  const target=new Date(nominal).toISOString().slice(0,19)
  const zones=[nominal-86400000,nominal,nominal+86400000].map(ms=>Date.parse(civil(ms,zone)+'Z')-Math.floor(ms/1000)*1000)
  const candidates=zones.map(delta=>nominal-delta).filter(ms=>civil(ms,zone)===target)
  // An ambiguous clock time gets the earlier instant, a conservative cutoff.
  return candidates.length?Math.min(...candidates):NaN
}

function matchZone(match:FormFixture) {
  return match.id.startsWith('archive-') && match.country==='Angleterre'?'Europe/London':referenceZone
}

export function matchInstant(match:FormFixture) {
  return zonedInstant(match.date,matchZone(match))
}

export function matchDay(match:FormFixture) {
  if(dateOnly.test(match.date)) return validDay(match.date)?match.date:''
  const ms=matchInstant(match)
  return Number.isFinite(ms)?civil(ms,referenceZone).slice(0,10):''
}

export function dayStart(day:string) {
  return validDay(day)?zonedInstant(day):NaN
}

export function formReference(match:FormFixture,day:string,policy:'kickoff'|'day'='kickoff') {
  const start=dayStart(day)
  const kickoff=matchInstant(match)
  if(!Number.isFinite(start) || !Number.isFinite(kickoff)) return undefined
  const following=dayStart(new Date(Date.parse(day+'T00:00:00Z')+86400000).toISOString().slice(0,10))
  const cutoff=Math.min(kickoff,policy==='day'?start:following)
  return {day,cutoff:new Date(cutoff).toISOString(),matchDate:match.date,policy}
}

const absolute=(value?:string)=>value && offset.test(value)?Date.parse(value):NaN

export function knownBefore(records:readonly HistoricalMatch[],cutoff:number) {
  if(!Number.isFinite(cutoff)) return []
  return records.filter(row=>{
    const kickoff=matchInstant(row.match)
    if(!Number.isFinite(kickoff) || kickoff>=cutoff) return false
    if(row.status!==undefined && row.status!=='final') return false
    const availability=absolute(row.finalAt ?? row.observedAt)
    return Number.isFinite(availability) && availability>=kickoff && availability<cutoff && singles.includes(row.result)
  })
}

export interface FormGame {
  id:string; date:string; kickoff:string; availableAt:string; home:string; away:string; result:Single; outcome:'V'|'N'|'D'; venue?:'home'|'away'; goalsFor?:number;goalsAgainst?:number;opponentStrength?:number
}
export interface TeamForm {team:string; games:FormGame[]; wins:number; draws:number; losses:number}
export interface MatchForm {
  day:string; cutoff:string; matchDate:string; policy:'kickoff'|'day'; home:TeamForm; away:TeamForm
}

const name=(s:string)=>s.normalize('NFKD').replace(/\p{Mark}/gu,'').toLowerCase().trim().replace(/\s+/g,' ')

export function createFormIndex(records:readonly HistoricalMatch[]) {
  // Index kickoff metadata only. Read the outcome after proving availability.
  const teams=new Map<string,HistoricalMatch[]>()
  const eligible=new Map(records.map(row=>[row.match.id,row]))
  for(const row of eligible.values()) for(const team of new Set([name(row.match.home),name(row.match.away)])) {
    const key=name(row.match.sport)+'|'+team
    const group=teams.get(key) ?? []
    group.push(row)
    teams.set(key,group)
  }
  // The cache belongs to this immutable input snapshot, with a separate entry for every cutoff.
  const cache=new Map<string,TeamForm>()
  function profile(team:string,target:FormFixture,reference:NonNullable<ReturnType<typeof formReference>>) {
    const teamKey=name(target.sport)+'|'+name(team)
    const key=JSON.stringify([teamKey,team,target.id,reference.day,reference.cutoff,reference.policy])
    const existing=cache.get(key)
    if(existing) return existing
    const games=knownBefore(teams.get(teamKey) ?? [],Date.parse(reference.cutoff))
      .filter(row=>row.match.id!==target.id)
      .map(row=>({row,kickoff:matchInstant(row.match)}))
      .sort((a,b)=>b.kickoff-a.kickoff || a.row.match.id.localeCompare(b.row.match.id)).slice(0,10)
      .map(({row,kickoff}):FormGame=>{
        const isHome=name(row.match.home)===name(team)
        const outcome=row.result==='X'?'N':(isHome?row.result==='1':row.result==='2')?'V':'D'
        const odds=row.match.odds
        const opponentStrength=(1/odds[isHome?'2':'1'])/(1/odds['1']+1/odds.X+1/odds['2'])
        return {venue:isHome?'home':'away',goalsFor:isHome?row.goals?.home:row.goals?.away,
          goalsAgainst:isHome?row.goals?.away:row.goals?.home,opponentStrength,id:row.match.id,date:row.match.date,kickoff:new Date(kickoff).toISOString(),
          availableAt:new Date(absolute(row.finalAt ?? row.observedAt)).toISOString(),
          home:row.match.home,away:row.match.away,result:row.result,outcome}
      })
    const form={team,games,wins:games.filter(g=>g.outcome==='V').length,
      draws:games.filter(g=>g.outcome==='N').length,losses:games.filter(g=>g.outcome==='D').length}
    cache.set(key,form)
    return form
  }
  return (match:FormFixture,day:string,policy:'kickoff'|'day'='kickoff'):MatchForm|undefined=>{
    const reference=formReference(match,day,policy)
    if(!reference) return
    return {...reference,home:profile(match.home,match,reference),away:profile(match.away,match,reference)}
  }
}

export function historicalFormRecords(archive:readonly HistoricalMatch[],observed:Record<string,HistoricalMatch>) {
  return [...new Map([...Object.values(observed),...archive].map(row=>[row.match.id,row])).values()]
}

export function prepareTemporalReplay(matches:Match[],records:readonly HistoricalMatch[],day:string) {
  const past=knownBefore(records,dayStart(day))
  const readForm=createFormIndex(past)
  const forms=matches.flatMap(match=>{
    const form=readForm(match,day,'day')
    return form?[{matchId:match.id,...form}]:[]
  })
  return {matches,past,forms}
}
