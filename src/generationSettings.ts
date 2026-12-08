import type { Config } from './types'

export function effectiveGenerationConfig(config:Config,shareV13:boolean):Config {
  const experimental=config.matchSelection || config.lastMile || config.longBuilder || config.sizeAdaptive
  const fixed=experimental ? config.fixed || config.max : config.fixed
  if(config.matchSelection && shareV13) return {...config,fixed,overlap:100,overlapCount:0,exposure:0}
  return {...config,fixed}
}
