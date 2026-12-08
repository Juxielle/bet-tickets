import {createServer} from 'vite'
const server=await createServer({server:{middlewareMode:true,ws:false},appType:'custom'})
try {
  const {optimize}=await server.ssrLoadModule('/src/optimizer.ts')
  const {defaults}=await server.ssrLoadModule('/src/types.ts')
  const {historicalMatches}=await server.ssrLoadModule('/src/historical.ts')
  const {walkForward}=await server.ssrLoadModule('/src/walkForward.ts')
  const matches=Array.from({length:60},(_,i)=>({
    id:'v3-'+i,sport:'Football',country:'France',league:'Ligue '+i%4,category:'Seniors',date:'',
    home:'Domicile '+i,away:'Extérieur '+i,odds:{'1':1.42+i%9*.09,X:3.8+i%5*.2,'2':6+i%8*.35,'1X':1.14+i%4*.02}
  }))
  const rows=[]
  for(const fixed of [10,20,30,40,50]){
    const config={...defaults,adaptiveMode:3,fixed,count:3,overlap:100,exposure:3,seed:29,simulations:1000}
    optimize(matches,config)
    const samples=Array.from({length:3},()=>optimize(matches,config)).sort((a,b)=>a.elapsed-b.elapsed)
    const result=samples[1]
    rows.push({fixed,ms:Math.round(result.elapsed),algorithm:result.algorithm,evaluated:result.evaluated,peakStates:result.search?.peakStates})
  }
  console.table(rows)
  console.log(JSON.stringify(walkForward(historicalMatches).summary,null,2))
} finally {await server.close()}
