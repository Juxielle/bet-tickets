import { regressionBenchmark, type RegressionBenchmark } from './regressionAudit'
import { replayFrozenRegression, type FrozenRegression } from './regressionReplay'
import { benchmarkPerfectGap, type PerfectGapBenchmark } from './perfectGapBenchmark'
import type { GapWeights } from './perfectGap'
import { benchmarkSelection, type SelectionBenchmark } from './selectionBenchmark'
import { benchmarkBuilder, type BuilderBenchmark } from './longTicketBenchmark'
import { benchmarkV11, type V11Benchmark } from './sizeAdaptiveBenchmark'
import { prepareForecasts } from './hybridForecast'
import { benchmarkHybrid, type HybridBenchmark } from './hybridBenchmark'
import { benchmarkAutopsy, type AutopsyBenchmark } from './autopsyBenchmark'
import { benchmarkExactValidation } from './exactHitValidation'
import { benchmarkExactHits } from './exactHitBenchmark'
import { benchmarkCeiling, type CeilingBenchmark } from './ceilingBenchmark'
import { benchmarkMarkets,type MarketBenchmark } from './multiMarketBenchmark'
import { benchmarkPivots,type PivotBenchmark } from './pivotBenchmark'
import { walkForward, type WalkForwardResult } from './walkForward'
import { benchmarkAlgorithms, chronologicalLengths, type AlgorithmBenchmark, type LengthBenchmark } from './longBenchmark'
import type { HistoricalMatch } from './backtesting'
import { optimize, type OptimizationResult } from './optimizer'
import { compete, type CompetitionResult } from './competition'
import { simulate, type SimulationConfig, type SimulationResult } from './simulation'
import type { Config, Match, Ticket } from './types'
type ForecastSources={formRecords?:HistoricalMatch[]; trainingRecords?:HistoricalMatch[]; selectedDay?:string}
export type LabJob = {kind:'regressionAudit';records:HistoricalMatch[]} | {kind:'regressionReplay';input:FrozenRegression} | {kind:'perfectGap';records:HistoricalMatch[];weights:GapWeights;threshold:number} | {kind:'matchSelection';records:HistoricalMatch[]} | {kind:'longBuilder';records:HistoricalMatch[];lastMile?:boolean} | {kind:'sizeAdaptive';records:HistoricalMatch[]} | {kind:'hybrid';records:HistoricalMatch[]} | {kind:'autopsy';records:HistoricalMatch[]} | {kind:'exactValidation';records:HistoricalMatch[]} | {kind:'exactHits';records:HistoricalMatch[]} | {kind:'ceiling';records:HistoricalMatch[]} | {kind:'multiMarket';records:HistoricalMatch[];config:Config} | {kind:'pivots';records:HistoricalMatch[];config:Config} | {kind:'walkForward';records:HistoricalMatch[]} | ({kind:'benchmark';matches:Match[];config:Config;algorithms:number[];records:HistoricalMatch[]} & ForecastSources) |
  {kind:'lengths';records:HistoricalMatch[];config:Config} | ({kind:'optimization';matches:Match[];config:Config} & ForecastSources) | {kind:'simulation';portfolios:Ticket[][];config:SimulationConfig} |
  ({kind:'competition';matches:Match[];config:Config;methods:number[]} & ForecastSources)
export type LabReply = {regressionAudit:RegressionBenchmark} | {regressionReplay:ReturnType<typeof replayFrozenRegression>} | {perfectGap:PerfectGapBenchmark} | {matchSelection:SelectionBenchmark} | {longBuilder:BuilderBenchmark} | {sizeAdaptive:V11Benchmark} | {hybrid:HybridBenchmark} | {autopsy:AutopsyBenchmark} | {exactValidation:ReturnType<typeof benchmarkExactValidation>} | {exactHits:ReturnType<typeof benchmarkExactHits>} | {ceiling:CeilingBenchmark} | {multiMarket:MarketBenchmark}| {pivots:PivotBenchmark}| {walkForward:WalkForwardResult}| {algorithms:AlgorithmBenchmark}|{lengths:LengthBenchmark}| {optimization:OptimizationResult}|{progress:number}|{simulations:SimulationResult[]}|{competition:CompetitionResult}|{error:string}
const forecastMatches=(data:ForecastSources & {matches:Match[];config:Config})=>
  prepareForecasts(data.matches,data.config.predictionMode,data.formRecords ?? [],data.selectedDay,'kickoff',data.trainingRecords ?? [])
self.onmessage=({data}:MessageEvent<LabJob>)=>{
  const progress=(value:number)=>self.postMessage({progress:value} satisfies LabReply)
  try {
    const result:LabReply=data.kind==='simulation' ? {simulations:simulate(data.portfolios,data.config,progress)} :
      data.kind==='regressionAudit' ? {regressionAudit:regressionBenchmark(data.records,progress)} :
      data.kind==='regressionReplay' ? {regressionReplay:replayFrozenRegression(data.input)} :
      data.kind==='perfectGap' ? {perfectGap:benchmarkPerfectGap(data.records,data.weights,data.threshold,progress)} :
      data.kind==='matchSelection' ? {matchSelection:benchmarkSelection(data.records,progress)} :
      data.kind==='longBuilder' ? {longBuilder:benchmarkBuilder(data.records,progress,data.lastMile)} :
      data.kind==='sizeAdaptive' ? {sizeAdaptive:benchmarkV11(data.records,progress)} :
      data.kind==='hybrid' ? {hybrid:benchmarkHybrid(data.records,progress)} :
      data.kind==='autopsy' ? {autopsy:benchmarkAutopsy(data.records,progress)} :
      data.kind==='exactValidation' ? {exactValidation:benchmarkExactValidation(data.records,progress)} :
      data.kind==='exactHits' ? {exactHits:benchmarkExactHits(data.records,progress)} :
      data.kind==='ceiling' ? {ceiling:benchmarkCeiling(data.records,progress)} :
      data.kind==='multiMarket' ? {multiMarket:benchmarkMarkets(data.records,data.config,progress)} :
      data.kind==='pivots' ? {pivots:benchmarkPivots(data.records,data.config,progress)} :
      data.kind==='walkForward' ? {walkForward:walkForward(data.records,progress)} :
      data.kind==='benchmark' ? {algorithms:benchmarkAlgorithms(forecastMatches(data),data.config,data.algorithms,data.records,progress)} :
        data.kind==='lengths' ? {lengths:chronologicalLengths(data.records,data.config,progress)} :
        data.kind==='competition' ? {competition:compete(forecastMatches(data),data.config,data.methods,progress)} : {optimization:optimize(forecastMatches(data),data.config)}
    self.postMessage(result)
  } catch(error) {
    self.postMessage({error:error instanceof Error ? error.message : String(error)} satisfies LabReply)
  }
}
