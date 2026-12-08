import {writeFile} from 'node:fs/promises'
import {createServer} from 'vite'
const server=await createServer({server:{middlewareMode:true,ws:false},appType:'custom'})
try {
  const {benchmarkExactValidation}=await server.ssrLoadModule('/src/exactHitValidation.ts')
  const {historicalMatches}=await server.ssrLoadModule('/src/historical.ts')
  const report=benchmarkExactValidation(historicalMatches,p=>process.stderr.write(' '+Math.round(p*100)+'%'))
  console.error()
  console.table(report.summary.filter(r=>r.period==='Test').map(r=>({
    tickets:r.count,stress:r.stress,arm:r.arm,windows:r.windows,
    observed:r.thresholds.map(t=>(t.observed.value*100).toFixed(1)).join('/'),
    model:r.thresholds.map(t=>(t.model*100).toFixed(2)).join('/'),
    max:r.meanMax.toFixed(2),swaps:r.swaps,
  })))
  for(const row of report.folds.filter(r=>r.error)) console.error(row.date,row.count,row.offset,row.error)
  if(process.argv[2]) await writeFile(process.argv[2],JSON.stringify(report,null,2))
} finally {await server.close()}
