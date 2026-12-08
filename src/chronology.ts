import { matchDay, matchInstant } from './temporalForm'
import type { HistoricalMatch } from './backtesting'

export function kickoffCohorts(records:HistoricalMatch[],limit=12) {
  const dated=records.map(row=>({row,day:matchDay(row.match),kickoff:matchInstant(row.match)}))
  const days=[...new Set(dated.map(r=>r.day).filter(Boolean))].sort().slice(-limit)
  return days.map(date=>{
    const groups=new Map<string,HistoricalMatch[]>()
    const unique=new Map(dated.filter(r=>r.day===date && Number.isFinite(r.kickoff) && r.row.match.date.includes('T')).map(r=>[r.row.match.id,r]))
    for(const {row,kickoff} of unique.values()) {
      const key=JSON.stringify([row.match.country,kickoff])
      groups.set(key,[...(groups.get(key)??[]),row])
    }
    const games=[...groups.entries()].sort(([key,a],[other,b])=>b.length-a.length || key.localeCompare(other))[0]?.[1] ?? []
    return {date,games}
  })
}
