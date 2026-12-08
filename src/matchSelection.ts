
import { hitDistribution } from './ceilingRefinement'
import { classifyV11 } from './sizeAdaptive'
import { covers } from './simulation'
import { singles, type Config, type Market, type Match } from './types'

export const selectionModes=['Désactivé','Top-N','Pivot','Progressive','Set Optimizer','Hybrid','Auto'] as const
export const selectionSizes=[4,5,6,8,10,15,20,30]
export const selectionCounts=[1,2,4,6,10,20]
export const selectionStrategies=['Top-N qualité','Top-N probabilité','Pivot','Diversification','Set Optimizer','Hybrid'] as const
export type SelectionStrategy=typeof selectionStrategies[number]
export type Ablation='probability'|'dc'|'risk'|'diversity'|'portfolio'|'all'
export const ablations:Ablation[]=['probability','dc','risk','diversity','portfolio','all']
type Factor={p:number;dc:number;risk:number;diversity:number;uncertainty:number}
const neutral={p:1,dc:1,risk:1,diversity:1,uncertainty:1}
const mean=(xs:number[])=>xs.length?xs.reduce((s,n)=>s+n,0)/xs.length:0
const clamp=(x:number)=>Math.max(0,Math.min(1,x))
const tail=(xs:number[],n:number)=>xs.slice(n).reduce((s,p)=>s+p,0)
const variance=(xs:number[])=>{const m=mean(xs);return mean(xs.map(x=>(x-m)**2))}

export function rankMatches(matches:Match[],config:Config,weights:Factor=neutral,withForm=false) {
  const raw=matches.map(m=>!withForm && m.forecast ? {...m,forecast:undefined} : m)
  const original=new Map(matches.map(m=>[m.id,m]))
  return classifyV11(raw,config).map(row=>{
    const {analysis:a,match}=row
    const simple=row.options.filter(p=>p.market.length===1).sort((x,y)=>y.probability-x.probability)
    const double=row.options.filter(p=>p.market.length>1).sort((x,y)=>y.probability-x.probability)
    const p1=a.probability[a.favorite],p2=a.probability[a.alternative]
    const priceQuality=clamp(1-Math.abs(a.margin))
    const dcAgreement=double.length?clamp(1-Math.abs(double[0].probability-1/double[0].odds)):undefined
    const components=[
      [.30*weights.p,p1],[.08*weights.p,p2],[.14*weights.risk,a.gap],[.12*weights.uncertainty,1-a.uncertainty],
      [.12*weights.risk,priceQuality],[.09*weights.risk,row.reliability],
      ...(double.length?[[.15*weights.dc,mean([double[0].probability,dcAgreement!])]]:[]),
    ]
    const quality=components.reduce((s,[w,v])=>s+w*v,0)/components.reduce((s,[w])=>s+w,0)
    const preferred=[...row.options].sort((x,y)=>(y.probability+.045*Math.tanh(Math.log(y.odds*y.probability)))-
      (x.probability+.045*Math.tanh(Math.log(x.odds*x.probability))))
    return {match:original.get(match.id)!,kind:row.kind,quality,probability:a.probability,entropy:a.uncertainty,
      gap:a.gap,balance:a.balance,overround:a.margin,risk:a.risk,priceQuality,dcAgreement,
      favorite:a.favorite,alternative:a.alternative,bestExact:simple[0]?.market,bestDC:double[0]?.market,
      bestProbability:Math.max(0,...preferred.map(p=>p.probability)),multiple:preferred.map(p=>p.market),quotedDoubles:double.map(p=>p.market),
      formWeight:withForm?original.get(match.id)?.forecast?.weight ?? 0:0,league:match.league,
      group:row.kind+'|'+Math.floor(p1*5)}
  }).sort((a,b)=>b.quality-a.quality || a.match.id.localeCompare(b.match.id))
}
export type MatchRank=ReturnType<typeof rankMatches>[number]

function templates(row:MatchRank,dc:boolean) {
  const available=dc?row.multiple:row.multiple.filter(m=>m.length===1)
  const main=available[0]
  if(!main) return
  const alt=available.find(m=>m!==main && row.probability[m]>=row.probability[main]*.72)
  return [main,alt ?? main] as const
}

