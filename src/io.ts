import { columns, emptyRow, fromRow, parseMatch, toRow, type Row } from './schemas'
import { ticketStats } from './calculations'
import { methods } from './strategies'
import type { Match, Ticket } from './types'
export const fmt = (n: number, digits=2) => new Intl.NumberFormat('fr-FR',{maximumFractionDigits:digits,minimumFractionDigits:digits}).format(n)
export const pct = (n: number) => fmt(n*100,1)+' %'
export const stamp = (value: string) => new Date(value).toLocaleString('fr-FR',{dateStyle:'medium',timeStyle:'short'})
export function file(name: string, contents: string, type: string) {
  const link=document.createElement('a')
  const href=URL.createObjectURL(new Blob([contents],{type}))
  link.download=name
  link.href=href
  link.click()
  setTimeout(()=>URL.revokeObjectURL(href),1000)
}
export const csv = (rows: (string|number)[][]) => '\uFEFF'+rows.map(row=>row.map(value=>{
  const raw=String(value)
  const safe=typeof value==='string' && /^[\s]*[=+\-@]/.test(raw) ? "'" + raw : raw
  return '"'+safe.replaceAll('"','""')+'"'
}).join(';')).join('\r\n')
function delimited(text: string, separator: string) {
  const rows: string[][] = []
  let row: string[] = [], field='', quoted=false
  const endField = ()=>{ row.push(field); field='' }
  const endRow = ()=>{ endField(); if(row.some(value=>value.trim())) rows.push(row); row=[] }
  for(let i=0;i<text.length;i++) {
    const char=text[i]
    if(char==='"' && (quoted || !field)) {
      if(quoted && text[i+1]==='"') {field+='"';i++}
      else quoted=!quoted
    } else if(!quoted && char===separator) endField()
    else if(!quoted && (char==='\n' || char==='\r')) {endRow(); if(char==='\r' && text[i+1]==='\n') i++}
    else field+=char
  }
  if(quoted) throw new Error('Le tableau contient un guillemet non fermé.')
  endRow()
  return rows
}
export function parseRows(text: string): {row: Row; id?: string}[] {
  const clean=text.replace(/^\uFEFF/,'').trim()
  if(!clean) return []
  const first=clean.split(/\r?\n/,1)[0]
  const delimiter=first.includes('\t') ? '\t' : first.includes(';') ? ';' : ','
  const values=delimited(clean,delimiter)
  if (!values.length) return []
  const header=values[0].map(cell=>cell.trim())
  const hasHeader=header.includes('home') && header.includes('away')
  const keys=hasHeader ? header : values[0].length>=columns.length ? [...columns] : ['home','away','1','X','2','1X','X2','12']
  return (hasHeader ? values.slice(1) : values).map(cells=>{
    const row=emptyRow()
    for(const key of columns) if(keys.includes(key)) row[key]=cells[keys.indexOf(key)] ?? ''
    return {row,id:hasHeader ? cells[keys.indexOf('id')] || undefined : undefined}
  })
}
export function importMatches(text: string): Match[] {
  if (text.trim().startsWith('[')) {
    const parsed: unknown=JSON.parse(text)
    if(!Array.isArray(parsed)) throw new Error('Le JSON doit contenir un tableau.')
    return parsed.map((item,index)=>withLine(index,()=>parseMatch(item)))
  }
  return parseRows(text).map(({row,id},index)=>withLine(index,()=>fromRow(row,id)))
}
export function withLine<T>(index: number, callback: ()=>T): T {
  try { return callback() } catch(e) { throw new Error(`Match ${index+1} — ${message(e)}`) }
}
export const message = (e: unknown) => e instanceof Error ? e.message : String(e)
export function exportMatches(matches: Match[], format: 'csv'|'json') {
  if(format==='json') file('matchs.json',JSON.stringify(matches,null,2),'application/json')
  else file('matchs.csv',csv([['id',...columns],...matches.map(match=>[match.id,...columns.map(key=>toRow(match)[key])])]),'text/csv;charset=utf-8')
}
export const ticketText = (ticket: Ticket) => {
  const stats=ticketStats(ticket)
  return [`BET TICKET LAB · ${methods[ticket.method]}`,
    ...ticket.picks.map(p=>`${p.match.home} – ${p.match.away} | ${p.market} | ${fmt(p.odds)} | ${pct(p.probability)} | ${p.scenario}`),
    `Cote combinée ${fmt(stats.odds)} · Mise ${fmt(ticket.stake)} · Gain brut potentiel ${fmt(stats.gross)} · Bénéfice potentiel ${fmt(stats.profit)}`,
    `Probabilité indicative ${pct(stats.chance)} sous hypothèse d’indépendance. Les événements peuvent être corrélés.`].join('\n')
}
export async function exportTickets(tickets: Ticket[], format: 'csv'|'json'|'pdf') {
  if(format==='json') file('tickets.json',JSON.stringify(tickets,null,2),'application/json')
  if(format==='csv') file('tickets.csv',csv([['Ticket','Domicile','Extérieur','Marché','Cote','Probabilité','Scénario','Cote combinée','Mise','Gain brut','Bénéfice','Probabilité indicative'],...tickets.flatMap(t=>{
    const s=ticketStats(t)
    return t.picks.map(p=>[t.id,p.match.home,p.match.away,p.market,fmt(p.odds),pct(p.probability),p.scenario,fmt(s.odds),fmt(t.stake),fmt(s.gross),fmt(s.profit),pct(s.chance)])
  })]),'text/csv;charset=utf-8')
  if(format==='pdf') {
    const {jsPDF}=await import('jspdf')
    const doc=new jsPDF()
    let y=18
    doc.setFontSize(11)
    tickets.forEach((ticket,index)=>{
      if(index) {doc.addPage();y=18}
      const lines: string[]=doc.splitTextToSize(`Ticket ${index+1}\n`+ticketText(ticket).replaceAll(' ',' '),175)
      for(const line of lines) {
        if(y>280) {doc.addPage(); y=18}
        doc.text(line,17,y)
        y+=6
      }
    })
    doc.save('tickets.pdf')
  }
}
