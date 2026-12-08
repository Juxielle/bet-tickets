import { adaptiveModes } from './adaptive'
import { computeLevels } from './beam'
import { useLab } from './store'
import { Panel } from './ui'
import type { Config } from './types'

export function AdaptiveSettings({open}:{open?:()=>void}) {
  const {config,setConfig}=useLab()
  const limits:[keyof Config,string,number,number][]=[
    ['fixed','Longueur du ticket (0 = plage)',0,50],['count','Nombre de tickets',1,30],
    ['beamWidth','Largeur du Beam (0 = automatique)',0,500],['beamDepth','Profondeur de recherche',1,50],
    ['simulations','Nombre de simulations',100,100000],['diversity','Diversification',1,3],
    ['pivotCoverage','Cible de couverture des pivots (%)',0,100],
    ['riskFloor','Seuil de fragilité (%)',0,100],['minSelectionProbability','Probabilité minimale autorisée (%)',0,100],
  ]
  return <Panel title="Optimisation avancée">
    <div className="fields">
      <label className="field">Mode de portefeuille<select value={config.adaptiveMode} onChange={e=>setConfig({...config,adaptiveMode:+e.target.value})}>
        {adaptiveModes.map((mode,index)=><option key={mode} value={index}>{mode}</option>)}
      </select></label>
      <label className="check"><input type="checkbox" checked={config.pivotAware || config.adaptiveMode===4} disabled={config.adaptiveMode===4} onChange={e=>setConfig({...config,pivotAware:e.target.checked})}/> Activer les pivots universels V4</label>
      {open && <>
        <label className="field">Niveau d’exploration<select value={config.computeLevel} onChange={e=>setConfig({...config,computeLevel:+e.target.value})}>
          {computeLevels.map((name,i)=><option key={name} value={i}>{name}</option>)}
        </select></label>
        {limits.map(([key,label,min,max])=><label className="field" key={key}>{label}<input type="number" min={min} max={max} value={String(config[key])}
          onChange={e=>setConfig({...config,[key]:Number(e.target.value)})}/></label>)}
      </>}
    </div>
    <p className="muted">Précision privilégie les bonnes sélections attendues. Couverture privilégie les issues complémentaires des pivots. Équilibre combine les deux. Max Hit privilégie les bonnes sélections attendues et active les pivots V4. Le seuil de fragilité signale des sélections et la probabilité minimale en interdit l’utilisation.</p>
    {open && <button className="primary" onClick={open}>Ouvrir le générateur</button>}
  </Panel>
}
