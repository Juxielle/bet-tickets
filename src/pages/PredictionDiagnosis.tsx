import { lazy, Suspense, useMemo, useState } from 'react'
import { auditPredictions, calibrationRecords, type Origin } from '../predictionAudit'
import { calibrationStudy } from '../calibrationStudy'
import { fmt,pct,stamp } from '../io'
import { useLab } from '../store'
import { markets } from '../types'
import { covers } from '../simulation'
import { Badge, Empty, Panel, Stat } from '../ui'
import { Activity, Check, CircleHelp, X } from 'lucide-react'

const CalibrationChart=lazy(()=>import('../CalibrationChart'))
const origins=['Tous','Rejeu de cotes archivées','Avant-match horodaté','Analyse après match','Horodatage non vérifiable'] as const
type Band={key:string;n:number;predicted:number;observed:number}
const delta=(actual:number,forecast:number)=>fmt((actual-forecast)*100,1)+' pts'
function Bands({title,rows}:{title:string;rows:Band[]}) {
  return <Panel title={title}>{rows.length ? <div className="scroll"><table><thead><tr><th>Groupe</th><th>Effectif</th><th>Attendu</th><th>Observé</th><th>Écart</th></tr></thead>
  <tbody>{rows.map(r=><tr key={r.key}><th scope="row">{r.key}</th><td>{r.n}</td><td>{pct(r.predicted)}</td><td>{pct(r.observed)}</td><td>{delta(r.observed,r.predicted)}</td></tr>)}</tbody></table></div> : <Empty>Aucune prévision comparable.</Empty>}</Panel>
}
export function PredictionDiagnosis() {
  const {runs,observed}=useLab()
  const [origin,setOrigin]=useState<Origin|'Tous'>('Rejeu de cotes archivées')
  const [filter,setFilter]=useState('')
  const [opened,setOpened]=useState<number>()
  const [limit,setLimit]=useState(20)
  const [curve,setCurve]=useState('Marché')
  const [scope,setScope]=useState<'all'|'baseline'|'tickets'>('all')
  const audit=useMemo(()=>auditPredictions(runs,observed,origin,scope),[runs,observed,origin,scope])
  const study=useMemo(()=>calibrationStudy(calibrationRecords(runs,observed)),[runs,observed])
  const misses=audit.misses.filter(row=>[row.match.home,row.match.away,row.match.league,...row.flags].join(' ').toLocaleLowerCase('fr').includes(filter.toLocaleLowerCase('fr').trim()))
    .sort((a,b)=>b.match.date.localeCompare(a.match.date))
  const correct=audit.evaluated.length-audit.misses.length
  const hardest=useMemo(()=>{
    const groups=new Map<string,{label:string;misses:number;total:number}>()
    for(const row of audit.evaluated) {
      const g=groups.get(row.match.id) ?? {label:row.match.home+' – '+row.match.away,misses:0,total:0}
      g.misses+=Number(!row.correct);g.total++;groups.set(row.match.id,g)
    }
    return [...groups.values()].filter(g=>g.misses).sort((a,b)=>b.misses-a.misses || b.misses/b.total-a.misses/a.total).slice(0,8)
  },[audit])
  return <>
    <Panel title="Provenance des prévisions">
      <label className="field">Périmètre<select value={origin} onChange={e=>{setOrigin(e.target.value as typeof origin);setOpened(undefined);setLimit(20)}}>
        {origins.map(o=><option key={o}>{o}</option>)}
      </select></label>
      <label className="field">Source des sélections<select value={scope} onChange={e=>{setScope(e.target.value as typeof scope);setOpened(undefined);setLimit(20)}}>
        <option value="all">Référence et tickets</option><option value="baseline">Référence 1X2 seule</option><option value="tickets">Tickets enregistrés seuls</option></select></label>
      <p>Le rejeu inclut une sélection de référence par match, le favori 1X2 de clôture. Les prévisions identiques sont dédupliquées. Un match peut compter plusieurs prévisions lorsque le marché ou les cotes diffèrent.</p>
    </Panel>
    <div className="stats">
      <Stat label="Matchs évalués" value={audit.uniqueMatches} icon={<Activity size={18}/>}/>
      <Stat label="Prévisions correctes" value={correct} icon={<Check size={18}/>}/>
      <Stat label="Prévisions incorrectes" value={audit.misses.length} icon={<X size={18}/>}/>
      <Stat label="Taux observé" value={audit.evaluated.length?pct(correct/audit.evaluated.length):'—'} icon={<CircleHelp size={18}/>}/>
    </div>
    <div className="two-col">
      <Panel title="Répartition des erreurs"><p className="muted">Une erreur peut avoir plusieurs étiquettes. « Classification à revoir » signale un favori très marqué non confirmé par le résultat.</p>
        <ul>{audit.categories.map(row=><li key={row.name}>{row.name} · {row.count}</li>)}</ul>
      </Panel>
      <Panel title="Matchs à examiner"><ul>{hardest.map(m=><li key={m.label}>{m.label} · {m.misses}/{m.total} prévisions incorrectes</li>)}</ul>{!hardest.length && <Empty>Aucune erreur à examiner ici.</Empty>}</Panel>
      <Bands title="Favoris, nuls et outsiders · données admissibles" rows={audit.marketSignals}/>
      <Bands title="Performance par marché sélectionné" rows={audit.markets}/>
      <Bands title="Performance par niveau de confiance" rows={audit.confidence}/>
      <Bands title="Performance par profil de match" rows={audit.profiles}/>
      <Bands title="Performance par tranche de probabilité" rows={audit.bins}/>
      <Bands title="Performance par niveau de cote" rows={audit.prices}/>
      <Bands title="Évolution chronologique" rows={audit.dates}/>
      <Bands title="Contrefactuel sur les erreurs · marchés cotés" rows={audit.counterfactual}/>
    </div>
    <Panel title="Interpréter les écarts">
      <p>{audit.alternativeUsed} prévisions ont retenu le deuxième scénario 1X2 sur {audit.evaluated.length}. Les volumes par marché montrent l’exposition. Les écarts ne suffisent pas à conclure à un excès de doubles chances, à un rejet prématuré des alternatives ou à un effet du niveau de cote. Le contrefactuel porte uniquement sur les erreurs déjà observées.</p>
    </Panel>
    <Panel title="Erreurs par contexte">
      <p className="muted">Les écarts sont descriptifs. Les intervalles exploratoires rééchantillonnent les dates pour les groupes ayant au moins 50 observations datées et huit journées. Les groupes se recoupent et les comparaisons multiples demandent une validation indépendante.</p>
      <details><summary>Comparer les contextes</summary><div className="scroll"><table><thead><tr><th>Contexte</th><th>Observations</th><th>Dates</th><th>Observé − attendu</th><th>IC exploratoire</th></tr></thead><tbody>
        {audit.contexts.map(row=><tr key={row.label}><td>{row.label}</td><td>{row.n}</td><td>{row.days}</td><td>{delta(row.residual,0)}</td>
        <td>{row.interval ? row.interval.map(n=>delta(n,0)).join(' à ') : 'Échantillon insuffisant'}</td></tr>)}
      </tbody></table></div></details>
    </Panel>
    <Panel title="Calibration sur la période de test">
      {'reason' in study ? <Empty>{study.reason}</Empty> : <>
        <p>Entraînement {study.train} matchs jusqu’au {study.trainThrough} · Validation {study.validation} jusqu’au {study.validationThrough} · Test {study.test} à partir du {study.testFrom} sur {study.testDays} journée(s).</p>
        <p>{study.recommended ? 'Candidat à une validation prospective supplémentaire : '+study.chosen+'. Les probabilités de production restent celles du marché.' :
          study.enough ? 'Le candidat choisi en validation ne satisfait pas le critère de gain sur les deux scores. Les probabilités de marché restent la référence.' :
          'Échantillon insuffisant pour recommander une correction. Les probabilités de marché restent utilisées.'}</p>
        <div className="scroll"><table><thead><tr><th>Modèle</th><th>Log loss validation</th><th>Brier test</th><th>Log loss test</th><th>IC 95 % écart de Brier / log loss</th></tr></thead><tbody>
          {study.scores.map(s=><tr key={s.method}><th scope="row">{s.method}</th><td>{fmt(s.validation,4)}</td><td>{fmt(s.brier,4)}</td><td>{fmt(s.logLoss,4)}</td><td>
            {s.intervals?.brier && s.intervals.logLoss ? [s.intervals.brier,s.intervals.logLoss].map(i=>i.map(n=>fmt(n,4)).join(' à ')).join(' / ') : '—'}
          </td></tr>)}
        </tbody></table></div>
        <label className="field">Courbe affichée<select value={curve} onChange={e=>setCurve(e.target.value)}>{study.scores.map(s=><option key={s.method}>{s.method}</option>)}</select></label>
        {study.scores.filter(s=>s.method===curve).map(s=><div key={s.method}>
          <Suspense fallback={<p role="status">Chargement de la courbe…</p>}><CalibrationChart bins={s.bins}/></Suspense>
          <div className="scroll"><table><thead><tr><th>Tranche</th><th>Effectif</th><th>Prévision moyenne</th><th>Fréquence observée</th></tr></thead><tbody>
            {s.bins.map(b=><tr key={b.i}><td>{b.i*10}–{(b.i+1)*10} %</td><td>{b.n}</td><td>{pct(b.predicted)}</td><td>{pct(b.observed)}</td></tr>)}
          </tbody></table></div>
        </div>)}
      </>}
    </Panel>
    <Panel title="Consulter les erreurs">
      <label className="field">Filtrer les erreurs<input type="search" placeholder="Équipe, compétition ou type d’erreur" value={filter} onChange={e=>{setFilter(e.target.value);setOpened(undefined);setLimit(20)}}/></label>
      <p>{misses.length} erreur(s)</p>
      {misses.slice(0,limit).map((r,i)=><section key={i} className="ticket-settings">
        <button aria-expanded={opened===i} onClick={()=>setOpened(opened===i?undefined:i)}>{r.match.home} – {r.match.away} · {r.market} → {r.result}</button>
        {opened===i && <>
          <p>{r.match.league || 'Compétition inconnue'} · {r.match.date || 'Date inconnue'} · {r.profile} · {r.origin}{r.at ? ' · enregistré le '+stamp(r.at) : ''}</p>
          <p>Principal <Badge market={r.main}/> · Alternatif <Badge market={r.alternative}/> · Sélection <Badge market={r.market}/> · Résultat <Badge market={r.result}/></p>
          <p>Confiance {pct(r.confidence)} · Risque {pct(r.risk)} · Écart observé − prévu {delta(0,r.probability[r.market])}</p>
          <p>Issue réelle au rang {r.actualRank} du 1X2 · Écart principal–alternatif {delta(r.gap,0)} · Couvertures cotées {r.availableCover.join(", ") || "—"}</p>
          <p>{r.flags.join(' · ')}. Un résultat isolé peut refléter l’incertitude du match. Une erreur répétée dans un groupe peut justifier un contrôle de calibration.</p>
          <div className="scroll"><table><thead><tr><th>Marché</th><th>Cote initiale</th><th>Probabilité</th><th>Issue couverte</th></tr></thead><tbody>
            {markets.map(key=><tr key={key}><td><Badge market={key}/></td><td>{r.match.odds[key]===undefined?'—':fmt(r.match.odds[key]!)}</td><td>{pct(r.probability[key])}</td><td>{covers(key,r.result)?'Oui':'Non'}</td></tr>)}
          </tbody></table></div>
          <p>{r.covering.length ? 'Doubles chances cotées qui auraient couvert cette issue : '+r.covering.join(', ')+'.' : 'Aucune autre double chance cotée ne couvre cette issue dans les données initiales.'}</p>
        </>}
      </section>)}
      {limit<misses.length && <button onClick={()=>setLimit(limit+20)}>Afficher 20 erreurs de plus</button>}
    </Panel>
  </>
}
