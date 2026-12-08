import {createServer} from 'vite'
const server=await createServer({server:{middlewareMode:true,ws:false},appType:'custom'})
try {
  const {optimize}=await server.ssrLoadModule('/src/optimizer.ts')
  const {defaults,markets}=await server.ssrLoadModule('/src/types.ts')
  const rows=[]
  const matches=Array.from({length:62},(_,i)=>{
    const p=.36+i%6*.025,x=.24+i%3*.025
    return {id:'dc-'+i,sport:'Football',country:'',league:'Synthétique',category:'Seniors',date:'',home:'A'+i,away:'B'+i,
      odds:{'1':1/p,X:1/x,'2':1/(1-p-x),'1X':.97/(p+x),X2:.97/(1-p),'12':.97/(1-x)}}
  })
  for(const fixed of [10,20,30,40,50]) for(const double of [false,true]) {
    const configuration={...defaults,multiMarket:true,marketObjective:2,favorites:0,outsiders:true,overlap:100,count:2,
      fixed,double,computeLevel:0,seed:42,simulations:100,evaluationBudget:200000}
    const {tickets}=optimize(matches,configuration,undefined,undefined,false)
    const picks=tickets.flatMap(t=>t.picks)
    const counts=Object.fromEntries(markets.map(m=>[m,picks.filter(p=>p.market===m).length]))
    rows.push({fixed,mode:double?'Six marchés':'1X2 uniquement',...counts,doubles:counts['1X']+counts.X2+counts['12'],
      expected:Number((picks.reduce((s,p)=>s+p.probability,0)/tickets.length).toFixed(2))})
  }
  console.table(rows)
} finally {await server.close()}
