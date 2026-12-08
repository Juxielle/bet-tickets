import type { DynamicCandidate } from './dynamicPortfolio'
import type { Match } from './types'

export interface DynamicSnapshot {
  day:string;recordedAt:string;archived:boolean;budget:number;
  pool:Match[];decision:DynamicCandidate
}
