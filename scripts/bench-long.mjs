import { createServer } from 'vite'
const server=await createServer({server:{middlewareMode:true,ws:false},appType:'custom'})
try {
  const [{optimize},{defaults},{historicalMatches},{chronologicalLengths},{simulate}]=await Promise.all(
    ['/src/optimizer.ts','/src/types.ts','/src/historical.ts','/src/longBenchmark.ts','/src/simulation.ts'].map(path=>server.ssrLoadModule(path)))
  const matches=Array.from({length:60},(_,i)=>({
    id:'bench-'+i,sport:'Football',country:'',league:'Ligue '+i%4,date:'',category:'Seniors',
    home:'Domicile '+i,away:'Extérieur '+i,
    odds:{'1':1.35+i%9*.08,X:4+i%5*.25,'2':6+i%8*.4,'1X':1.12+i%4*.02}
  }))
  const config={...defaults,count:3,overlap:100,exposure:3,seed:129,simulations:5000,timeBudget:15000}
  const rows=[]
  let last
  for(const fixed of [10,20,30,40,50]){
    const settings={...config,fixed}
    optimize(matches,settings)
    const samples=[]
    for(let i=0;i<3;i++) {
      global.gc?.()
      const before=process.memoryUsage().heapUsed
      last=optimize(matches,settings)
      samples.push({elapsed:last.elapsed,heap:(process.memoryUsage().heapUsed-before)/1048576})
    }
    samples.sort((a,b)=>a.elapsed-b.elapsed)
    const sample=samples[1]
    rows.push({fixed,algorithm:last.algorithm,ms:Math.round(sample.elapsed),evaluated:last.evaluated,
      generated:last.search?.generated,peakStates:last.search?.peakStates,heapDeltaMiB:Number(sample.heap.toFixed(2))})
  }
  console.table(rows)
  const simulationStart=performance.now()
  const [sim]=simulate([last.tickets],{iterations:config.simulations,seed:129})
  console.log('Simulation de 3 × 50 :',Math.round(performance.now()-simulationStart),'ms ;',config.simulations,'tirages ; intervalle',sim.anyInterval)
  const history=chronologicalLengths(historicalMatches,config,()=>{})
  console.table(history.map(row=>({period:row.date,size:row.size,algorithm:row.algorithm,
    won:row.result?.won,n:row.result?.settled,correct:row.result ? Number(row.result.average.toFixed(2)) : undefined,error:row.error})))
} finally {await server.close()}
