import { useEffect, useMemo, useRef, useState } from 'react'
import { analyze, ticketStats } from '../calculations'
import { dynamicLengths, dynamicModels, dynamicSettings, objectives, type DynamicCandidate, type DynamicModel,
  type DynamicRecommendation, type DynamicRequest } from '../dynamicPortfolio'
import type { DynamicJob, DynamicReply } from '../dynamic.worker'
import { gapCoverage, marginalCoverage } from '../perfectGap'
import { archiveWithQuotedDoubles, historicalDays, historicalMatches } from '../historical'
import { fmt, message, pct } from '../io'
import { useLab } from '../store'
import { historicalFormRecords, matchDay, matchInstant, referenceZone } from '../temporalForm'
import { markets, type Match } from '../types'
import { Badge, Panel } from '../ui'

const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:referenceZone}).format(new Date())
const interval=(number:number,range:readonly [number,number])=>pct(number)+' ['+range.map(pct).join(' – ')+']'
const money=(x:number)=>fmt(x,2)
export function DynamicGenerator({selectedDay,dailyMatches,done,notice}:{selectedDay:string;dailyMatches?:Match[];
  done:()=>void;notice:(text:string,error?:boolean)=>void}) {
  const {matches,observed,addRun}=useLab()
  const available=useMemo(()=>[...new Map([...matches,...(dailyMatches ?? [])].map(m=>[m.id,m])).values()],[matches,dailyMatches])
  const dates=[...new Set([...available.map(matchDay).filter(Boolean),...historicalDays])].sort().reverse()
  const [day,setDay]=useState(selectedDay || (dates.includes(today())?today():dates[0] ?? ''))
  const [budget,setBudget]=useState('')
  const [minimum,setMinimum]=useState('100')
  const [maximum,setMaximum]=useState('1000')
  const [preferred,setPreferred]=useState('')
  const [objective,setObjective]=useState<DynamicRequest['objective']>('Équilibre')
  const [risk,setRisk]=useState(50)
  const [form,setForm]=useState(false)
  const [limit,setLimit]=useState(36)
  const [mode,setMode]=useState('auto')
  const [progress,setProgress]=useState<number>()
  const [error,setError]=useState('')
  const [report,setReport]=useState<DynamicRecommendation>()
  const [choice,setChoice]=useState(0)
  const [override,setOverride]=useState<DynamicRequest['fixed']>()
  const task=useRef<Worker>()
  useEffect(()=>()=>task.current?.terminate(),[])
  const archive=historicalDays.includes(day)
  const replay=archive || day<today()
  const source=archive?archiveWithQuotedDoubles(day,available).map(r=>r.match):available.filter(m=>matchDay(m)===day)
  function cancel() {task.current?.terminate();task.current=undefined;setProgress(undefined)}
  function run(fixed?:DynamicRequest['fixed']) {
    if(task.current) return
    setError('');setReport(undefined);setChoice(0);setProgress(0)
    try {
      const worker=new Worker(new URL('../dynamic.worker.ts',import.meta.url),{type:'module'})
      task.current=worker
      worker.onmessage=({data}:MessageEvent<DynamicReply>)=>{
        if('progress' in data) {setProgress(data.progress);return}
        cancel()
        if('error' in data) setError(data.error)
        else {setReport(data.report);setOverride(undefined)}
      }
      worker.onerror=()=>{cancel();setError('Le calcul V15 a rencontré une erreur.')}
      const request:DynamicRequest={day,budget:Number(budget),minimum:Number(minimum),maximum:Number(maximum),
        preferred:preferred.trim()?Number(preferred):undefined,objective,risk,form,limit,fixed}
      const job:DynamicJob={pool:source,request,records:form?historicalFormRecords(historicalMatches,observed):[],
        cutoff:replay?undefined:Date.now()}
      worker.postMessage(job)
    } catch(error) {cancel();setError(message(error))}
  }
  const selected=report && report.candidates[choice]
  function save(report:DynamicRecommendation,decision:DynamicCandidate) {
    const {configuration:c,tickets}=decision
    if(!report.historicalReplay && decision.tickets.some(t=>t.picks.some(p=>!(matchInstant(p.match)>Date.now())))) {
      setError('Un match du portefeuille a déjà commencé. Relancez l’analyse pour actualiser le pool.')
      return
    }
    const config={...dynamicSettings(c.matchCount,c.ticketCount),stake:c.stakePerTicket,budget:report.request.budget,
      method:tickets[0].method,predictionMode:report.request.form?'auto' as const:'market' as const}
    try {
      addRun(tickets,config,{algorithm:'V15 · '+c.modelId,evaluated:report.searched,elapsed:report.elapsed,score:decision.score},report.day,undefined,
        {decision,day:report.day,archived:report.historicalReplay,pool:report.pool,recordedAt:new Date().toISOString(),
          budget:report.request.budget})
      done()
    } catch(error) {
      if(useLab.getState().runs[0]?.tickets===tickets) {
        done();notice('Tickets disponibles pour cette session. Le navigateur a refusé leur enregistrement local.',true)
      } else setError(message(error))
    }
  }

  return <>
    <Panel title="V15 · Optimisation automatique">
      <form onSubmit={e=>{e.preventDefault();run()}}>
        <fieldset disabled={progress!==undefined}>
          <div className="fields">
            <label className="field">Journée<select value={day} onChange={e=>setDay(e.target.value)}>
              {!dates.includes(day) && <option value={day}>{day || 'Choisir une journée'}</option>}
              {dates.map(d=><option key={d} value={d}>{d}{historicalDays.includes(d)?' · Archives':''}</option>)}</select></label>
            <label className="field">Budget total<input type="number" min=".01" step=".01" required value={budget} onChange={e=>setBudget(e.target.value)}/></label>
            <label className="field">Mise minimale<input type="number" min=".01" step=".01" required value={minimum} onChange={e=>setMinimum(e.target.value)}/></label>
            <label className="field">Mise maximale<input type="number" min=".01" step=".01" required value={maximum} onChange={e=>setMaximum(e.target.value)}/></label>
            <label className="field">Mise préférée (facultative)<input type="number" min=".01" step=".01" value={preferred} onChange={e=>setPreferred(e.target.value)}/></label>
            <label className="field">Objectif<select value={objective} onChange={e=>setObjective(e.target.value as DynamicRequest['objective'])}>
              {objectives.map(o=><option key={o}>{o}</option>)}</select></label>
            {objective==='Personnalisé' && <label className="field">Degré de diversification ({risk} %)
              <input type="range" min={0} max={100} value={risk} onChange={e=>setRisk(+e.target.value)}/></label>}
            <label className="field">Mode<select value={mode} onChange={e=>setMode(e.target.value)}><option value="auto">Auto</option><option value="comparison">Comparaison</option></select></label>
          </div>
          <p className="muted">{source.length} matchs renseignés{replay?' · Rejeu historique':''}. En direct, seuls les matchs à venir et horodatés sont éligibles.</p>
          <details><summary>Options de calcul</summary>
            <div className="fields">
              <label className="check"><input type="checkbox" checked={form} onChange={e=>setForm(e.target.checked)}/> Utiliser la forme si sa calibration la valide</label>
              <label className="field">Nombre maximal de recherches<select value={limit} onChange={e=>setLimit(+e.target.value)}>
                {[18,36,72,120].map(n=><option key={n}>{n}</option>)}</select></label>
            </div>
          </details>
          <button type="submit" className="primary" disabled={source.length<2}>Analyser le portefeuille</button>
        </fieldset>
      </form>
      {progress!==undefined && <div className="actions"><progress max={1} value={progress} aria-label="Progression V15"/><button type="button" onClick={cancel}>Annuler</button></div>}
      {error && <p role="alert">{error}</p>}
    </Panel>
    {report && selected && <Panel title={mode==='comparison'?'Configurations comparées':'Recommandation V15'}>
      <p>{report.day} · Budget {money(report.request.budget)} · {report.pool.length} matchs admissibles · {report.screened} couples présélectionnés · {report.searched} essais
        {report.limited && ' · Recherche arrêtée à la limite de calcul'}{report.failures>0 && ' · '+report.failures+' essais non admissibles'}</p>
      {mode==='comparison' && <label className="field">Configuration à examiner<select value={choice} onChange={e=>setChoice(+e.target.value)}>
        {report.candidates.map((r,i)=><option key={i} value={i}>{r.configuration.modelId} · {r.configuration.matchCount} × {r.configuration.ticketCount}</option>)}</select></label>}
      <DynamicCandidateDetails candidate={selected} report={report}/>
      <details><summary>Modifier avant génération</summary><div className="fields">
        <label className="field">Modèle<select value={override?.model ?? selected.configuration.modelId} onChange={e=>setOverride({...override,model:e.target.value as DynamicModel})}>
          {dynamicModels.map(m=><option key={m}>{m}</option>)}</select></label>
        <label className="field">Matchs par ticket<select value={override?.length ?? selected.configuration.matchCount} onChange={e=>setOverride({...override,length:+e.target.value})}>
          {dynamicLengths.filter(n=>n<=report.pool.length).map(n=><option key={n}>{n}</option>)}</select></label>
        <label className="field">Tickets<input type="number" min={1} max={20} value={override?.count ?? selected.configuration.ticketCount}
          onChange={e=>setOverride({...override,count:+e.target.value})}/></label>
        <button type="button" onClick={()=>run({model:override?.model ?? selected.configuration.modelId,length:override?.length ?? selected.configuration.matchCount,
          count:override?.count ?? selected.configuration.ticketCount})}>Recalculer cette configuration</button>
      </div></details>
      <button type="button" className="primary" onClick={()=>save(report,selected)}>Enregistrer et ouvrir les tickets</button>
    </Panel>}
  </>
}

