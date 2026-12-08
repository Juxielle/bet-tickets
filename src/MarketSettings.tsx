import { allowedMarket,marketBit,marketObjectives } from './multiMarket'
import { useLab } from './store'
import { defaults, markets } from './types'
import { Panel } from './ui'

export function MarketSettings() {
  const {config,setConfig}=useLab()
  return <Panel title="Marchés autorisés">
    <div className="actions">
      <label className="check"><input type="checkbox" checked={config.multiMarket} onChange={e=>setConfig({...config,multiMarket:e.target.checked,double:e.target.checked || config.double,
        favorites:e.target.checked && config.favorites===defaults.favorites ? 0 : config.favorites})}/>
        Optimiseur Multi-Market V6</label>
      <button type="button" aria-pressed={!config.marketMask && config.double} onClick={()=>setConfig({...config,marketMask:0,double:true})}>Automatique</button>
    </div>
    <div className="fields archive-actions">
      {markets.map(m=><label className="check" key={m}><input type="checkbox" checked={allowedMarket(m,config) && (m.length===1 || config.double)}
        disabled={config.marketMask===marketBit(m) && (m.length===1 || config.double)}
        onChange={e=>{
          const mask=(config.marketMask || 63)&(config.double ? 63 : 7), bit=marketBit(m)
          setConfig({...config,marketMask:e.target.checked ? mask|bit : mask&~bit,double:config.double || (m.length>1 && e.target.checked)})
        }}/>{m}</label>)}
    </div>
    {config.multiMarket && <div className="fields"><div className="field">
      <label htmlFor="market-objective">Objectif Multi-Market</label><select id="market-objective" value={config.marketObjective} onChange={e=>setConfig({...config,marketObjective:+e.target.value})}>
        {marketObjectives.map((label,i)=><option key={label} value={i}>{label}</option>)}
      </select>
    </div></div>}
    <p className="muted">Seuls les marchés cotés et compatibles avec les contraintes sont utilisables. Les plafonds de doubles chances et de scénarios restent applicables.</p>
  </Panel>
}
