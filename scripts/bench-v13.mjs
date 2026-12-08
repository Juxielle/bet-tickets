import { writeFile } from 'node:fs/promises'
import { createServer } from 'vite'
const server=await createServer({server:{middlewareMode:true,ws:false},appType:'custom'})
try {
  const {historicalMatches}=await server.ssrLoadModule('/src/historical.ts')
  const {benchmarkSelection}=await server.ssrLoadModule('/src/selectionBenchmark.ts')
  let lastProgress=-1
  const report=benchmarkSelection(historicalMatches,value=>{
    const progress=Math.floor(value*10)*10
    if(progress!==lastProgress) process.stderr.write(' '+progress+'%')
    lastProgress=progress
  })
  console.error()
  console.table(report.summary.filter(r=>r.period==='Test'&&r.count===4&&r.group==='Stratégies').map(r=>({
    size:r.size,label:r.label,dates:r.dates,best:r.best,expected:r.expected.toFixed(2),
    observed:r.thresholds.map(t=>Math.round(t.observed*100)).join('/'),stability:r.stability?.toFixed(3),
  })))
  if(process.argv[2]) await writeFile(process.argv[2],JSON.stringify(report))
} finally {await server.close()}