// These are pre-selection market profiles, never tickets or final allocations.
export function scoreSet(rows:MatchRank[],count:number,factors:Ablation='all',weights:Factor=neutral) {
  const n=rows.length
  const dc=factors==='dc' || factors==='portfolio' || factors==='all'
  const risk=factors==='risk' || factors==='diversity' || factors==='portfolio' || factors==='all'
  const diversification=factors==='diversity' || factors==='all'
  const portfolio=factors==='portfolio' || factors==='all'
  const plans=rows.map(r=>templates(r,dc))
  if(!n || plans.some(p=>!p)) return undefined
  const profiles=portfolio && count>1 ? Math.min(count,3) : 1
  const probabilities=Array.from({length:profiles},(_,i)=>rows.map((r,j)=>
    r.probability[plans[j]![i>0 && r.kind!=='Stable' && (i+j)%3===0 ? 1:0]]))
  const branch=(j:number,i:number)=>plans[j]![i>0 && rows[j].kind!=='Stable' && (i+j)%3===0 ? 1:0]
  let perfect=0
  for(let mask=1;mask<2**profiles;mask++) {
    const included=Array.from({length:profiles},(_,i)=>i).filter(i=>mask&(1<<i))
    const mass=rows.reduce((product,r,j)=>product*singles.reduce((s,o)=>s+
      (included.every(i=>covers(branch(j,i),o))?r.probability[o]:0),0),1)
    perfect+=(included.length%2?1:-1)*mass
  }
  perfect=clamp(perfect)
  const distributions=probabilities.map(ps=>hitDistribution(ps))
  // Individual best tails are lower bounds for the corresponding union.
  const probability90=Math.max(perfect,...distributions.map(ds=>tail(ds,Math.ceil(n*.9))))
  const probability80=Math.max(perfect,...distributions.map(ds=>tail(ds,Math.ceil(n*.8))))
  const expected=mean(probabilities.map(ps=>ps.reduce((s,v)=>s+v,0)))
  const coverage=mean(rows.map((r,j)=>singles.reduce((s,o)=>s+
    (Array.from({length:profiles},(_,i)=>i).some(i=>covers(branch(j,i),o))?r.probability[o]:0),0)))
  const concentration=profiles<2?0:mean(rows.map((r,j)=>singles.reduce((s,o)=>{
    const misses=Array.from({length:profiles},(_,i)=>i).filter(i=>!covers(branch(j,i),o)).length
    return s+r.probability[o]*misses*(misses-1)/(profiles*(profiles-1))
  },0)))
  const groupCounts=new Map<string,number>()
  for(const r of rows) groupCounts.set(r.group,(groupCounts.get(r.group) ?? 0)+1)
  const redundancy=n>1?[...groupCounts.values()].reduce((s,c)=>s+c*(c-1),0)/(n*(n-1)):0
  const stability=mean(rows.map(r=>.5*r.gap+.5*(1-r.entropy)))
  const uncertaintyBalance=variance(rows.map(r=>r.entropy))
  const riskBalance=variance(probabilities[0].map(p=>1-p))
  const marginalRisk=Math.max(...probabilities[0].map(p=>1-p))
  const highRisk=mean(rows.map(r=>Number(r.kind==='Piège')))
  const weak=mean(probabilities[0].map(p=>(1-p)**2))
  const quality=mean(rows.map(r=>r.quality))
  const score=weights.p*(.57*perfect**(1/n)+.16*expected/n+.08*probability90+.04*probability80)+
    (risk ? weights.risk*(.10*stability-.10*weak-.035*marginalRisk-.035*highRisk-.025*riskBalance):0)+
    (diversification?weights.diversity*(-.07*redundancy-.03*uncertaintyBalance):0)+
    (portfolio? .09*coverage-.15*concentration:0)+(factors==='all'?.08*quality:0)
  return {score,expected,perfect,probability90,probability80,coverage,stability,uncertaintyBalance,riskBalance,
    marginalRisk,quality,concentration,redundancy,highRisk,weak}
}

const canonical=(rows:MatchRank[])=>[...rows].sort((a,b)=>a.match.id.localeCompare(b.match.id))
const signature=(rows:MatchRank[])=>JSON.stringify(rows.map(r=>r.match.id).sort())
function greedy(rows:MatchRank[],size:number,diverse:boolean) {
  const chosen:MatchRank[]=[]
  const left=[...rows]
  while(chosen.length<size) {
    const i=left.reduce((best,r,j)=>{
      const value=(x:MatchRank)=>x.quality-(diverse?.12*chosen.filter(c=>c.group===x.group).length/Math.max(1,chosen.length):0)
      return value(r)>value(left[best])+1e-12?j:best
    },0)
    chosen.push(left.splice(i,1)[0])
  }
  return chosen
}

