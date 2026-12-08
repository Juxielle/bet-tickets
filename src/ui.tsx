import type { ReactNode } from 'react'
import { fmt, pct } from './io'
import type { Market } from './types'
export const labels = {sport:'Sport',country:'Pays',league:'Compétition',category:'Catégorie',date:'Date et heure',home:'Domicile',away:'Extérieur','1':'1',X:'X','2':'2','1X':'1X',X2:'X2','12':'12'}
export const marketColors = {'1':'#50e6a1',X:'#ffc76e','2':'#80aaff','1X':'#6be1ed',X2:'#c2a2ff','12':'#faa4cb'}
export function Badge({market}:{market:Market}) {
  return <span className="market" style={{color:marketColors[market],background:marketColors[market]+'19'}}>{market}</span>
}
export function Panel({title,children,action,collapsible=false}:{title?:string;children:ReactNode;action?:ReactNode;collapsible?:boolean}) {
  if (collapsible) return <details className="panel collapsible-panel"><summary><h2>{title}</h2>{action}</summary>{children}</details>
  return <section className="panel">{(title || action) && <div className="panel-head"><h2>{title}</h2>{action}</div>}{children}</section>
}
export function Stat({label,value,icon}: {label:string;value:ReactNode;icon:ReactNode}) {
  return <article className="stat"><span className="stat-icon">{icon}</span><p>{label}</p><strong>{value}</strong></article>
}
export function Empty({children}:{children:ReactNode}) { return <div className="empty">{children}</div> }
export function Money({value}:{value:number}) { return <>{fmt(value)}</> }
export function Probability({value}:{value:number}) { return <>{pct(value)}</> }
