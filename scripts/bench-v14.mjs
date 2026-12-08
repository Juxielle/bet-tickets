import { writeFile } from 'node:fs/promises'
import { createServer } from 'vite'
const server=await createServer({server:{middlewareMode:true,ws:false},appType:'custom'})
try {
  const {historicalMatches}=await server.ssrLoadModule('/src/historical.ts')
  const {benchmarkPerfectGap}=await server.ssrLoadModule('/src/perfectGapBenchmark.ts')
  const counts=process.argv[3]?.split(',').map(Number)
  const only=process.argv[4] ? new Set(process.argv[4].split(',')) : undefined
  const result=benchmarkPerfectGap(historicalMatches,undefined,undefined,p=>console.error(Math.round(100*p)+'%'),counts,only)
  if(process.argv[2]) await writeFile(process.argv[2],JSON.stringify(result))
  console.table(result.summary.filter(r=>r.period==='Test' && r.size===10 && r.count===4).map(r=>({
    model:r.model,days:r.dates,perfect:r.thresholds[0].observed,best:r.best
  })))
} finally {
  await server.close()
}
