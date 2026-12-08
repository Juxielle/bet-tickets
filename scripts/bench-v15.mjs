import {writeFile} from 'node:fs/promises'
import {createServer} from 'vite'
const server=await createServer({server:{middlewareMode:true,ws:false},appType:'custom'})
try {
  const {historicalMatches}=await server.ssrLoadModule('/src/historical.ts')
  const {benchmarkDynamic}=await server.ssrLoadModule('/src/dynamicBenchmark.ts')
  const report=benchmarkDynamic(historicalMatches,p=>console.error(Math.round(100*p)+'%'))
  if(process.argv[2]) await writeFile(process.argv[2],JSON.stringify(report,null,2))
  if(process.argv[3]) await writeFile(process.argv[3],JSON.stringify(report.historical))
  if(process.argv[4]) {
    const {historical,...results}=report
    await writeFile(process.argv[4],JSON.stringify(results))
  }
  console.table(report.automatic.filter(r=>report.testDays.includes(r.day)).map(({score,...r})=>({...r,best:score?.best})))
} finally { await server.close() }
