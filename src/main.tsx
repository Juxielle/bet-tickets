import type { FormFixture } from './temporalForm'
import { AdaptiveSettings } from './AdaptiveSettings'
import { lazy, Suspense, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { Activity, BarChart3, CircleHelp, Clock3, Database, FlaskConical, Gauge, LayoutDashboard, ListPlus, Plus, Ticket as TicketIcon, WandSparkles, X } from 'lucide-react'

import { analyze, ticketStats } from './calculations'
import { fmt, pct, stamp } from './io'
import { demo, useLab } from './store'
import { markets, type Match } from './types'
import { methods } from './strategies'
import { Badge, Empty, Panel, Stat } from './ui'
import { HistoricalExamples } from './HistoricalExamples'
import { Matches } from './pages/Matches'
import { Analysis } from './pages/Analysis'
import { Generator } from './pages/Generator'
import { Results, History } from './pages/Results'
import { Lab } from './pages/Lab'
import { PredictionDiagnosis } from './pages/PredictionDiagnosis'
import { Backtest } from './pages/Backtest'
import './style.css'
const DynamicGenerator = lazy(() => import('./pages/DynamicGenerator').then(m=>({default:m.DynamicGenerator})))
const MarketChart = lazy(() => import('./MarketChart'))
const pages = [
  {key:'dashboard',label:'Tableau de bord',icon:LayoutDashboard,description:'Suivez vos rencontres et vos dernières générations.'},
  {key:'matches',label:'Matchs',icon:ListPlus,description:'Saisissez, importez et gérez les cotes de vos rencontres.'},
  {key:'analysis',label:'Analyse des cotes',icon:BarChart3,description:'Les probabilités issues des cotes sont des estimations du marché.'},
  {key:'generator',label:'Générateur',icon:WandSparkles,description:'Configurez la méthode et les contraintes de votre portefeuille.'},
  {key:'v15',label:'V15 - Optimisation automatique',icon:WandSparkles,description:'Choisissez une journée et un budget pour comparer les portefeuilles.'},
  {key:'results',label:'Résultats',icon:TicketIcon,description:'Examinez, ajustez et comparez vos tickets.'},
  {key:'lab',label:'Simulation et méthodes',icon:FlaskConical,description:'Simulez les résultats possibles et comparez les méthodes sur les mêmes matchs.'},
  {key:'diagnostic',label:'Diagnostic des erreurs',icon:Activity,description:'Comparez les prévisions et les résultats par marché, confiance et période.'},
  {key:'backtest',label:'Backtesting',icon:Gauge,description:'Évaluez les résultats observés et la calibration sur des périodes distinctes.'},
  {key:'history',label:'Historique',icon:Clock3,description:'Retrouvez et comparez vos générations sauvegardées.'},
] as const
type Page = typeof pages[number]['key']
function Dashboard({go}:{go:(page:Page)=>void}) {
  const {matches,runs,setMatches,setActive}=useLab()
  const latest=runs[0]
  const tickets=runs.flatMap(r=>r.tickets)
  const analyses=matches.map(match=>analyze(match))
  const sample=markets.map(m=>({market:m,total:latest?.tickets.flatMap(t=>t.picks).filter(p=>p.market===m).length ?? 0}))
  return <>
    <section className="hero">
      <div className="hero-copy"><span className="hero-tag"><FlaskConical size={16}/> Laboratoire de tickets</span>
      <h2>Des cotes aux<br/><em>tickets complémentaires.</em></h2>
      <p>Analysez les probabilités du marché et explorez plusieurs scénarios pour les mêmes rencontres.</p>
      <div className="actions"><button className="primary" onClick={()=>go(matches.length?'generator':'matches')}><WandSparkles size={17}/>{matches.length?'Configurer une génération':'Ajouter des matchs'}</button>
      {matches.length>0 && <button onClick={()=>go('matches')}><Clock3 size={16}/> Matchs du jour</button>}
      {!matches.some(m=>demo.some(d=>d.id===m.id)) && <button onClick={()=>setMatches([...matches,...demo])}><Database size={16}/> Charger les matchs fictifs</button>}</div></div>
      <div className="hero-art" aria-hidden="true"><div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="orbit orbit-three"/><div className="hero-icon"><FlaskConical size={78} strokeWidth={1.25}/></div><span className="art-market one">1</span><span className="art-market two">X2</span><span className="art-market three">12</span></div>
    </section>
    <div className="stats">
      <Stat label="Matchs saisis" value={matches.length} icon={<ListPlus size={19}/>}/>
      <Stat label="Tickets enregistrés" value={tickets.length} icon={<TicketIcon size={19}/>}/>
      <Stat label="Marge moyenne" value={matches.length?pct(analyses.reduce((sum,a)=>sum+a.margin,0)/matches.length):'—'} icon={<Activity size={19}/>}/>
      <Stat label="Générations" value={runs.length} icon={<Clock3 size={19}/>}/>
    </div>
    <div className="dashboard-grid">
      <Panel title="Rencontres récentes" action={<button onClick={()=>go('matches')}>Tous les matchs</button>}>
        {matches.length ? <div className="scroll"><table><thead><tr><th>Rencontre</th><th>Favori</th><th>Probabilité</th></tr></thead><tbody>{matches.slice(-5).reverse().map(m=>{
          const a=analyze(m)
          return <tr key={m.id}><td><strong>{m.home} – {m.away}</strong><small>{m.league||m.sport}</small></td><td><Badge market={a.favorite}/></td><td>{pct(a.probability[a.favorite])}</td></tr>
        })}</tbody></table></div> : <Empty><ListPlus size={30}/><strong>Aucun match saisi</strong><span>Ajoutez vos rencontres ou chargez les données fictives.</span></Empty>}
      </Panel>
      <Panel title="Dernière génération" action={<span className="stat-icon"><BarChart3 size={17}/></span>}>
        {latest?.tickets.length ? <><p className="muted">{methods[latest.config.method]} · {stamp(latest.date)} · Cote moyenne {fmt(latest.tickets.reduce((sum,t)=>sum+ticketStats(t).odds,0)/latest.tickets.length)}</p>
          <Suspense fallback={<div className="chart" role="status">Chargement du graphique…</div>}><MarketChart data={sample}/></Suspense>
          <button onClick={()=>{setActive(latest.id);go('results')}}>Ouvrir les résultats</button></>
          : <Empty><Gauge size={31}/><strong>Aucune génération</strong><span>La répartition de vos sélections apparaîtra ici.</span></Empty>}
      </Panel>
    </div>
  </>
}
function App() {
  const [page,setPage]=useState<Page>(()=>window.location.hash==='#v15'?'v15':'dashboard')
  const [dailyMatches,setDailyMatches]=useState<Match[]>()
  const [analysisFixtures,setAnalysisFixtures]=useState<FormFixture[]>()
  const [selectedDay,setSelectedDay]=useState('')
  const [feedback,setFeedback]=useState<{text:string;error:boolean}>()
  useEffect(()=>{
    const openV15=()=>{if(window.location.hash==='#v15') {setPage('v15');setFeedback(undefined);window.scrollTo(0,0)}}
    window.addEventListener('hashchange',openV15)
    return ()=>window.removeEventListener('hashchange',openV15)
  },[])
  const go=(key:Page,keepDayPool=false)=>{
    if(!keepDayPool) setDailyMatches(undefined)
    if(key==='v15') window.history.replaceState(null,'','#v15')
    else if(window.location.hash==='#v15') window.history.replaceState(null,'',window.location.pathname+window.location.search)
    setPage(key);setFeedback(undefined);window.scrollTo(0,0)
  }
  const notice=(text:string,error=false)=>setFeedback({text,error})
  const current=pages.find(entry=>entry.key===page)!
  return <div className="shell">
    <aside className="sidebar"><button className="brand" onClick={()=>go('dashboard')}><span><FlaskConical size={23}/></span><div>BET TICKET <em>LAB</em><small>Analyse de cotes</small></div></button>
      <nav aria-label="Navigation principale">{pages.map(({key,label,icon:Icon})=><button key={key} className={page===key?'nav-current':''} aria-current={page===key?'page':undefined} onClick={()=>go(key)}><Icon size={19}/><span>{label}</span></button>)}</nav>
      <div className="local"><Database size={17}/><span>Stockage local<small>Données dans ce navigateur</small></span></div>
    </aside>
    <div className="workspace"><header className="top"><span><Activity size={17}/> Espace de travail</span><button className="top-action" onClick={()=>go('matches')}><Plus size={16}/> Ajouter un match</button></header>
      <main><div className="heading"><h1>{current.label}</h1><p>{current.description}</p></div>
      {feedback && <div className={feedback.error?'alert toast':'info toast'} role={feedback.error?'alert':'status'}>{feedback.text}<button className="icon" aria-label="Fermer le message" onClick={()=>setFeedback(undefined)}><X size={16}/></button></div>}
      {page==='dashboard' && <><Dashboard go={go}/><AdaptiveSettings open={()=>go('generator')}/><HistoricalExamples openResults={()=>go('results')} notice={notice}/></>}
      {page==='matches' && <Matches notice={notice} selectedDay={selectedDay} onDay={setSelectedDay}
        onGenerate={(matches,day)=>{go('generator');setSelectedDay(day);setDailyMatches(matches)}}
        onAnalyze={(matches,day)=>{go('analysis');setSelectedDay(day);setAnalysisFixtures(matches)}}/>}
      {page==='analysis' && <Analysis day={selectedDay} onDay={setSelectedDay} fixtures={analysisFixtures}/>}
      {(page==='generator' || page==='v15') && <>
        <div className="actions" role="group" aria-label="Mode du générateur">
          <button type="button" aria-pressed={page==='generator'} onClick={()=>go('generator',true)}>Ancien générateur</button>
          <button type="button" aria-pressed={page==='v15'} onClick={()=>go('v15',true)}>V15 · Optimisation automatique</button>
        </div>
        {page==='v15'?<Suspense fallback={<p role="status">Chargement V15…</p>}>
          <DynamicGenerator dailyMatches={dailyMatches} selectedDay={selectedDay} done={()=>go('results')} notice={notice}/>
        </Suspense>:<Generator key={dailyMatches?'daily':'saved'} dailyMatches={dailyMatches} selectedDay={selectedDay} onDay={setSelectedDay} done={()=>go('results')} notice={notice}/>}
      </>}
      {page==='results' && <Results notice={notice} openBacktest={()=>go('backtest')}/>}
      {page==='lab' && <Lab open={()=>go('results')}/>}
      {page==='diagnostic' && <PredictionDiagnosis/>}
      {page==='backtest' && <Backtest/>}
      {page==='history' && <History open={()=>go('results')}/>}
      <footer><CircleHelp size={16}/> Les cotes reflètent des estimations de marché. Un gain potentiel reste incertain.</footer>
      </main>
    </div>
  </div>
}
createRoot(document.getElementById('root')!).render(<App/>)
