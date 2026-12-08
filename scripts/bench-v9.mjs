import { writeFile } from 'node:fs/promises'
import { createServer } from 'vite'
const server=await createServer({server:{middlewareMode:true,ws:false},appType:'custom'})
try {
  const {benchmarkAutopsy}=await server.ssrLoadModule('/src/autopsyBenchmark.ts')
  const {historicalMatches}=await server.ssrLoadModule('/src/historical.ts')
  const report=benchmarkAutopsy(historicalMatches,p=>process.stderr.write(' '+Math.round(p*100)+'%'),process.argv.includes('--diagnostic'))
  console.error()
  console.table(report.summary.filter(r=>r.period==='Test').map(r=>({
    count:r.count,version:r.name,windows:r.windows,
    observed:r.thresholds.map(t=>Math.round(t.observed*100)).join('/'),
    model:r.thresholds.map(t=>(t.model*100).toFixed(2)).join('/'),
    max:r.max,distance:r.meanDistance.toFixed(2),near18:r.near18,accessible20:r.accessible20,perfect:r.perfect,
  })))
  if(process.argv[2] && !process.argv[2].startsWith('--')) await writeFile(process.argv[2],JSON.stringify(report,null,2))
} finally {await server.close()}