function DynamicCandidateDetails({candidate,report}:{candidate:DynamicCandidate;report:DynamicRecommendation}) {
  const {configuration:c,forecast:f,history:h,tickets}=candidate
  const metrics=gapCoverage(tickets,dynamicSettings(c.matchCount,c.ticketCount))
  const selected=new Map(metrics.rows.map(r=>[r.match.id,r]))
  const alternatives=report.candidates.filter(r=>r!==candidate)
  const next=alternatives[0]
  return <>
    <p><strong>{c.modelId}</strong>{c.modelId!==candidate.effectiveModel && ' · '+candidate.effectiveModel} · {c.matchCount} matchs × {c.ticketCount} tickets · {money(c.stakePerTicket)} par ticket · Engagé {money(c.totalStake)} · Restant {money(candidate.remaining)}</p>
    <p>Confiance {c.confidenceLevel.toLowerCase()} · {h.days} journées comparables
      {h.days>0 && ' · Un parfait observé '+pct(h.perfect)+' · 90 %+ '+pct(h.high)+' · 80 %+ '+pct(h.near)}
      {h.days<2 && ' · Historique insuffisant pour établir un avantage de ce modèle.'}</p>
    <div className="fields">
      <div><strong>Parfait</strong><p>{interval(f.perfect,f.intervals[0])}</p></div>
      <div><strong>90 % ou plus</strong><p>{interval(f.high,f.intervals[1])}</p></div>
      <div><strong>80 % ou plus</strong><p>{interval(f.near,f.intervals[2])}</p></div>
      <div><strong>Parfait moyen par ticket</strong><p>{pct(f.individual)}</p></div>
      <div><strong>Hits attendus par ticket</strong><p>{fmt(f.expected,2)} / {c.matchCount}</p></div>
    </div>
    <p className="muted">{f.iterations} tirages sous hypothèse d’indépendance entre matchs. Les intervalles à 95 % mesurent l’erreur de simulation, hors erreur de calibration. Une seule issue par match est tirée pour tous les tickets.</p>
    <p>{c.objective} · {c.matchSelectionStrategy} · {c.scenarioAllocation} · Couverture {pct(f.coverage)} · Concentration {pct(f.concentration)} · Tickets effectifs {fmt(f.effective,2)}.</p>
    <p>Le classement tient compte du parfait, des seuils proches, de la couverture, du risque partagé et des configurations historiques de même longueur et même nombre de tickets. {candidate.remaining>0 && 'Le budget restant demeure disponible.'}</p>
    <ul>
      <li>Modèle {c.modelId} avec {h.days} journée(s) comparables{h.days>0 && ', '+pct(h.perfect)+' de journées avec un parfait'}.</li>
      <li>La longueur de {c.matchCount} matchs obtient {pct(f.perfect)} de parfait estimé
        {next && ' face à '+pct(next.forecast.perfect)+' pour '+next.configuration.matchCount+' matchs dans la configuration voisine'}.</li>
      <li>{c.ticketCount} tickets distincts, soit {fmt(f.effective,2)} tickets effectifs selon la couverture et {pct(f.similarity)} de similarité entre les sélections.</li>
    </ul>
    <h3>Configurations proches</h3>
    {alternatives.length?<div className="scroll"><table><thead><tr><th>Modèle</th><th>Matchs × tickets</th><th>Parfait estimé</th><th>Couverture</th><th>Engagé</th><th>Restant</th></tr></thead>
      <tbody>{alternatives.map((r,i)=><tr key={i}><td>{r.configuration.modelId}</td><td>{r.configuration.matchCount} × {r.configuration.ticketCount}</td>
        <td>{pct(r.forecast.perfect)}</td><td>{pct(r.forecast.coverage)}</td><td>{money(r.configuration.totalStake)}</td><td>{money(r.remaining)}</td></tr>)}</tbody></table></div>:<p>Une configuration admissible retenue dans cette recherche.</p>}
    <details open><summary>Matchs retenus et couverture</summary>
      <div className="scroll"><table><thead><tr><th>Match</th><th>Profil</th><th>Marchés répartis</th><th>Raison et masse de couverture</th><th>Criticité</th><th>Apport marginal maximal</th></tr></thead>
      <tbody>{report.analysis.filter(r=>selected.has(r.match.id)).map(r=>{
        const row=selected.get(r.match.id)!
        const useful=row.ranked.filter((_,i)=>row.hitCounts[i]>0)
        const own=tickets.flatMap(t=>t.picks.filter(p=>p.match.id===r.match.id))
        const gain=Math.max(0,...own.map(p=>marginalCoverage(p,own.filter(q=>q!==p),row.probability)))
        return <tr key={r.match.id}><th>{r.match.home} – {r.match.away}</th><td>{r.kind}</td>
          <td>{markets.filter(m=>row.counts[m]).map(m=>m+' × '+row.counts[m]).join(' · ')}</td>
          <td>{c.matchSelectionStrategy} · Qualité {pct(r.quality)} · {useful.join(' / ')} · {pct(useful.reduce((p,o)=>p+row.probability[o],0))}</td>
          <td>{pct(row.criticality)}</td><td>{pct(gain)}</td></tr>
      })}</tbody></table></div>
    </details>
    <details><summary>Tous les matchs analysés ({report.analysis.length})</summary>
      <div className="scroll"><table><thead><tr><th>Match</th><th>Profil</th><th>Favori / autre</th><th>Incertitude</th><th>Marge</th><th>1 / X / 2</th><th>1X / X2 / 12</th><th>Cotes présentes</th><th>Poids forme</th></tr></thead>
      <tbody>{report.analysis.map(r=>{
        const a=analyze(r.match)
        return <tr key={r.match.id}><th>{r.match.home} – {r.match.away}</th><td>{r.kind}</td><td>{r.favorite} / {r.alternative}</td>
          <td>{pct(r.entropy)}</td><td>{pct(r.overround)}</td>
          <td>{markets.slice(0,3).map(m=>pct(a.probability[m])).join(' / ')}</td>
          <td>{markets.slice(3).map(m=>pct(a.probability[m])).join(' / ')}</td>
          <td>{markets.filter(m=>r.match.odds[m]!==undefined).map(m=>m+' '+fmt(r.match.odds[m]!)).join(' · ')}</td>
          <td>{pct(r.formWeight)}</td></tr>
      })}</tbody></table></div></details>
    <h3>Tickets proposés</h3>
    <div className="scroll"><table><thead><tr><th>Ticket</th><th>Sélections</th><th>Cote</th><th>Gain brut si gagnant</th><th>Net du portefeuille si seul gagnant</th></tr></thead>
      <tbody>{tickets.map((t,i)=>{
        const price=ticketStats(t)
        return <tr key={i}><th>{i+1}</th><td>{t.picks.map(p=><p key={p.match.id}>{p.match.home} – {p.match.away} <Badge market={p.market}/> {fmt(p.odds)}</p>)}</td>
          <td>{fmt(price.odds)}</td><td>{money(price.gross)}</td><td>{money(price.gross-c.totalStake)}</td></tr>
      })}</tbody></table></div>
  </>
}
