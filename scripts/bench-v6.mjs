import {createServer} from 'vite'
const server=await createServer({server:{middlewareMode:true,ws:false},appType:'custom'})
try {
  const {benchmarkMarkets}=await server.ssrLoadModule('/src/multiMarketBenchmark.ts')
  const {defaults}=await server.ssrLoadModule('/src/types.ts')
  const {historicalMatches}=await server.ssrLoadModule('/src/historical.ts')
  const {randomSource}=await server.ssrLoadModule('/src/random.ts')
  const random=randomSource(684)
  const synthetic=Array.from({length:64},(_,i)=>{
    const p=.40+(i%7)*.035
    const x=.27+(i%3)*.025
    const result=random()
    const match={id:'fixture-'+i,sport:'Football',league:'Fictif',country:'',category:'Seniors',
      date:(i<32?'2024-02-03':'2024-02-10')+'T15:00',home:'A'+i,away:'B'+i,
      odds:{'1':1/p,X:1/x,'2':1/(1-p-x),'1X':.97/(p+x),X2:.97/(1-p),'12':.97/(1-x)}}
    return {match,result:result<p?'1':result<p+x?'X':'2'}
  })
  for(const [name,data] of [['Archives réelles',historicalMatches],['Contrôle synthétique',synthetic]]) {
    const report=benchmarkMarkets(data,defaults)
    console.log(name+' · cotes double chance présentes sur '+report.doubleQuoted+' matchs')
    console.table(report.summary.filter(row=>row.result).map(({size,label,days,result})=>({
      size,label,days,n:result.totalTickets,mean:result.mean.toFixed(3),expected:result.groups[0].expectedHits.toFixed(3),
      accuracy:result.groups[0].accuracy.toFixed(3),brier:result.groups[0].brier.toFixed(4),
      logLoss:result.groups[0].logLoss.toFixed(4),full:result.full,doublePicks:result.groups[2].n
    })))
  }
} finally {await server.close()}
