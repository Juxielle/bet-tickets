import { objective } from '../portfolio'
import { useState } from 'react'
import { makePick, marketRejection, validateTicket } from '../generator'
import { marketEvaluation } from '../marketTrace'
import { fmt,pct } from '../io'
import { scoreScenarios } from '../scoring'
import { markets,type Market,type Pick,type Run } from '../types'
import { Badge,Panel } from '../ui'
import { MarketDecision } from './MarketDecision'

const pairs:[Market,Market][]=[['1','1X'],['X','1X'],['2','X2'],['X','X2'],['1','12'],['2','12']]
export function MarketDebug({run}:{run:Run}) {
  const [id,setId]=useState('')
  const report=run.optimization?.marketDebug
  if(!report) return null
  const {config,tickets}=run
  const picksByMatch=new Map<string,Pick[]>()
  for(const ticket of tickets) for(const pick of ticket.picks) {
    picksByMatch.set(pick.match.id,[...(picksByMatch.get(pick.match.id)??[]),pick])
  }
  const selected=report.matches.find(row=>row.match.id===id) ?? report.matches.find(row=>row.match.id===report.force?.matchId) ?? report.matches[0]
  const entry=selected && tickets.find(t=>t.picks.some(p=>p.match.id===selected.match.id))
  const grade=entry && objective(report.matches.map(row=>row.match),config)
  const test=(market:Market)=>{
    const pick=selected && makePick(selected.match,market)
    if(!pick) return {reason:"Cote absente"}
    const rejected=marketRejection(pick,config)
    if(rejected) return {reason:rejected}
    if(!entry || !grade) return {}
    const current=entry.picks.find(p=>p.match.id===selected.match.id)
    if(current?.locked && current.market!==market) return {reason:"Sélection verrouillée"}
    const picks=entry.picks.map(p=>p.match.id===selected.match.id ? pick : p)
    const invalid=validateTicket(picks,{...config,method:entry.method,stake:entry.stake},tickets.filter(t=>t!==entry))
    return invalid ? {reason:invalid} : {score:grade(tickets.map(t=>t===entry ? {...entry,picks} : t))}
  }
  const matches=report.matches.map(row=>{
    const scores=scoreScenarios(row.match,config)
    return {row,scores,markets:picksByMatch.get(row.match.id)?.map(p=>p.market)??[]}
  })
  return <Panel collapsible title="Diagnostic des marchés">
    {report.force && <p>Test forcé · {report.force.market} · Admis {report.checkpoint?.admitted?'oui':'non'} · Conservé par le Beam {report.checkpoint?.beam?'oui':'non'} · Après recherche locale {report.checkpoint?.local?'oui':'non'} · Portefeuille final {report.checkpoint?.final?'oui':'non'}</p>}
    <details><summary>Matrice des six candidats et choix finals</summary>
      <div className="scroll"><table><thead><tr><th>Match</th>{markets.map(m=><th key={m}>{m}</th>)}<th>Choix finals</th></tr></thead>
      <tbody>{matches.map(({row,scores,markets:final})=><tr key={row.match.id}>
        <th scope="row">{row.match.home} – {row.match.away}</th>
        {markets.map(m=>{
          const pick=makePick(row.match,m)
          const score=scores.find(s=>s.market===m)!
          const reason=pick ? marketRejection(pick,config) : 'Cote absente'
          return <td key={m} title={reason || 'Score individuel du marché'}>{reason || fmt(score.score,2)}</td>
        })}
        <td>{[...new Set(final)].map(m=><Badge market={m} key={m}/>)}{!final.length && '—'}</td>
      </tr>)}</tbody></table></div>
    </details>
    {selected && <>
      <div className="field"><label htmlFor="debug-match">Match à diagnostiquer</label>
      <select id="debug-match" value={selected.match.id} onChange={e=>setId(e.target.value)}>
        {report.matches.map(row=><option key={row.match.id} value={row.match.id}>{row.match.home} – {row.match.away}</option>)}
      </select></div>
      <div className="scroll"><table><thead><tr><th>Marché</th><th>Probabilité</th><th>Cote</th><th>Décision</th><th>Étapes observées</th></tr></thead><tbody>
        {markets.map(m=>{
          const pick=makePick(selected.match,m)
          const evaluation=marketEvaluation(selected.match,m,config,pick ? marketRejection(pick,config)||undefined : 'Cote absente.',tickets)
          const events=selected.stages.find(s=>s.market===m)?.events ?? []
          const kept=picksByMatch.get(selected.match.id)?.some(p=>p.market===m)
          return <tr key={m}><td><Badge market={m}/></td><td>{pct(evaluation.probability)}</td><td>{evaluation.odds===undefined?'—':fmt(evaluation.odds)}</td>
            <td>{kept?'Retenu':evaluation.rejectionReason || (events.length?'Proposé · non retenu dans le portefeuille final':'Admissible · étape non observée')}</td>
            <td>{events.map(e=>e.phase+' · '+e.result+(e.reason?' · '+e.reason:'')).join(' | ') || '—'}</td></tr>
        })}
      </tbody></table></div>
      <details><summary>Remplacements directs 1X2 ↔ double chance</summary>
        <div className="scroll"><table><thead><tr><th>Comparaison</th><th>Gain théorique</th><th>Cotes</th><th>Score V6 avant / après</th><th>Comparaison dans le portefeuille</th></tr></thead>
        <tbody>{pairs.map(([simple,double])=>{
          const first=marketEvaluation(selected.match,simple,config), second=marketEvaluation(selected.match,double,config)
          const before=test(simple),after=test(double)
          const reason=before.reason || after.reason
          const difference=before.score!==undefined && after.score!==undefined ? after.score-before.score : undefined
          return <tr key={simple+double}><td>{simple} → {double}</td><td>{fmt((second.probability-first.probability)*100,1)} pts</td>
            <td>{first.odds===undefined?'—':fmt(first.odds)} → {second.odds===undefined?'—':fmt(second.odds)}</td>
            <td>{fmt(first.finalScore,3)} / {second.odds===undefined?'—':fmt(second.finalScore,3)}</td><td>{reason ? (before.reason ? simple+' · '+before.reason : double+' · '+reason) : difference===undefined ? 'Match absent des tickets' : 'Écart de score '+fmt(difference,4)}</td></tr>
        })}</tbody></table></div>
      </details>
      {entry && <MarketDecision key={selected.match.id} ticket={entry} tickets={tickets} config={{...config,stake:entry.stake,method:entry.method}} initialMatchId={selected.match.id}/>}
    </>}
  </Panel>
}
