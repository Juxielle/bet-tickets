import type { MarketTrace } from './marketTrace'
import { allowedMarket } from './multiMarket'
import { pivotPreference, pivotProfile, usesPivots } from './pivots'
import { scenarioMatrix } from './adaptive'
import { randomSource } from './random'
import { scoreScenarios } from './scoring'
import { analyze, coverage, distance, overlap, ticketStats } from './calculations'
import { checkConfig } from './schemas'
import { methods, preference } from './strategies'
import { defaults, markets, type Config, type Market, type Match, type Pick, type Ticket } from './types'
export function makePick(match: Match, market: Market, a = analyze(match)): Pick | undefined {
  const odds = match.odds[market]
  if (odds === undefined) return
  const scenario = market === a.favorite ? 'Favori' : market === a.alternative ? 'Alternatif' : market === a.outsider ? 'Surprise' : 'Prudent'
  return { match, market, odds, scenario, probability:a.probability[market], explanation: {
    Favori:'Première probabilité normalisée du 1X2.', Alternatif:'Deuxième probabilité normalisée du 1X2.',
    Surprise:'Dernière probabilité normalisée du 1X2.', Prudent:'Somme des probabilités des deux issues couvertes.'
  }[scenario] }
}
const count = (picks: Pick[], predicate: (p: Pick)=>boolean) => picks.filter(predicate).length
const favorite = (p: Pick) => p.scenario === 'Favori'
const alternative = (p: Pick) => p.scenario === 'Alternatif'
const draw = (p: Pick) => p.market === 'X'
export function marketRejection(p:Pick,c:Config) {
  if(!allowedMarket(p.market,c)) return 'Exclu par le filtre des marchés.'
  if(p.market in coverage && !c.double) return 'Doubles chances désactivées.'
  if(p.market in coverage && c.maxDoubles===0) return 'Plafond de doubles chances réglé à 0 %. '
  if(p.probability*100+1e-9 < (c.minSelectionProbability ?? 0)) return 'Probabilité sous le seuil minimal.'
  if(p.scenario==='Surprise' && (!c.outsiders || c.maxOutsiders===0)) return 'Outsiders interdits.'
  if(c.method===9 && draw(p) && p.probability*100<c.drawProbability) return 'Nul sous le seuil de la méthode.'
  return ''
}
export function permitted(p:Pick,c:Config) {
  return !marketRejection(p,c)
}
export function validateTicket(picks: Pick[], c: Config, others: Ticket[]) {
  if (picks.length < (c.fixed || c.min) || picks.length > (c.fixed || c.max) || new Set(picks.map(p=>p.match.id)).size !== picks.length) return 'Taille du ticket ou unicité des matchs.'
  if (count(picks,draw)>c.draws || count(picks,alternative)>c.alternatives) return 'Plafond de nuls ou d’alternatives dépassé.'
  if (count(picks,p=>p.scenario==='Surprise')>c.maxOutsiders) return 'Plafond de scénarios outsiders dépassé.'
  if (count(picks,p=>p.market in coverage)*100 > c.maxDoubles*picks.length) return 'Proportion maximale de doubles chances dépassée.'
  if (c.maxScenarioExposure && picks.some(p=>others.filter(t=>t.picks.some(q=>q.match.id===p.match.id && q.market===p.market)).length>=c.maxScenarioExposure)) return 'Exposition maximale à une sélection dépassée.'
  if (picks.some(p=>!permitted(p,c))) return 'Marché ou scénario interdit.'
  if (count(picks,favorite)<c.favorites) return 'Minimum de favoris non atteint.'
  const odds = ticketStats({id:'',method:c.method,picks,stake:c.stake}).odds
  if (!Number.isFinite(odds) || !Number.isFinite(odds*c.stake) || odds<c.minOdds || (c.maxOdds && odds>c.maxOdds)) return 'Cote combinée ou gain hors limites.'
  for (const t of others) {
    const common = overlap(picks,t.picks)
    if (!distance(picks,t.picks)) return 'Ticket identique.'
    if (common.ratio*100 > c.overlap+1e-9 || (c.overlapCount && common.count>c.overlapCount)) return 'Chevauchement maximal dépassé.'
  }
  if (c.exposure && picks.some(p=>others.filter(t=>t.picks.some(q=>q.match.id===p.match.id)).length>=c.exposure)) return 'Exposition maximale dépassée.'
  return ''
}
function outcomes(m: Market): readonly string[] {
  return m in coverage ? coverage[m as keyof typeof coverage] : [m]
}
export function generate(matches: Match[], c: Config, existing: Ticket[] = [], locks: Pick[] = [], limit = c.count, excluded?: Ticket, evaluated?: {count:number;spend?:()=>boolean;stopped?:()=>boolean;candidate?:(valid:boolean)=>void;trace?:MarketTrace}) {
  c={...defaults,...c}
  const error = checkConfig(c)
  if (error || !methods[c.method]) throw new Error(error || 'Sélectionnez une méthode.')
  const unique = [...new Map([...matches,...locks.map(p=>p.match)].map(m=>[m.id,m])).values()]
  const min = c.fixed || c.min
  const max = Math.min(c.fixed || c.max,unique.length)
  if (c.budget && existing.reduce((sum,t)=>sum+t.stake,0)+c.stake*limit>c.budget+1e-9) throw new Error('Le total des mises dépasse le budget du portefeuille.')
  if (max<min) throw new Error(`Ajoutez des matchs ou réduisez la taille minimale de ${min} matchs.`)
  if (locks.length>max || locks.some(p=>!permitted(p,c))) throw new Error('Réduisez les verrouillages ou autorisez leurs marchés.')
  if (!existing.length && c.exposure && limit*min>unique.length*c.exposure) throw new Error('Capacité d’exposition insuffisante. Augmentez le plafond ou ajoutez des matchs.')
  const unavoidable = Math.max(0,2*min-unique.length)
  if (!existing.length && limit>1 && (100*unavoidable/min>c.overlap+1e-9 || (c.overlapCount && unavoidable>c.overlapCount))) throw new Error('Augmentez le chevauchement autorisé, ajoutez des matchs ou réduisez la taille.')
  const pivotMatrix=usesPivots(c) ? new Map(scenarioMatrix(unique,c).map(row=>[row.match.id,row])) : undefined
  const rows = unique.map((match,index)=>{
    const a=analyze(match,c)
    const scores=new Map(scoreScenarios(match,c,a).map(s=>[s.market,s]))
    const picks=markets.map(m=>makePick(match,m,a)).filter((p): p is Pick=>!!p && permitted(p,c))
    if(evaluated?.trace) for(const pick of picks) evaluated.trace.record(pick,'Glouton','Proposé')
    for(const pick of picks) {
      const info=scores.get(pick.market)!
      pick.explanation+=' '+info.explanation+'.'
    }
    return {match,index,a,picks,scores}
  })
  const pivots = new Set([...rows].sort((x,y)=>y.a.probability[y.a.favorite]-x.a.probability[x.a.favorite])
    .slice(0,c.pivotPercent ? Math.ceil(max*c.pivotPercent/100) : c.pivots).map(row=>row.match.id))
  const random = randomSource(c.seed)
  const reasons = new Map<string,number>()
  let bestLength = 0
  let portfolio: Ticket[] | undefined
  let portfolioScore = -Infinity
  for (let attempt=0;attempt<6 && !evaluated?.stopped?.();attempt++) {
    const tickets = [...existing]
    let totalScore = 0
    while (tickets.length<existing.length+limit && !evaluated?.stopped?.()) {
      const slot = tickets.length
      const history = new Map<string,Pick[]>()
      for (const p of tickets.flatMap(t=>t.picks)) history.set(p.match.id,[...(history.get(p.match.id) ?? []),p])
      const ranked = rows.map(({match,a,index,picks,scores})=>({
        match, picks:picks.map(p=>{
          const usage = history.get(match.id) ?? []
          const covered = outcomes(p.market)
          const freshness = covered.reduce((sum,o)=>sum+1/(1+count(usage,q=>outcomes(q.market).includes(o))),0)/covered.length
          const row=pivotMatrix?.get(match.id)
          const pivot=row ? pivotPreference(row,pivotProfile(row,c,usage,Math.max(c.count,slot+1)),p,usage,c) : 0
          const methodFit=preference(p,a,slot,index,pivots.has(match.id),c)*(c.multiMarket ? .12 : c.adaptiveMode===4 ? .15 : row ? .55 : 1)
          return {p, score:methodFit+pivot+(scores.get(p.market)?.score ?? 0)+
            (c.coverage+(c.method===14 ? 5:0))*freshness*p.probability-
            (c.repetition+(c.method===11 ? 5:0))*(usage.length+count(usage,q=>q.market===p.market))/(2*(slot || 1))}
        })
      }))
      const scores = new Map(ranked.flatMap(row=>row.picks.map(({p,score})=>[p,score] as const)))
      const available = ranked.filter(row=>row.picks.length && !locks.some(p=>p.match.id===row.match.id) &&
        (!c.exposure || (history.get(row.match.id)?.length ?? 0)<c.exposure))
      let best: Pick[] | undefined
      let bestScore = -Infinity
      const assess = (picks: Pick[]) => {
        if (evaluated?.spend && !evaluated.spend()) return
        if (evaluated) evaluated.count++
        const reason = excluded && !distance(picks,excluded.picks) ? 'Régénération identique au ticket précédent.' : validateTicket(picks,c,tickets)
        evaluated?.candidate?.(!reason)
        if (reason) { reasons.set(reason,(reasons.get(reason) ?? 0)+1); return }
        const differences = tickets.map(t=>distance(picks,t.picks))
        const diversity = differences.length ? Math.min(...differences) : 0
        const shared = tickets.reduce((sum,t)=>sum+overlap(picks,t.picks).ratio,0)/(slot || 1)
        const merit = c.method===17 ? 0 : picks.reduce((sum,p)=>sum+(scores.get(p) ?? 0),0)/picks.length
        let confidencePenalty = 0
        if (c.method===6) {
          const groups = [0,0,0]
          for (const pick of picks) {
            const a = analyze(pick.match)
            const confidence = 100*a.probability[a.favorite]
            groups[confidence>=c.high ? 0 : confidence>=c.medium ? 1 : 2]++
          }
          const proportions = [.25,.25,.25]
          proportions[slot%3]=.5
          confidencePenalty = groups.reduce((sum,n,i)=>sum+Math.abs(n/picks.length-proportions[i]),0)*5
        }
        const score = merit - confidencePenalty + (c.variation+(c.method===13 ? 5:0))*c.diversity/2*diversity -
          (c.shared+(c.method===12 ? 6:0))*shared + random()*(c.method===15 ? .05 : attempt ? .6 : .05)
        if (score>bestScore) { bestScore=score; best=picks }
      }
      if (available.length<=7 && c.method!==17) {
        let visits = 0
        const search = (index: number, picks: Pick[]) => {
          if (evaluated?.stopped?.() || ++visits>6000 || picks.length+available.length-index<min || count(picks,favorite)+max-picks.length<c.favorites ||
            count(picks,draw)>c.draws || count(picks,alternative)>c.alternatives) return
          if (index===available.length || picks.length===max) { if (picks.length>=min) assess(picks); return }
          for (const {p} of available[index].picks) search(index+1,[...picks,p])
          search(index+1,picks)
        }
        search(0,locks)
      }
      for (let sample=0;sample<140 && !evaluated?.stopped?.();sample++) {
        const size = Math.max(locks.length,min+Math.floor(random()*(max-min+1)))
        const ordered = available.map(row=>{
          const choices = row.picks.map(({p,score})=>({p,key:c.method===17 ? Math.log(Math.max(random(),1e-12))/p.probability : score+random()*(2+c.diversity)}))
            .sort((a,b)=>b.key-a.key)
          return {choices,key:(c.method===17 ? 0 : choices[0].key)+random()*(sample ? 8 : 0)}
        }).sort((a,b)=>b.key-a.key)
        const picks = [...locks]
        for (const {choices} of ordered) {
          if (picks.length===size) break
          const option = choices.find(({p})=>(favorite(p) || c.favorites-count(picks,favorite)<size-picks.length) &&
            (!draw(p) || count(picks,draw)<c.draws) && (!alternative(p) || count(picks,alternative)<c.alternatives))
          if (option) picks.push(option.p)
        }
        assess(picks)
      }
      if (!best) break
      const base: Pick[] = best
      if (c.method!==17) for (let i=locks.length;i<base.length && !evaluated?.stopped?.();i++) {
        for (const row of available) for (const {p} of row.picks) {
          if (!base.some((q,j)=>j!==i && q.match.id===p.match.id)) assess(base.map((q,j)=>j===i ? p : q))
        }
      }
      let serial = slot+1
      while (tickets.some(t=>t.id===`ticket-${serial}`)) serial++
      totalScore += bestScore
      tickets.push({id:`ticket-${serial}`,method:c.method,stake:c.stake,picks:best})
    }
    if (tickets.length===existing.length+limit) {
      if (c.method!==15) return tickets.slice(existing.length)
      if (totalScore>portfolioScore) {
        portfolioScore=totalScore
        portfolio=tickets.slice(existing.length)
      }
    }
    bestLength=Math.max(bestLength,tickets.length-existing.length)
  }
  if (portfolio) return portfolio
  const details = [...reasons].sort((a,b)=>b[1]-a[1]).slice(0,3).map(([reason])=>reason).join(' ')
  throw new Error(`La recherche a obtenu ${bestLength} ticket(s) sur ${limit}. ${details} Ajustez les contraintes signalées ou ajoutez des matchs.`)
}

