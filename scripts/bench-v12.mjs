import {writeFile} from 'node:fs/promises'
import {createServer} from 'vite'
const server=await createServer({server:{middlewareMode:true,ws:false},appType:'custom'})
try {
  const {historicalMatches}=await server.ssrLoadModule('/src/historical.ts')
  const {benchmarkBuilder}=await server.ssrLoadModule('/src/longTicketBenchmark.ts')
  const report=benchmarkBuilder(historicalMatches,p=>process.stderr.write(' '+Math.round(p*100)+'%'),process.argv.includes('--last-mile'))
  console.error()
  console.table(report.summary.filter(r=>r.period==='Test').map(r=>({
    size:r.size,arm:r.label,days:r.days,best:r.max,mean:r.mean.toFixed(2),median:r.median,
    observed:r.thresholds.slice(0,3).map(t=>Math.round(t.observed*100)).join('/'),
    modeled:r.thresholds.slice(0,3).map(t=>(t.modeled*100).toFixed(2)).join('/'),
  })))
  for(const f of report.folds) for(const r of f.comparisons) if(r.error) console.error(f.date,f.size,r.label,r.error)
  if(process.argv[2]) await writeFile(process.argv[2],JSON.stringify(report,null,2))
} finally {await server.close()}
