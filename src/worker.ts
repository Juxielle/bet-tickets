import { runGenerationJob, type Job } from './generationJob'
export type { Job, Reply } from './generationJob'
self.onmessage = ({data}:MessageEvent<Job>)=>self.postMessage(runGenerationJob(data))