export function changePortfolioMethod(matches: Match[], config: Config, original: Ticket[], evaluated?: {count:number;spend?:()=>boolean;stopped?:()=>boolean;candidate?:(valid:boolean)=>void;trace?:MarketTrace}): Ticket[] {
  const stake = original.reduce((max,ticket)=>Math.max(max,ticket.stake),0)
  const entries = original.map((ticket,index)=>({ticket,index,locks:ticket.picks.filter(pick=>pick.locked)}))
  if (entries.every(entry=>!entry.locks.length)) {
    if (config.budget && original.reduce((sum,t)=>sum+t.stake,0)>config.budget+1e-9) throw new Error('Budget du portefeuille dépassé.')
    return generate(matches,{...config,stake,budget:0},[],[],original.length,undefined,evaluated).map((ticket,index)=>({
      ...ticket,id:original[index].id,stake:original[index].stake
    }))
  }
  entries.sort((a,b)=>b.locks.length-a.locks.length)
  let failure: unknown
  for (let attempt=0;attempt<5;attempt++) {
    const completed: Ticket[] = []
    const ordered: Ticket[] = []
    try {
      for (const {ticket,index,locks} of entries) {
        const [replacement] = generate(matches,{...config,stake:ticket.stake,seed:(config.seed+attempt)>>>0},completed,locks,1,undefined,evaluated)
        const saved = {...replacement,id:ticket.id}
        completed.push(saved)
        ordered[index]=saved
      }
      return ordered
    } catch(error) { failure=error }
  }
  throw failure
}