import { writeFile } from 'node:fs/promises'
import { createServer } from 'vite'
const server=await createServer({server:{middlewareMode:true,ws:false},appType:'custom'})
try {
  const {benchmarkHybrid}=await server.ssrLoadModule('/src/hybridBenchmark.ts')
  const {historicalMatches}=await server.ssrLoadModule('/src/historical.ts')
  const report=benchmarkHybrid(historicalMatches)
  console.table(report.summary.map(({calibration,...row})=>row))
  console.table(report.folds.flatMap(f=>f.rows.map(r=>({date:f.date,mode:r.mode,active:r.predictions.filter(p=>p.weight>0).length,hits:r.counts.join('/'),error:r.error}))))
  if(process.argv[2]) await writeFile(process.argv[2],JSON.stringify(report,null,2))
} finally {await server.close()}
