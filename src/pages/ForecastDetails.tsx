import { analyze } from '../calculations'
import { predictionLabels, type createHybridContext } from '../hybridForecast'
import { fmt, pct } from '../io'
import { doubles, singles, type Match } from '../types'

export function ForecastDetails({match,details}:{match:Match;details:ReturnType<ReturnType<typeof createHybridContext>>}) {
  const {stats,snapshot,calibration}=details
  const adjusted=analyze({...match,forecast:snapshot}).probability
  const market=analyze(match,undefined,false).probability
  return <section>
    <h3>V10.1 · {predictionLabels[snapshot.mode]}</h3>
    <p>Fiabilité {pct(snapshot.reliability)} · Poids forme {pct(snapshot.weight)} · {snapshot.reason}</p>
    {calibration && <p>Calibration · {calibration.train} exemples d’entraînement, {calibration.validation} en validation à partir du {calibration.validationDay}.</p>}
    {stats && <div className="scroll"><table><thead><tr><th>Équipe</th><th>Forme</th><th>Attaque</th><th>Défense</th><th>Domicile / extérieur</th><th>Régularité</th><th>Scores disponibles</th></tr></thead>
      <tbody>{[stats.home,stats.away].map((s,i)=><tr key={i}><th>{i?match.away:match.home}</th>
        {[s.overall,s.attack,s.defense,s.homeAway,s.regularity].map((n,j)=><td key={j}>{pct(n)}</td>)}<td>{s.scored}/{s.matches}</td></tr>)}</tbody>
    </table><p>Écart domicile − extérieur {fmt(stats.gap*100,1)} pts · Équilibre {pct(stats.balance)} · Signal de nul {pct(stats.drawRisk)} · Incertitude des données {pct(stats.uncertainty)}.</p></div>}
    <div className="scroll"><table><thead><tr><th>Marché</th><th>Cote publiée</th><th>P initiale</th><th>P ajustée</th><th>Écart</th></tr></thead><tbody>
      {[...singles,...doubles].map(key=><tr key={key}><th>{key}</th><td>{match.odds[key] ?? '—'}</td><td>{pct(market[key])}</td>
        <td>{pct(adjusted[key])}</td><td>{fmt((adjusted[key]-market[key])*100,2)} pts</td></tr>)}
    </tbody></table></div>
  </section>
}
