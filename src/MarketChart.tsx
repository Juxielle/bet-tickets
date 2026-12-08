import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { marketColors } from './ui'
import type { Market } from './types'

export default function MarketChart({data}:{data:{market:Market;total:number}[]}) {
  return <div className="chart" role="img" aria-label={'Répartition des marchés. '+data.map(s=>s.market+' : '+s.total).join(', ')}>
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data}>
        <CartesianGrid stroke="#253246" vertical={false}/>
        <XAxis dataKey="market" stroke="#a4b0c4"/>
        <YAxis allowDecimals={false} stroke="#a4b0c4" width={30}/>
        <Tooltip cursor={{fill:'#202e40'}} contentStyle={{background:'#141f30',border:'1px solid #253246',borderRadius:8}}/>
        <Bar dataKey="total" name="Sélections" radius={[4,4,0,0]}>{data.map(row=><Cell key={row.market} fill={marketColors[row.market]}/>)}</Bar>
      </BarChart>
    </ResponsiveContainer>
  </div>
}
