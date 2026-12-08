import {createServer} from 'vite'
const server=await createServer({server:{middlewareMode:true,ws:false},appType:'custom'})
try {
  const {optimize}=await server.ssrLoadModule('/src/optimizer.ts')
  const {defaults}=await server.ssrLoadModule('/src/types.ts')
  const {historicalMatches}=await server.ssrLoadModule('/src/historical.ts')
  const {benchmarkPivots}=await server.ssrLoadModule('/src/pivotBenchmark.ts')
  const matches=Array.from({length:68},(_,i)=>{
    const [home,draw]=[[.66,.20],[.52,.29],[.36,.34]][i%3]
    return {id:'v4-'+i,sport:'Football',country:'',league:'Ligue '+i%4,category:'Seniors',date:'',
      home:'Domicile '+i,away:'Extérieur '+i,odds:{'1':1/home,X:1/draw,'2':1/(1-home-draw),'1X':1.3}}
  })
  const measures=[]
  for(const [fixed,count] of [[10,2],[20,4],[30,10],[40,10],[50,20]]){
    const config={...defaults,pivotAware:true,adaptiveMode:3,fixed,count,overlap:100,exposure:0,
      computeLevel:0,seed:31,evaluationBudget:600000,timeBudget:16000,simulations:1000}
    optimize(matches,config)
    const measured=Array.from({length:3},()=>{
      global.gc?.()
      const start=process.memoryUsage().heapUsed
      const result=optimize(matches,config)
      return {result,heap:(process.memoryUsage().heapUsed-start)/1048576}
    }).sort((a,b)=>a.result.elapsed-b.result.elapsed)[1]
    measures.push({fixed,count,ms:Math.round(measured.result.elapsed),states:measured.result.search?.peakStates,
      evaluated:measured.result.evaluated,heapMiB:Number(measured.heap.toFixed(2))})
  }
  console.table(measures)
  const report=benchmarkPivots(historicalMatches,defaults)
  console.table(report.summary.map(({size,label,days,result,base})=>({size,label,days,
    mean:result?.average.toFixed(3),delta:result&&base?(result.average-base.average).toFixed(3):undefined,
    max:result?.max,n:result?.tickets,full:result?.thresholds.at(-1)?.count,
    pivotCoverage:result?.pivotCoverage?.toFixed(3),failure:result?.failure.toFixed(3)})))
} finally {await server.close()}
