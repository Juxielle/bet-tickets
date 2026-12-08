import {writeFile} from 'node:fs/promises'
import {createServer} from 'vite'
const server=await createServer({server:{middlewareMode:true,ws:false},appType:'custom'})
try {
  const {historicalMatches}=await server.ssrLoadModule('/src/historical.ts')
  const {regressionBenchmark}=await server.ssrLoadModule('/src/regressionAudit.ts')
  const report=regressionBenchmark(historicalMatches,p=>console.error(Math.round(100*p)+'%'))
  if(process.argv[2]) await writeFile(process.argv[2],JSON.stringify(report))
  console.table(report.summary.filter(r=>r.period==='Test' && r.size===5 && r.group==='Versions'))
} finally {
  await server.close()
}
