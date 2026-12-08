import { dynamicEvidence } from './dynamicEvidence'
import { optimizeDynamicPortfolio, type DynamicRecommendation, type DynamicRequest } from './dynamicPortfolio'
import type { HistoricalMatch } from './backtesting'
import type { Match } from './types'

export interface DynamicJob {pool:Match[];request:DynamicRequest;records:HistoricalMatch[];cutoff?:number}
export type DynamicReply={report:DynamicRecommendation}|{progress:number}|{error:string}

self.onmessage=({data}:MessageEvent<DynamicJob>)=>{
  const send=(result:DynamicReply)=>self.postMessage(result)
  try {
    const report=optimizeDynamicPortfolio(data.pool,data.request,dynamicEvidence,data.records,p=>send({progress:p}),data.cutoff)
    send({report})
  } catch(error) {send({error:error instanceof Error?error.message:String(error)})}
}
