import {writeFile} from 'node:fs/promises'
import {createServer} from 'vite'
const server=await createServer({server:{middlewareMode:true,ws:false},appType:'custom'})
try {
  const {benchmarkV11}=await server.ssrLoadModule('/src/sizeAdaptiveBenchmark.ts')
  const {historicalMatches}=await server.ssrLoadModule('/src/historical.ts')
  const report=benchmarkV11(historicalMatches,p=>process.stderr.write(' '+Math.round(p*100)+'%'))
  console.error()
  console.table(report.summary.filter(r=>r.period==='Test').map(r=>({
    size:r.size,label:r.label,dates:r.windows,winners:r.thresholds[0].tickets,
    observations:r.thresholds.map(t=>Math.round((t.observed??0)*100)).join('/'),
    model:r.thresholds.map(t=>((t.modeled??0)*100).toFixed(1)).join('/'),
    average:r.mean.toFixed(2),best:r.best,near:r.almost,accuracy:(r.accuracy*100).toFixed(1),
  })))
  for(const f of report.folds.filter(f=>f.error)) console.error(f.date,f.size,f.error)
  if(process.argv[2]) await writeFile(process.argv[2],JSON.stringify(report,null,2))
} finally {await server.close()}
