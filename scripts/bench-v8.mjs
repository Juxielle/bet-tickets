import {writeFile} from 'node:fs/promises'
import {createServer} from 'vite'

const server=await createServer({server:{middlewareMode:true,ws:false},appType:'custom'})
try {
  const {benchmarkExactHits}=await server.ssrLoadModule('/src/exactHitBenchmark.ts')
  const {historicalMatches}=await server.ssrLoadModule('/src/historical.ts')
  const report=benchmarkExactHits(historicalMatches)
  console.table(report.summary.filter(r=>r.period==='Test').map(r=>({
    size:r.size,strategy:r.strategy,tickets:r.tickets,perfect:r.perfectTickets,
    modeled:r.thresholds.map(t=>(t.modeled*100).toFixed(3)).join('/'),
    observed:r.thresholds.map(t=>Math.round(t.observed*100)).join('/'),
    expectedMax:r.expectedMax.toFixed(3),observedMax:r.meanMax,swaps:r.swaps,
  })))
  if(process.argv[2]) await writeFile(process.argv[2],JSON.stringify(report,null,2))
} finally {await server.close()}