function pickSet(rows:MatchRank[],size:number,count:number,strategy:SelectionStrategy,factors:Ablation,weights:Factor,required:ReadonlySet<string>,passes=2) {
  const anchored=(list:MatchRank[])=>[...list.filter(row=>required.has(row.match.id)),...list.filter(row=>!required.has(row.match.id))].slice(0,size)
  const top=anchored(rows)
  const byP=[...rows].sort((a,b)=>b.bestProbability-a.bestProbability || b.quality-a.quality)
  const byPivot=[...rows].sort((a,b)=>(b.kind==='Stable'?1:0)-(a.kind==='Stable'?1:0) || b.gap-a.gap || b.quality-a.quality)
  if(strategy==='Top-N qualité') return top
  if(strategy==='Top-N probabilité') return anchored(byP)
  if(strategy==='Pivot') return anchored(byPivot)
  const diverse=anchored(greedy(rows,rows.length,true))
  if(strategy==='Diversification') return diverse
  const width=Math.min(rows.length,size+8)
  const pool=[...new Map([...rows.slice(0,width),...byP.slice(0,width),...anchored(byPivot),...diverse].map(r=>[r.match.id,r])).values()]
  const scored=new Map<string,number>()
  const value=(set:MatchRank[])=>{
    const key=signature(set)
    const cached=scored.get(key)
    if(cached!==undefined) return cached
    const normalized=canonical(set)
    const m=scoreSet(normalized,count,factors,weights)
    const score=m ? m.score+(strategy==='Hybrid' ? .12*m.quality+.08*m.stability:0) : -Infinity
    scored.set(key,score)
    return score
  }
  let current=[top,anchored(byP),anchored(byPivot),diverse].reduce((a,b)=>value(b)>value(a)?b:a)
  for(let pass=0;pass<passes;pass++) {
    let best=current
    const selected=new Set(current.map(r=>r.match.id))
    for(const candidate of pool.filter(r=>!selected.has(r.match.id))) {
      for(let i=0;i<current.length;i++) {
        if(required.has(current[i].match.id)) continue
        const trial=current.map((r,j)=>i===j?candidate:r)
        if(value(trial)>value(best)+1e-12) best=trial
      }
    }
    if(best===current) break
    current=best
  }
  return current
}

export function selectMatches(matches:Match[],size:number,config:Config,strategy:SelectionStrategy,
  options:{ablation?:Ablation;withForm?:boolean;explain?:boolean;stability?:boolean;required?:ReadonlySet<string>}={}) {
  const factors=options.ablation ?? 'all'
  const ranked=rankMatches(matches,config,neutral,options.withForm)
  const feasible=(rows:MatchRank[])=>rows.filter(r=>templates(r,['dc','portfolio','all'].includes(factors)))
  const rows=feasible(ranked)
  if(rows.length<size) throw new Error('V13 nécessite '+size+' matchs avec au moins un marché admissible.')
  const required=options.required ?? new Set<string>()
  if(required.size>size || [...required].some(id=>!rows.some(r=>r.match.id===id))) throw new Error('Un match verrouillé est absent ou inadmissible.')
  const chosen=pickSet(rows,size,config.count,strategy,factors,neutral,required)
  const ids=new Set(chosen.map(r=>r.match.id))
  const explain=options.explain!==false
  const score=(set:MatchRank[])=>{
    const m=scoreSet(canonical(set),config.count,factors)
    return m && {...m,score:m.score+(strategy==='Hybrid'?.12*m.quality+.08*m.stability:0)}
  }
  const metrics=score(chosen)!
  const outside=rows.filter(r=>!ids.has(r.match.id))
  const swaps=new Map<string,{delta:number;other:MatchRank}>()
  if(explain) for(const candidate of outside) for(const [i,inside] of chosen.entries()) {
    if(required.has(inside.match.id)) continue
    const trial=score(chosen.map((row,j)=>i===j?candidate:row))!
    const delta=trial.score-metrics.score
    for(const [id,other] of [[candidate.match.id,inside],[inside.match.id,candidate]] as const) {
      if(delta>(swaps.get(id)?.delta ?? -Infinity)) swaps.set(id,{delta,other})
    }
  }
  const perturb=options.stability===false?[]:[-.02,.02].map(change=>{
    const weights={p:1+change,dc:1-change,risk:1+change,diversity:1-change,uncertainty:1-change}
    const other=pickSet(feasible(rankMatches(matches,config,weights,options.withForm)),size,config.count,strategy,factors,weights,required)
    const overlap=other.filter(r=>ids.has(r.match.id)).length
    return {change,overlap:overlap/(2*size-overlap)}
  })
  const details=ranked.map((r,i)=>{
    const selected=ids.has(r.match.id)
    const swap=swaps.get(r.match.id)
    const subset=selected && explain?score(chosen.filter(other=>other!==r)):undefined
    const added=!selected && explain && swap?score([...chosen,r]):undefined
    const reason=selected
      ? (swap && swap.delta<0 ? 'Le meilleur remplacement baisse le score collectif.' : 'Ensemble retenu par '+strategy+'.')
      : !r.multiple.length ? 'Aucun marché admissible.' : !swap ? 'Candidat non retenu.' :
        swap.delta<=0 ? 'Le meilleur échange ne relève pas le score collectif.' : 'Un échange améliore le score du modèle. La recherche reste bornée.'
    const {match,...profile}=r
    return {...profile,matchId:match.id,label:match.home+' – '+match.away,rank:i+1,selected,reason,
      marginal:subset?metrics.score-subset.score:added?added.score-metrics.score:undefined,
      swap:swap && {delta:swap.delta,matchId:swap.other.match.id,label:swap.other.match.home+' – '+swap.other.match.away}}
  })
  return {matches:chosen.map(r=>r.match),trace:{strategy,analyzed:ranked.length,metrics,perturb,
    stability:perturb.length?mean(perturb.map(p=>p.overlap)):undefined,rows:details}}
}
export type SelectionTrace=ReturnType<typeof selectMatches>['trace']
