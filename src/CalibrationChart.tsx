import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { pct } from './io'
export default function CalibrationChart({bins}:{bins:{predicted:number;observed:number;n:number}[]}) {
  return <div className="chart" role="img" aria-label="Courbe de calibration. Axe horizontal : probabilité estimée. Axe vertical : fréquence observée.">
    <ResponsiveContainer width="100%" height="100%"><LineChart data={bins.map(b=>({...b,ideal:b.predicted}))}>
      <CartesianGrid stroke="#253246" strokeDasharray="4 4"/>
      <XAxis type="number" dataKey="predicted" domain={[0,1]} tickFormatter={n=>pct(n)} stroke="#a4b0c4"/>
      <YAxis type="number" domain={[0,1]} tickFormatter={n=>pct(n)} width={65} stroke="#a4b0c4"/>
      <Tooltip formatter={value=>pct(Number(value))} labelFormatter={value=>pct(Number(value))}
        contentStyle={{background:'#141f30',border:'1px solid #253246'}}/>
      <Line dataKey="ideal" name="Calibration idéale" type="linear" stroke="#77899e" strokeDasharray="5 5" dot={false}/>
      <Line dataKey="observed" name="Fréquence observée" type="linear" stroke="#50e6a1" strokeWidth={2} isAnimationActive={false}/>
    </LineChart></ResponsiveContainer>
  </div>
}
