import type { MarketTrace } from './marketTrace'
import { pivotPreference, pivotProfile, usesPivots } from './pivots'
import { adaptiveWidth, covered, scenarioMatrix, type ScenarioRow } from './adaptive'
import { objective } from './portfolio'
import { analyze, coverage } from './calculations'
import { makePick, permitted, validateTicket } from './generator'
import { selectionKey } from './scoring'
import { preference } from './strategies'
import { randomSource } from './random'
import { markets, type Config, type Match, type Pick, type SearchStats, type Ticket } from './types'

export const groupings=['Confiance','Risque','Probabilités proches','Compétition']
export const goals=['Probabilité intégrale','Équilibre probabilité et cote','Risque minimal','Diversification','Couverture simulée']
export const computeLevels=['Rapide','Normal','Approfondi']
export interface SearchBudget extends SearchStats {
  evaluated:number
  limit:number
  spend:()=>boolean
}
export function budgetFor(config:Config,size:number):SearchBudget {
  const cap=config.evaluationBudget || [80000,240000,650000][config.computeLevel]
  const deadline=performance.now()+(config.timeBudget || (size>35 ? [1600,5000,10000] : [1000,3500,8500])[config.computeLevel])
  const budget:SearchBudget={generated:0,eliminated:0,finalists:0,peakStates:0,evaluated:0,limit:cap,spend:()=>{
    if(budget.evaluated>=cap || (budget.evaluated%64===0 && performance.now()>deadline)) {
      budget.stop=budget.evaluated>=cap?'Budget d’évaluations atteint':'Durée maximale atteinte'
      return false
    }
    budget.evaluated++
    return true
  }}
  return budget
}
export function partition(matches:Match[],config:Config) {
  const groups=new Map<string,Match[]>()
  for(const m of matches) {
    const a=analyze(m,config)
    const p=a.probability[a.favorite]
    const marketCount=markets.filter(k=>m.odds[k]!==undefined).length
    const key=[p*100>=config.high?'haute':p*100>=config.medium?'moyenne':'faible',
      String(Math.floor(a.risk*6))+'-'+String(Math.floor(a.uncertainty*3)),String(Math.floor(p*10))+'-'+marketCount,m.league||'Compétition inconnue'][config.grouping]
    groups.set(key,[...(groups.get(key) ?? []),m])
  }
  return [...groups.values()].sort((a,b)=>b.length-a.length)
}
type Row={match:Match;a:ReturnType<typeof analyze>;index:number;quality:number;options:{pick:Pick;quality:number}[]}
interface PartialTicket {picks:Pick[];logOdds:number;rank:number;favorites:number;draws:number;outsiders:number;alternatives:number;doubles:number;shared:number[]}
const initial:PartialTicket={picks:[],logOdds:0,rank:0,favorites:0,draws:0,outsiders:0,alternatives:0,doubles:0,shared:[]}
function extend(state:PartialTicket,pick:Pick,merit:number,common:boolean[]=[]):PartialTicket {
  return {picks:[...state.picks,pick],logOdds:state.logOdds+Math.log(pick.odds),rank:state.rank+merit,shared:common.map((yes,i)=>(state.shared[i]??0)+Number(yes)),
    favorites:state.favorites+Number(pick.scenario==='Favori'),draws:state.draws+Number(pick.market==='X'),
    alternatives:state.alternatives+Number(pick.scenario==='Alternatif'),outsiders:state.outsiders+Number(pick.scenario==='Surprise'),
    doubles:state.doubles+Number(pick.market in coverage)}
}
const signature=(picks:Pick[])=>JSON.stringify(picks.map(p=>[p.match.id,p.market]).sort())
export function beamPortfolio(matches:Match[],config:Config,budget:SearchBudget,hierarchical:boolean,previous?:Ticket[],existing:Ticket[]=[],locks:Pick[]=[],excluded?:Ticket,matrix?:ScenarioRow[],forcedFirst?:Pick,trace?:MarketTrace) {
  const pool=[...new Map(matches.map(m=>[m.id,m])).values()]
  const high=config.fixed||config.max
  const low=config.fixed||config.min
  if(pool.length+locks.filter(p=>!pool.some(m=>m.id===p.match.id)).length<low) throw new Error(`Il faut au moins ${low} matchs distincts pour chaque ticket.`)
  if(config.beamDepth<low) throw new Error('La profondeur du Beam Search doit couvrir la taille minimale du ticket.')
  const requests=previous?.map(t=>({id:t.id,stake:t.stake,locks:t.picks.filter(p=>p.locked)})) ??
    Array.from({length:config.count},(_,i)=>({id:'ticket-'+(existing.length+i+1),stake:config.stake,locks:i===0 && forcedFirst ? [...locks,forcedFirst] : locks}))
  if(config.budget && [...requests,...existing].reduce((sum,t)=>sum+t.stake,0)>config.budget+1e-9) throw new Error('Le total des mises dépasse le budget du portefeuille.')
  if(config.exposure && requests.length*low>pool.length*config.exposure) throw new Error('Capacité d’exposition insuffisante pour le portefeuille.')
  const common=Math.max(0,2*low-pool.length)
  if(requests.length>1 && (common*100>config.overlap*low+1e-9 || (config.overlapCount>0 && common>config.overlapCount))) throw new Error('Le chevauchement minimal imposé dépasse le plafond.')
  const plan=[...requests].sort((a,b)=>b.locks.length-a.locks.length)
  const random=randomSource(config.seed)
  const scenarioRows=matrix ?? scenarioMatrix(pool,config)
  const universal=usesPivots(config)
  const pivotConfig={...config,count:Math.max(config.count,requests.length+existing.length)}
  const byId=new Map(scenarioRows.map(row=>[row.match.id,row]))
  const staticPivots=universal ? new Map(scenarioRows.map(row=>[row.match.id,pivotProfile(row,config)])) : undefined
  const rows=new Map<string,Row>(scenarioRows.map(({match,index,analysis:a,scenarios,quality})=>{
    const options=scenarios.flatMap(s=>{
      const pick=makePick(match,s.market,a)
      return pick && permitted(pick,config) ? [{pick:{...pick,explanation:pick.explanation+' '+s.explanation+'.'},quality:s.score}] : []
    })
    return [match.id,{match,a,index,options,quality:quality.score}]
  }))
  const depth=Math.min(high,config.beamDepth)
  const pivotCount=config.pivotPercent ? Math.ceil(depth*config.pivotPercent/100) : config.pivots
  const pivots=new Set([...rows.values()].sort((a,b)=>b.a.probability[b.a.favorite]-a.a.probability[a.a.favorite]).slice(0,pivotCount).map(r=>r.match.id))
  const ordered=[...rows.values()].sort((a,b)=>a.options.length-b.options.length || (config.adaptiveMode ? a.quality-b.quality : a.a.gap-b.a.gap) || a.index-b.index)
  const grouping=hierarchical ? partition(pool,config).map(g=>ordered.filter(row=>g.some(m=>m.id===row.match.id))) : [ordered]
  const groupSize=depth>=36 ? 10 : 5
  const slices=(config.adaptiveMode || universal) && hierarchical ? grouping.flatMap(g=>Array.from({length:Math.ceil(g.length/groupSize)},(_,i)=>g.slice(i*groupSize,(i+1)*groupSize))) : grouping
  const width=config.adaptiveMode || universal ? adaptiveWidth(config,scenarioRows,depth) : config.beamWidth || Math.max(5,Math.floor([15,35,80][config.computeLevel]/Math.max(1,requests.length/5)))
  const grade=objective(pool,config,scenarioRows)
  const excludedSignature=excluded && signature(excluded.picks)
  let lastReason=''
  const complete:Ticket[][]=[]
  for(let pass=0;pass<(config.count>1 ? 3:1) && !budget.stop;pass++) {
    const selected=[...existing]
    for(const request of plan) {
      const slot=selected.length
      const futureLocks=plan.slice(slot-existing.length+1).flatMap(t=>t.locks)
      const selectedByMatch=new Map<string,Pick[]>()
      if(config.adaptiveMode || universal) for(const pick of selected.flatMap(t=>t.picks)) selectedByMatch.set(pick.match.id,[...(selectedByMatch.get(pick.match.id)??[]),pick])
      const usages=new Map<string,number>(), scenarios=new Map<string,number>()
      for(const p of [...selected.flatMap(t=>t.picks),...futureLocks]) {
        usages.set(p.match.id,(usages.get(p.match.id)??0)+1)
        const key=selectionKey(p.match.id,p.market)
        scenarios.set(key,(scenarios.get(key)??0)+1)
      }
      const localConfig={...config,stake:request.stake}
      const comparison=selected.map(t=>({ids:new Set(t.picks.map(p=>p.match.id)),cap:Math.min(config.overlapCount||Infinity,Math.min(depth,t.picks.length)*config.overlap/100)}))
      const commonMatches=(id:string)=>comparison.map(ref=>ref.ids.has(id))
      if(trace) for(const lock of request.locks) trace.record(lock,'Beam','Proposé','Sélection conservée dans le ticket partiel initial.')
      const seed=request.locks.reduce((state,p)=>extend(state,p,0,commonMatches(p.match.id)),initial)
      const activeGroups=slices.map(group=>group.filter(r=>!request.locks.some(p=>p.match.id===r.match.id) && (!config.exposure||(usages.get(r.match.id)??0)<config.exposure)))
      const order=activeGroups.flat()
      if(order.filter(row=>row.options.length>0).length+seed.picks.length<low) {
        lastReason="Trop peu de rencontres ont un marché admissible avec ces contraintes ou ce seuil de probabilité."
        break
      }
      const oddsRemaining=Array<number>(order.length+1).fill(0)
      for(let i=order.length-1;i>=0;i--) oddsRemaining[i]=oddsRemaining[i+1]+Math.max(0,...order[i].options.map(o=>Math.log(o.pick.odds)))
      const finalists=Array.from({length:5},()=>new Map<string,{ticket:Ticket;merit:number}>())
      let activeFamily=0
      const offer=(state:PartialTicket)=>{
        if(state.picks.length<low) return
        if(!budget.spend()) return
        const error=validateTicket(state.picks,localConfig,selected)
        if(error) {
          lastReason=error;budget.eliminated++
          if(trace) for(const pick of state.picks) trace.record(pick,'Beam','Écarté',error)
          return
        }
        const key=signature(state.picks)
        if(key===excludedSignature) return
        const value=state.rank/state.picks.length
        const ticket={id:request.id,picks:state.picks,method:config.method,stake:request.stake}
        const family=finalists[activeFamily]
        if(value>(family.get(key)?.merit??-Infinity)) family.set(key,{ticket,merit:value})
        if(family.size>2*config.beamFinals) {
          for(const [id] of [...family].sort(([,a],[,b])=>b.merit-a.merit).slice(config.beamFinals)) family.delete(id)
        }
      }
      let visitedFamilies=0
      for(let f=0;f<5 && !budget.stop;f++) {
        const family=(f+slot+pass)%5
        activeFamily=family
        visitedFamilies++
        let frontier=[seed]
        let consumed=0
        for(const group of activeGroups) {
          const groupStart=consumed
          if(!frontier.length || budget.stop) break
          for(const row of group) {
            if(!frontier.length || budget.stop) break
            const left=order.length-(++consumed)
            const shared=commonMatches(row.match.id)
            const prior=selectedByMatch.get(row.match.id) ?? []
            const full=byId.get(row.match.id)!
            const universalProfile=universal ? pivotProfile(full,config,prior,Math.max(1,plan.length)) : undefined
            const choices=row.options.flatMap(({pick,quality})=>{
              const used=scenarios.get(selectionKey(pick.match.id,pick.market))??0
              if(config.maxScenarioExposure && used>=config.maxScenarioExposure) return []
              const p=pick.probability
              const strategy=preference(pick,row.a,slot,row.index,pivots.has(row.match.id),config)*(config.multiMarket ? .12 : config.adaptiveMode===4 ? .15 : universal ? .55 : 1)
              const log=Math.log(p)
              const coverageBonus=pick.scenario==="Surprise" ? 0 : config.beamDiversity*p/(1+used)
              const alternative=pick.scenario==='Alternatif' ? p : 0
              const stock=config.adaptiveMode ? row.quality*p : 0
              const preferenceValue=[4*log,2*log+.2*quality,2*log+2*alternative,2*log+coverageBonus,.9*log+Math.min(1,Math.log(pick.odds))][family]
              const goal=[2*log,.15*quality,-2*(1-p)**2,coverageBonus,.5*log+coverageBonus][config.goal]
              const weighted=config.method===17 ? Math.log(Math.max(random(),1e-12))/p : strategy
              const pivotCoverage=!universal && config.adaptiveMode && config.pivotCoverage && pick.scenario!=='Surprise' && prior.length
                ? ['1','X','2'].reduce((total,key)=>{
                  const outcome=key as '1'|'X'|'2'
                  const covers=(p:Pick)=>covered(p.market,outcome)
                  return total+(covers(pick)&&!prior.some(covers)?row.a.probability[outcome]:0)
                },0)*config.pivotCoverage/30 : 0
              const pivot=universalProfile ? pivotPreference(full,universalProfile,pick,prior,pivotConfig) : 0
              return [{pick,merit:preferenceValue+goal+weighted+pivotCoverage+pivot+stock+(config.multiMarket ? quality : 0)-.15*(usages.get(row.match.id)??0)}]
            }).sort((a,b)=>b.merit-a.merit)
            if(trace) for(const {pick} of choices) trace.record(pick,'Beam','Proposé')
            const candidate:PartialTicket[]=[]
            const retain=(state:PartialTicket)=>{
              budget.generated++
              if(!budget.spend()) return
              if(state.picks.length>depth || state.picks.length+left<low || state.favorites+Math.min(left,depth-state.picks.length)<config.favorites ||
                state.draws>config.draws || state.alternatives>config.alternatives || state.outsiders>config.maxOutsiders ||
                state.doubles*100>config.maxDoubles*depth ||
                state.shared.some((count,index)=>count>comparison[index].cap+1e-9) ||
                (config.minOdds && state.logOdds+oddsRemaining[consumed]<Math.log(config.minOdds)-1e-10) || (config.maxOdds && state.logOdds>Math.log(config.maxOdds)+1e-10)) {
                budget.eliminated++;return
              }
              if(state.picks.length===depth) {offer(state);return}
              if(left===0) {offer(state);return}
              candidate.push(state)
            }
            for(const state of frontier) {
              retain(state)
              if(state.picks.length>=depth) continue
              for(const {pick,merit} of choices) {
                if(budget.stop) break
                retain(extend(state,pick,merit,shared))
              }
              if(budget.stop) break
            }
            budget.peakStates=Math.max(budget.peakStates,candidate.length+frontier.length+finalists.reduce((n,map)=>n+map.size,0))
            const buckets=new Map<string,number>()
            const byLength=new Map<number,number>()
            frontier=[]
            for(const state of candidate.sort((a,b)=>b.rank/(b.picks.length||1)-a.rank/(a.picks.length||1))) {
              const len=state.picks.length
              const groupTail=hierarchical && consumed===groupStart+group.length
              const oddsBand=groupTail ? Math.floor(state.logOdds/Math.max(1,len)*8) : 0
              let anchor:Pick|undefined
              if(universal) for(let i=state.picks.length-1;i>=0;i--) {
                if(staticPivots?.get(state.picks[i].match.id)?.kind==="Pivot") {anchor=state.picks[i];break}
              }
              const bucket=len+"-"+oddsBand+(anchor?"-"+anchor.match.id+"-"+anchor.market:"")
              if(((groupTail || universal) && (buckets.get(bucket)??0)>=Math.max(2,Math.ceil(width/6)))
                || frontier.length>=width || (byLength.get(len)??0)>=Math.max(2,Math.ceil(width/4))) {
                const last=trace && state.picks.at(-1)
                if(last && last.match.id===row.match.id) trace?.record(last,'Beam','Écarté','État partiel hors de la largeur ou du quota de famille.')
                continue
              }
              frontier.push(state);byLength.set(len,(byLength.get(len)??0)+1);buckets.set(bucket,(buckets.get(bucket)??0)+1)
            }
            budget.eliminated+=candidate.length-frontier.length
          }
        }
        if(order.length===0 && seed.picks.length>=low) offer(seed)
        if(finalists.reduce((n,map)=>n+map.size,0)>=config.beamFinals && visitedFamilies>=3 && (config.computeLevel===0 || requests.length>8)) break
      }
      const ranked=finalists.map(map=>[...map].sort(([,a],[,b])=>b.merit-a.merit))
      const unique=new Map<string,Ticket>()
      for(let rank=0;rank<config.beamFinals && unique.size<config.beamFinals;rank++) {
        for(let f=0;f<ranked.length && unique.size<config.beamFinals;f++) {
          const entry=ranked[(f+slot+pass)%ranked.length][rank]
          if(entry && !unique.has(entry[0])) unique.set(entry[0],entry[1].ticket)
        }
      }
      const choices=[...unique.values()].map(ticket=>({ticket,merit:grade([...selected,ticket])})).sort((a,b)=>b.merit-a.merit)
      budget.finalists+=choices.length
      if(!choices.length) break
      const best=choices[(pass && choices.length>1) ? Math.min(pass,choices.length-1) : 0].ticket
      if(trace) for(const pick of best.picks) trace.record(pick,'Beam','Accepté')
      selected.push(best)
    }
    if(selected.length===existing.length+requests.length) {
      complete.push(requests.map(r=>selected.find((t,i)=>i>=existing.length&&t.id===r.id)!))
      if(!hierarchical || complete.length>=2 || config.computeLevel===0 || ((config.adaptiveMode || universal) && budget.evaluated*2>budget.limit*.8)) break
    }
  }
  if(!complete.length) throw new Error([budget.stop,'Aucun portefeuille complet trouvé avec le Beam Search.',lastReason,'Vérifiez les plafonds, la largeur ou le budget de recherche.'].filter(Boolean).join(' '))
  return complete
}
