import {useEffect,useRef,useState} from 'react'
import type { LabJob, LabReply } from './lab.worker'
export function useLabWorker() {
  const worker=useRef<Worker>()
  const [progress,setProgress]=useState<number>()
  const [error,setError]=useState('')
  useEffect(()=>()=>worker.current?.terminate(),[])
  function cancel() {
    worker.current?.terminate()
    worker.current=undefined
    setProgress(undefined)
  }
  function run(job:LabJob,done:(reply:LabReply)=>void) {
    cancel()
    setError('')
    try {
      const task=new Worker(new URL('./lab.worker.ts',import.meta.url),{type:'module'})
      worker.current=task
      setProgress(0)
      task.onmessage=({data}:MessageEvent<LabReply>)=>{
        if('progress' in data) {setProgress(data.progress);return}
        cancel()
        if('error' in data) setError(data.error)
        else done(data)
      }
      task.onerror=()=>{cancel();setError('Le calcul en arrière-plan a échoué.')}
      task.postMessage(job)
    } catch(e) {cancel();setError(e instanceof Error ? e.message : String(e))}
  }
  return {run,cancel,progress,error}
}
