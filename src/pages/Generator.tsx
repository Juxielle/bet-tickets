import { effectiveGenerationConfig } from '../generationSettings'
import { selectionModes, selectionSizes, selectionCounts } from '../matchSelection'
import { lastMileModes } from '../portfolioLastMile'
import { builderModes } from '../longTicketBuilder'
import { v11Modes } from '../sizeAdaptive'
import { historicalMatches } from '../historical'
import { historicalFormRecords } from '../temporalForm'
import { PredictionModeField } from './PredictionModeField'
import { matchDay } from '../temporalForm'
import type { MarketForce } from '../marketTrace'
import { markets, type Market, type Match } from '../types'
import { MarketSettings } from '../MarketSettings'
import { calibrationRecords } from '../predictionAudit'
import { AdaptiveSettings } from '../AdaptiveSettings'
import { useEffect, useRef, useState } from 'react'
import { Play, WandSparkles } from 'lucide-react'
import { message, fmt, pct } from '../io'
import { useLab } from '../store'
import { computeLevels, goals, groupings } from '../beam'
import { algorithms } from '../optimizer'
import { profiles } from '../scoring'
import { methods } from '../strategies'
import { analyze, distance, ticketStats } from '../calculations'
import type { Config, ReplayInput, Run, Ticket } from '../types'
import { Panel } from '../ui'
import type { Job, Reply } from '../worker'
type NumberKey = { [K in keyof Config]-?: Config[K] extends number ? K : never }[keyof Config]
const basic: [NumberKey,string][] = [['count','Nombre de tickets'],['min','Minimum de matchs'],['max','Maximum de matchs'],['fixed','Taille fixe (0 = plage)'],['stake','Mise par ticket (facultative)'],['seed','Graine']]
const constraints: [NumberKey,string][] = [['pivots','Nombre de pivots'],['pivotPercent','Part de pivots (%)'],['overlap','Matchs communs au maximum (%)'],['overlapCount','Matchs communs au maximum (nombre, 0 = libre)'],['exposure','Expositions par match (0 = libre)'],['alternatives','Maximum d’alternatives'],['favorites','Minimum de favoris'],['draws','Maximum de nuls'],['drawProbability','Probabilité minimale du nul (%)'],['minOdds','Cote minimale (0 = libre)'],['maxOdds','Cote maximale (0 = libre)'],['medium','Seuil confiance moyenne (%)'],['high','Seuil confiance élevée (%)'],['minSelectionProbability','Probabilité minimale par sélection (%)'],['maxOutsiders','Maximum d’outsiders'],['maxDoubles','Doubles chances maximum (%)'],['maxScenarioExposure','Exposition par sélection (0 = libre)'],['budget','Budget total (0 = libre)']]
const weights: [NumberKey,string][] = [['marketProbabilityWeight','V6 · probabilité'],['marketPriceWeight','V6 · prix'],['marketCoverageWeight','V6 · couverture'],
['marketRiskWeight','V6 · risque'],['marketConfidenceWeight','V6 · confiance'],['marketGapWeight','V6 · écart de prix'],
['marketSharedRisk','V6 · co-défaillance'],['marketProtection','V6 · protection'],['protectionCost','V6 · coût relatif de la protection'],['marketStableBonus','V6 · ancrage du favori stable'],['pivotWeight','Intensité des pivots'],['pivotStableBonus','Bonus des stables'],['pivotTrapPenalty','Pénalité des pièges'],['pivotPlausibility','Issue plausible (%)'],['pivotStableProbability','Stable · probabilité minimale (%)'],['pivotStableGap','Stable · écart minimal (%)'],['pivotTrapProbability','Piège · plafond du favori (%)'],['pivotTrapGap','Piège · écart maximal (%)'],
['pivotWeightProbability','PivotScore · plausibilité'],['pivotWeightGap','PivotScore · séparation'],['pivotWeightUncertainty','PivotScore · incertitude'],['pivotWeightRisk','PivotScore · risque'],['pivotWeightExposure','PivotScore · exposition'],['pivotWeightDiversity','PivotScore · diversité'],['pivotWeightCover','PivotScore · couverture'],['pivotWeightImpact','PivotScore · impact'],['qualityMargin','Qualité · marge'],['qualityGap','Qualité · séparation'],['qualityStability','Qualité · stabilité'],['qualityAgreement','Qualité · cohérence double chance'],['qualityCertainty','Qualité · concentration'],['qualityHistory','Qualité · historique comparable'],['qualityStress','Stress relatif (%)'],['qualityA','Seuil de classe A (%)'],['qualityB','Seuil de classe B (%)'],['adaptiveQuality','Poids de qualité du portefeuille'],['adaptiveFailure','Pénalité des échecs partagés'],['adaptiveWeak','Pénalité des sélections fragiles'],['pivotCoverage','Cible de couverture des pivots (%)'],['riskFloor','Seuil de fragilité (%)'],['probability','Probabilité'],['variation','Diversification'],['coverage','Couverture'],['shared','Chevauchement'],['repetition','Exposition'],['payout','Rendement théorique'],['riskPenalty','Pénalité de risque'],['marketQuality','Qualité du prix'],['marketConfidence','Confiance du marché'],['oddsTarget','Objectif de cote'],['oddsPenalty','Pénalité d’écart de cote'],['violationPenalty','Pénalité de violation'],['strongFavorite','Favori très marqué (%)'],['evenGap','Écart très équilibré (%)'],['moderateGap','Écart relativement équilibré (%)'],['uncertaintyThreshold','Seuil forte incertitude (%)'],['simulations','Nombre de simulations'],['beamWidth','Largeur du Beam (0 = automatique)'],['beamDepth','Profondeur maximale'],['beamFinals','Finalistes retenus'],['evaluationBudget','Budget d’évaluations (0 = automatique)'],['timeBudget','Durée de recherche en ms (0 = automatique)'],['beamDiversity','Diversité du Beam'],['localIterations','Itérations locales (0 = automatique)']]
export function Generator({done,notice,dailyMatches,selectedDay,onDay}:{done:()=>void;notice:(text:string,error?:boolean)=>void;dailyMatches?:Match[];selectedDay?:string;onDay:(day:string)=>void}) {
  const {matches:savedMatches,config:storedConfig,setConfig:saveConfig,addRun,runs,observed}=useLab()
  const [dailyConfig,setDailyConfig]=useState(() => ({
    ...storedConfig, fixed:Math.min(50,dailyMatches?.length ?? 1,storedConfig.fixed || storedConfig.max),
  }))
  const matches=dailyMatches ?? (selectedDay ? savedMatches.filter(m=>matchDay(m)===selectedDay) : savedMatches)
  const config=dailyMatches ? dailyConfig : storedConfig
  const [shareV13,setShareV13]=useState(false)
  const setConfig=dailyMatches ? setDailyConfig : saveConfig
  const worker=useRef<Worker>()
  useEffect(()=>()=>worker.current?.terminate(),[])
  const [busy,setBusy]=useState(false)
  const [simulations,setSimulations]=useState<{config:Config;tickets:Ticket[];optimization?:Run['optimization'];replay:ReplayInput}[]>([])
  const [failure,setFailure]=useState('')
  const [debug,setDebug]=useState(false)
  const [matchId,setMatchId]=useState('')
  const [forcedMarket,setForcedMarket]=useState<Market>('1X')
  function run(simulate:boolean,force?:MarketForce) {
    if(worker.current) return
    setFailure('')
    if(dailyMatches && (!Number.isInteger(config.fixed) || config.fixed<1 || config.fixed>Math.min(50,matches.length))) {
      setFailure('Choisissez entre 1 et '+Math.min(50,matches.length)+' matchs par ticket.')
      return
    }
    setBusy(true)
    try {
      const current=new Worker(new URL('../worker.ts',import.meta.url),{type:'module'})
      worker.current=current
      const effective=effectiveGenerationConfig(config,shareV13 && !force)
      const configurations=simulate ? [1,2,3].map(diversity=>({...effective,diversity})) : [effective]
      const eligible=dailyMatches ? matches.filter(m=>Date.parse(m.date)>Date.now()) : matches
      const finish=(reply:Reply)=>{
        current.terminate();worker.current=undefined;setBusy(false)
        if('error' in reply) {setFailure(reply.error);return}
        const replay={pool:eligible,selectedDay,forced:force}
        const runs=reply.tickets.map((tickets,i)=>({tickets,config:configurations[i],optimization:reply.optimization?.[i],replay}))
        if(simulate) setSimulations(runs)
        else {
          try {
            addRun(runs[0].tickets,effective,reply.optimization?.[0],selectedDay,replay)
            done()
          } catch(error) {
            if(useLab.getState().runs[0]?.tickets===runs[0].tickets) {
              done()
              notice('Tickets disponibles pour cette session. Le navigateur a refusé leur enregistrement local.',true)
            } else setFailure(message(error))
          }
        }
      }
      current.onmessage=(event:MessageEvent<Reply>)=>finish(event.data)
      current.onerror=()=>finish({error:'Le moteur de génération a rencontré une erreur.'})
      if (dailyMatches && eligible.length<effective.fixed) {
        finish({error:'Il reste seulement '+eligible.length+' match(s) à venir avec des cotes 1X2.'})
        return
      }
      const job:Job={matches:eligible,configurations,selectedDay,formRecords:config.predictionMode!=='market' ? historicalFormRecords(historicalMatches,observed) : undefined,debug:debug || force ? {enabled:true,force} : undefined,records:config.matchSelection===6 || config.sizeAdaptive || config.predictionMode!=='market' || config.adaptiveMode && config.qualityHistory ? calibrationRecords(runs,observed) : undefined}
      current.postMessage(job)
    } catch(error) {worker.current?.terminate();worker.current=undefined;setBusy(false);setFailure(message(error))}
  }
  const fields=(list:typeof basic)=>list.map(([key,label])=><label className="field" key={key}>{label}<input type="number" lang="fr" min="0" max={key==="count" ? 30 : ["min","max","fixed"].includes(key) ? 50 : undefined} list={key==="fixed" ? "long-ticket-sizes" : undefined} step="any" value={config[key]} onChange={e=>setConfig({...config,[key]:Number(e.target.value)})}/></label>)
  const needsSharedMatches=config.count>1 && (config.overlap<100 ||
    (config.overlapCount>0 && config.overlapCount<(config.fixed || config.max)) || (config.exposure>0 && config.exposure<config.count))
  const selectionField=<><label className="field">V13 · Match Selection Engine
    <select value={config.matchSelection} onChange={e=>{
      const matchSelection=Number(e.target.value)
      setShareV13(false)
      setConfig({...config,matchSelection})
    }}>{selectionModes.map((label,i)=><option key={label} value={i}>{label}{i?' · expérimental':''}</option>)}</select>
  </label>{!!config.matchSelection && <>
    <div><small>Matchs par ticket</small><div className="actions">{selectionSizes.map(fixed=><button type="button" key={fixed} aria-pressed={(config.fixed || config.max)===fixed} onClick={()=>setConfig({...config,fixed})}>{fixed}</button>)}</div></div>
    <div><small>Nombre de tickets</small><div className="actions">{selectionCounts.map(count=><button type="button" key={count} aria-pressed={config.count===count} onClick={()=>setConfig({...config,count})}>{count}</button>)}</div></div>
    {needsSharedMatches && <div><button type="button" aria-pressed={shareV13} onClick={()=>setShareV13(!shareV13)}>Autoriser les mêmes matchs sur tous les tickets V13</button></div>}
  </>}</>
  const lastMileField=<label className="field">V12.1 · Last Mile / Portfolio Optimizer
    <select disabled={!!config.matchSelection} value={config.lastMile} onChange={e=>{
      const lastMile=Number(e.target.value)
      setConfig({...config,lastMile})
    }}>{lastMileModes.map((label,i)=><option key={label} value={i}>{label}{i?' · expérimental':''}</option>)}</select>
  </label>
  const builderField=<label className="field">V12 · Long Ticket Builder<select disabled={!!(config.lastMile || config.matchSelection)} value={config.longBuilder} onChange={e=>{
    const longBuilder=Number(e.target.value)
    setConfig({...config,longBuilder})
  }}>{builderModes.map((label,i)=><option key={label} value={i}>{label}</option>)}</select></label>
  const adaptiveField=<label className="field">V11 · Optimisation adaptative<select disabled={!!(config.longBuilder || config.lastMile || config.matchSelection)} value={config.sizeAdaptive}
    onChange={e=>{const sizeAdaptive=Number(e.target.value);setConfig({...config,sizeAdaptive})}}>
    {v11Modes.map((label,i)=><option key={label} value={i}>{label}{i?' · expérimental':''}</option>)}
  </select></label>
  const generateLabel='Générer les '+config.count+' tickets'
  const difficulty=(config.fixed || config.max)
  if (dailyMatches) return <Panel title="Générer les tickets du jour">
    <p>{matches.length} matchs à venir avec des cotes 1X2. Seules les doubles chances réellement renseignées sont utilisables.</p>
    <form noValidate onSubmit={e=>{e.preventDefault();run(false)}}>
      <div className="fields">
        {selectionField}{lastMileField}{builderField}
        {adaptiveField}
        <label className="field">Matchs par ticket<input type="number" min={1} max={Math.min(50,matches.length)} required value={config.fixed || ''} onChange={e=>setConfig({...config,fixed:+e.target.value})}/></label>
        <label className="field">Nombre de tickets<input type="number" min={1} max={30} required value={config.count || ''} onChange={e=>setConfig({...config,count:+e.target.value})}/></label>
        <label className="field">Mise par ticket<input type="number" min={0} step="0.01" value={config.stake} onChange={e=>setConfig({...config,stake:+e.target.value})}/></label>
        <PredictionModeField mode={config.predictionMode} onChange={predictionMode=>setConfig({...config,predictionMode})}/>
        <label className="field">Méthode<select disabled={!config.lastMile && (config.longBuilder===4 || (!config.longBuilder && config.sizeAdaptive===1))} value={config.method} onChange={e=>setConfig({...config,method:+e.target.value})}>
          {methods.slice(1).map((method,i)=><option key={method} value={i+1}>{method}</option>)}
        </select></label>
      </div>
      <button className="primary" disabled={busy || !matches.length}><WandSparkles size={17}/> {busy?'Génération en cours…':generateLabel}</button>
      {failure && <p role="alert" className="alert">{failure}</p>}
    </form>
  </Panel>
  return <>
    <label className="field">Limiter la génération à une journée<input type="date" value={selectedDay ?? ''} onChange={e=>onDay(e.target.value)}/></label>
    {selectionField}{lastMileField}{builderField}
    {adaptiveField}
    <PredictionModeField mode={config.predictionMode} onChange={predictionMode=>setConfig({...config,predictionMode})}/>
    <datalist id="long-ticket-sizes">{[10,15,20,25,30,35,40,45,50].map(size=><option key={size} value={size}/>)}</datalist>
    <AdaptiveSettings/>
    <MarketSettings/>
    <Panel title="Paramètres de génération" action={<span className="pill">{matches.length} matchs disponibles</span>}>
      <fieldset disabled={busy}>
        <div className="fields"><label className="field">Niveau de calcul<select value={config.computeLevel} onChange={e=>setConfig({...config,computeLevel:+e.target.value})}>{computeLevels.map((name,i)=><option key={name} value={i}>{name}</option>)}</select></label><label className="field">Objectif<select value={config.goal} onChange={e=>setConfig({...config,goal:+e.target.value})}>{goals.map((name,i)=><option key={name} value={i}>{name}</option>)}</select></label><label className="field">Méthode<select disabled={!config.lastMile && (config.longBuilder===4 || (!config.longBuilder && config.sizeAdaptive===1))} value={config.method} onChange={e=>setConfig({...config,method:+e.target.value})}>{methods.slice(1).map((m,i)=><option key={m} value={i+1}>{m}{i===15?' · recommandée':''}</option>)}</select></label>
        <label className="field">Diversification<select value={config.diversity} onChange={e=>setConfig({...config,diversity:+e.target.value})}><option value={1}>Faible</option><option value={2}>Moyenne</option><option value={3}>Élevée</option></select></label>{fields(basic)}</div>
        <details><summary>Contraintes et seuils</summary><div className="fields">{fields(constraints)}</div><div className="actions">
          <label className="check"><input type="checkbox" checked={config.outsiders} onChange={e=>setConfig({...config,outsiders:e.target.checked})}/> Autoriser les outsiders</label>
          <label className="check"><input type="checkbox" checked={config.double} onChange={e=>setConfig({...config,double:e.target.checked})}/> Autoriser les doubles chances</label>
        </div></details>
        <details><summary>Mode expert · optimisation et pondérations</summary><div className="fields">
          <label className="field">Algorithme<select value={config.algorithm} onChange={e=>setConfig({...config,algorithm:+e.target.value})}>{algorithms.map((name,i)=><option key={name} value={i}>{name}</option>)}</select></label>
          <label className="field">Regroupement hiérarchique<select value={config.grouping} onChange={e=>setConfig({...config,grouping:+e.target.value})}>{groupings.map((name,i)=><option key={name} value={i}>{name}</option>)}</select></label><label className="field">Profil de notation<select value={config.profile} onChange={e=>setConfig({...config,profile:+e.target.value})}>{profiles.map((name,i)=><option key={name} value={i}>{name}</option>)}</select></label></div><p className="muted">Les pondérations sont des hypothèses de départ. Le profil personnalisé utilise les poids saisis.</p><div className="fields">{fields(weights)}</div></details>
        <div className="actions"><button className="primary" disabled={!matches.length} onClick={()=>run(false)}><WandSparkles size={17}/> {generateLabel}</button><button disabled={!matches.length} onClick={()=>run(true)}><Play size={17}/> Simuler les trois niveaux</button></div>
      </fieldset>
      {busy && <div className="actions"><p role="status">Recherche de combinaisons en cours…</p><button onClick={()=>{worker.current?.terminate();worker.current=undefined;setBusy(false)}}>Annuler</button></div>}
      <details><summary>Diagnostic développeur · doubles chances</summary>
        <fieldset disabled={busy}>
          <label className="check"><input type="checkbox" checked={debug} onChange={e=>setDebug(e.target.checked)}/> Enregistrer la trace des marchés dans les résultats</label>
          <div className="fields archive-actions">
            <div className="field"><label htmlFor="force-match">Match du test forcé</label><select id="force-match" value={matchId} onChange={e=>setMatchId(e.target.value)}>
              <option value="">Choisir une rencontre</option>{matches.map(m=><option key={m.id} value={m.id}>{m.home} – {m.away}</option>)}
            </select></div>
            <div className="field"><label htmlFor="force-market">Marché du test forcé</label><select id="force-market" value={forcedMarket} onChange={e=>setForcedMarket(e.target.value as Market)}>
              {markets.map(m=><option key={m}>{m}</option>)}
            </select></div>
          </div>
          <button type="button" disabled={!matches.some(m=>m.id===matchId)} onClick={()=>run(false,{matchId,market:forcedMarket})}>Lancer le test forcé</button>
          <p className="muted">Verrouille le marché dans le premier ticket de la nouvelle génération. Les cotes et contraintes continuent de s’appliquer.</p>
        </fieldset>
      </details>
      {failure && <p className="alert" role="alert">{failure}</p>}
    </Panel>
    <Panel title="Diagnostic de recherche">
      <p>{difficulty} matchs au maximum par ticket sur {matches.length} disponibles · {difficulty<=10 ? 'Recherche courte' : difficulty<=20 ? 'Beam Search adaptatif en mode automatique' : 'Recherche hiérarchique en mode automatique'}.</p>
      {(config.fixed || config.min)>matches.length && <p className="alert">Le nombre de matchs disponibles est inférieur à la taille minimale.</p>}
      {difficulty>=20 && <p className="muted">Chaque sélection supplémentaire multiplie la probabilité intégrale par une valeur inférieure à 1. Une taille imposée peut nécessiter des sélections fragiles.</p>}
      {!!matches.length && <details><summary>Matchs les plus difficiles</summary>
        <ul>{matches.map(match=>({match,a:analyze(match,config)})).sort((x,y)=>y.a.risk-x.a.risk).slice(0,5).map(({match,a})=><li key={match.id}>
          {match.home} – {match.away} · {a.profile} · risque {pct(a.risk)} · alternative {a.alternative}
          {a.protectedMarket && match.odds[a.protectedMarket] && config.double ? ' · couverture '+a.protectedMarket : ''}
          {a.risk>.55 ? ' · à écarter si la taille du ticket le permet' : ''}
        </li>)}</ul>
      </details>}
    </Panel>
    {!!simulations.length && <Panel title="Comparaison des simulations"><div className="scroll"><table><thead><tr><th>Niveau de diversification</th><th>Tickets</th><th>Cote moyenne</th><th>Distance moyenne</th><th>Actions</th></tr></thead><tbody>
      {simulations.map(({config:c,tickets,optimization,replay})=>{
        const distances=tickets.flatMap((t,i)=>tickets.slice(i+1).map(q=>distance(t.picks,q.picks)))
        return <tr key={c.diversity}><td>{['','Faible','Moyenne','Élevée'][c.diversity]}</td><td>{tickets.length}</td><td>{fmt(tickets.reduce((s,t)=>s+ticketStats(t).odds,0)/tickets.length)}</td><td>{distances.length?pct(distances.reduce((a,b)=>a+b,0)/distances.length):'—'}</td><td><button disabled={busy} onClick={()=>{addRun(tickets,c,optimization,selectedDay,replay);done()}}>Conserver</button></td></tr>
      })}</tbody></table></div></Panel>}
  </>
}
