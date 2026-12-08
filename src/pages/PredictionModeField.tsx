import { predictionLabels } from '../hybridForecast'
import { predictionModes, type PredictionMode } from '../types'

export function PredictionModeField({mode,onChange}:{mode:PredictionMode;onChange:(mode:PredictionMode)=>void}) {
  return <label className="field">Modèle de prédiction<select value={mode} onChange={e=>onChange(e.target.value as PredictionMode)}>
    {predictionModes.map(key=><option key={key} value={key}>{predictionLabels[key]}{key==='market'?'':' · expérimental'}</option>)}
  </select></label>
}
