import type { FormFixture } from '../temporalForm'
import { DailyFixtures, fixtureDay, fixtureTime } from './DailyFixtures'
import { useRef, useState } from 'react'
import { Copy, Download, FileUp, Plus, Trash2 } from 'lucide-react'
import { useLab } from '../store'
import { columns, emptyRow, fromRow, toRow, type Row } from '../schemas'
import { exportMatches, fmt, importMatches, message, parseRows, withLine } from '../io'
import { doubles, markets, type Match } from '../types'
import { Empty, labels, Panel } from '../ui'
interface Draft { key: string; row: Row; id?: string; kickoff?: string }
const draft = (row=emptyRow(),id?:string): Draft => ({key:crypto.randomUUID(),row,id})
export function Matches({notice,onGenerate,onAnalyze,selectedDay,onDay}:{notice:(text:string,error?:boolean)=>void;
  onGenerate:(matches:Match[],day:string)=>void;onAnalyze:(matches:FormFixture[],day:string)=>void;selectedDay:string;onDay:(day:string)=>void}) {
  const {matches,setMatches}=useLab()
  const [rows,setRows]=useState<Draft[]>(()=>[draft()])
  const [paste,setPaste]=useState('')
  const input=useRef<HTMLInputElement>(null)
  const refresh=(newMatches:Match[])=>{
    const merged=new Map(matches.map(m=>[m.id,m]))
    for(const m of newMatches) merged.set(m.id,m)
    setMatches([...merged.values()])
    notice(`${newMatches.length} match(s) enregistré(s).`)
  }
  const append=(text:string)=>{
    try {
      const parsed = parseRows(text)
      if(!parsed.length) throw new Error('Collez au moins une ligne.')
      setRows(old=>[...old.filter(item=>item.id || item.row.home || item.row.away || markets.some(key=>item.row[key])),...parsed.map(({row,id})=>draft(row,id))])
      setPaste('')
    } catch(error) {notice(message(error),true)}
  }
  function edit(match:Match,copy=false) {
    const row=toRow(match)
    const kickoff=/(?:Z|[+-]\d{2}:\d{2})$/i.test(match.date) ? new Date(match.date) : undefined
    const item=draft(row,copy ? undefined : match.id)
    if (kickoff && Number.isFinite(kickoff.getTime())) {
      row.date=fixtureDay(kickoff)+'T'+fixtureTime(kickoff)
      item.kickoff=match.date
    }
    setRows(old=>[...old.filter(item=> (copy || item.id!==match.id) && (item.id || item.row.home || item.row.away)),item])
    document.getElementById('editor')?.scrollIntoView({behavior:'smooth'})
  }
  return <>
    <DailyFixtures matches={matches} selectedDay={selectedDay} onDay={onDay} onAnalyze={onAnalyze} onGenerate={onGenerate} onAdd={fixture=>{
      const id='espn-'+fixture.id
      const existing=matches.find(m=>m.id===id)
      if(existing) {
        const odds={...existing.odds}
        for(const market of doubles) odds[market] ??= fixture.odds?.[market]
        edit({...existing,date:fixture.date,odds})
        return
      }
      const kickoff=new Date(fixture.date)
      const row={...emptyRow(),home:fixture.home,away:fixture.away,date:fixtureDay(kickoff)+'T'+fixtureTime(kickoff)}
      if(fixture.odds) for(const market of markets) row[market]=String(fixture.odds[market] ?? '')
      setRows(old=>old.some(item=>item.id===id)?old:[
        ...old.filter(item=>item.id || columns.some(key=>item.row[key]!==emptyRow()[key])),
        {...draft(row,id),kickoff:fixture.date},
      ])
      document.getElementById('editor')?.scrollIntoView({behavior:'smooth'})
    }}/>
    <div id="editor"><Panel title="Grille de saisie" action={<button onClick={()=>setRows([...rows,draft()])}><Plus size={16}/> Ligne</button>}>
      <form onSubmit={e=>{e.preventDefault();try {
        const values=rows.map((item,i)=>withLine(i,()=>fromRow({...item.row,date:item.kickoff ?? item.row.date},item.id)))
        if(!values.length) throw new Error('Ajoutez une ligne à la grille.')
        refresh(values);setRows([draft()])
      } catch(error){notice(message(error),true)}}}>
        <p className="muted">Les cotes 1, X et 2 sont requises. Les trois doubles chances sont facultatives.</p>
        <div className="scroll"><table className="editor"><thead><tr>{columns.map(key=><th key={key}>{labels[key]}</th>)}<th>Actions</th></tr></thead>
        <tbody>{rows.map((item,i)=><tr key={item.key}>{columns.map(key=><td key={key}><input aria-label={labels[key]+' ligne '+(i+1)} type={key==='date'?'datetime-local':'text'} inputMode={markets.some(m=>m===key)?'decimal':undefined} value={item.row[key]} onPaste={e=>{const data=e.clipboardData.getData('text');if(data.includes('\t')||data.trim().includes('\n')){e.preventDefault();append(data)}}} onChange={e=>setRows(rows.map(row=>row.key===item.key ? {...row,kickoff:key==='date'?undefined:row.kickoff,row:{...row.row,[key]:e.currentTarget.value}} : row))}/></td>)}<td><button className="icon" type="button" aria-label="Retirer la ligne" onClick={()=>setRows(rows.filter(row=>row.key!==item.key))}><Trash2 size={16}/></button></td></tr>)}</tbody></table></div>
        <div className="actions"><button className="primary">Enregistrer les matchs</button></div>
      </form>
    </Panel></div>
    <Panel title="Import et export" action={<div className="actions">
      <input hidden ref={input} type="file" accept=".csv,.tsv,.json,.txt" onChange={async e=>{const selected=e.currentTarget.files?.[0];e.currentTarget.value='';if(selected)try{const data=importMatches(await selected.text());if(!data.length)throw new Error('Le fichier est vide.');refresh(data)}catch(error){notice(message(error),true)}}}/>
      <button onClick={()=>input.current?.click()}><FileUp size={16}/> Importer</button>
      <button disabled={!matches.length} onClick={()=>exportMatches(matches,'csv')}><Download size={16}/> CSV</button>
      <button disabled={!matches.length} onClick={()=>exportMatches(matches,'json')}>JSON</button></div>}>
      <label className="field">Coller depuis Excel<textarea rows={3} placeholder={'Domicile\tExtérieur\t1\tX\t2\t1X\tX2\t12'} value={paste} onChange={e=>setPaste(e.target.value)}/></label>
      <button disabled={!paste.trim()} onClick={()=>append(paste)}>Ajouter à la grille</button>
    </Panel>
    <Panel title={`Matchs enregistrés (${matches.length})`}>
      {!matches.length ? <Empty>Aucun match enregistré.</Empty> : <div className="scroll"><table><thead><tr><th>Rencontre</th><th>Compétition</th>{markets.map(m=><th key={m}>{m}</th>)}<th>Actions</th></tr></thead><tbody>
      {matches.map(m=><tr key={m.id}><td><strong>{m.home} – {m.away}</strong><small>{[m.sport,m.category,m.date].filter(Boolean).join(' · ')}</small></td><td>{[m.country,m.league].filter(Boolean).join(' · ')||'—'}</td>{markets.map(key=><td key={key}>{m.odds[key] ? fmt(m.odds[key]!,3) : '—'}</td>)}<td><div className="actions"><button onClick={()=>edit(m)}>Modifier</button><button className="icon" aria-label="Dupliquer le match" onClick={()=>edit(m,true)}><Copy size={16}/></button><button className="icon danger" aria-label="Supprimer le match" onClick={()=>{setMatches(matches.filter(other=>other.id!==m.id));setRows(rows.filter(row=>row.id!==m.id))}}><Trash2 size={16}/></button></div></td></tr>)}
      </tbody></table></div>}
    </Panel>
  </>
}
