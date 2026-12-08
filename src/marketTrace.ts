import { evaluateMarketCandidate } from './multiMarket'
import type { Config,Market,Match,Pick,Ticket } from './types'
export type MarketForce={matchId:string;market:Market}
export type CandidatePhase='Glouton'|'Beam'|'Backtracking'|'Recherche locale'
export type CandidateEvent={phase:CandidatePhase;result:'Proposé'|'Écarté'|'Accepté';reason?:string}
export interface CandidateTrace {market:Market;events:CandidateEvent[]}
export interface MarketDebugReport {
  matches:{match:Match;stages:CandidateTrace[]}[]
  force?:MarketForce
  checkpoint?:{admitted:boolean;beam:boolean;local:boolean;final:boolean}
}
export function marketTrace(matches:Match[]) {
  const rows=new Map(matches.map(match=>[match.id,{match,stages:new Map<Market,Map<string,CandidateEvent>>()}]))
  return {
    record(pick:Pick,phase:CandidatePhase,result:CandidateEvent['result'],reason?:string) {
      const row=rows.get(pick.match.id)
      if(!row) return
      const events=row.stages.get(pick.market) ?? new Map<string,CandidateEvent>()
      const key=phase+'|'+result+'|'+(reason??'')
      if(events.size<24) events.set(key,{phase,result,reason})
      row.stages.set(pick.market,events)
    },
    report(force?:MarketForce,checkpoint?:MarketDebugReport['checkpoint']):MarketDebugReport {
      return {matches:[...rows.values()].map(({match,stages})=>({match,stages:[...stages].map(([market,events])=>({market,events:[...events.values()]}))})),force,checkpoint}
    }
  }
}
export type MarketTrace=ReturnType<typeof marketTrace>
export function marketEvaluation(match:Match,market:Market,config:Config,rejectionReason?:string,tickets:Ticket[]=[]) {
  const other=tickets.flatMap(t=>t.picks.filter(p=>p.match.id===match.id))
  return evaluateMarketCandidate(match,market,{config,other,rejectionReason})
}
