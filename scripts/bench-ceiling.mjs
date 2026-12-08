import {writeFile} from 'node:fs/promises'
import {createServer} from 'vite'

const server = await createServer({server:{middlewareMode:true,ws:false},appType:'custom'})
try {
  const {historicalMatches} = await server.ssrLoadModule('/src/historical.ts')
  const {benchmarkCeiling} = await server.ssrLoadModule('/src/ceilingBenchmark.ts')
  const report = benchmarkCeiling(historicalMatches)
  console.log('Sélection en validation',report.chosen)
  console.table(report.summary.filter(r => r.n).map(({dates,...r}) => ({...r,dates:dates.length,thresholds:r.thresholds.join('/')})))
  if (process.argv[2]) await writeFile(process.argv[2],JSON.stringify(report,null,2))
} finally {await server.close()}
