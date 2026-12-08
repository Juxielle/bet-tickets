import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

const colors=['#8a98a9','#f0b85a','#72b3ff','#50d4ac']
export default function BuilderCurve({data,labels}:{data:Record<string,number|null>[];labels:string[]}) {
  return <div className="chart" aria-label="Courbe de performance par taille de ticket">
    <ResponsiveContainer width="100%" height={285}>
      <LineChart data={data}>
        <CartesianGrid stroke="#334155" strokeDasharray="4 4"/>
        <XAxis dataKey="size" stroke="#94a3b8" label={{value:'Matchs par ticket',position:'insideBottom',offset:-4}}/>
        <YAxis domain={[0,100]} tickFormatter={n=>n+' %'} stroke="#94a3b8"/>
        <Tooltip formatter={(value:number)=>value.toLocaleString('fr-FR',{maximumFractionDigits:2})+' %'}/>
        <Legend/>
        {labels.map((label,i)=><Line key={label} dataKey={label} type="linear" stroke={colors[i]} strokeWidth={2}/>)}
      </LineChart>
    </ResponsiveContainer>
  </div>
}
