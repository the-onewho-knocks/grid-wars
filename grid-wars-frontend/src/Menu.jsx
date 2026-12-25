import {AccountNav} from './Auth.jsx'
import {previewStyle} from './palette.js'
import Profile from './Profile.jsx'
import {useEffect,useRef,useState} from 'react'
import {ArenaBoard} from './Arena.jsx'
import {API_BASE} from './GridWars.jsx'
import '@fontsource/anton/latin-400.css'
import './menu.css'

function Preview({mode}){
  if(mode!=='hex' && mode!=='gridwars') return <ArenaBoard mode={mode}/>
  const hex=mode==='hex'
  const rows=hex?['0002000','0100200','0010200','0012002','0210020','0201000','2000100']:
    ['1110002','1100022','0110022','0010200','2200011','2220111','0200011']
  const colors=['#252525','var(--seat-one)','var(--seat-two)']
  return <svg viewBox="0 0 240 168">
    {rows.map((row,y)=>row.split('').map((v,x)=>hex?
      <polygon key={x} fill={colors[v]} transform={`translate(${60+x*20} ${11+y*22+x%2*11})`}
        points="12,0 6,10 -6,10 -12,0 -6,-10 6,-10"/>:
      <rect key={x} fill={colors[v]} x={44+x*22} y={8+y*22} width="19" height="19" rx="3"/>))}
  </svg>
}

function Panel({section,close}){
  const ref=useRef(null)
  const [rows,setRows]=useState(null)
  const profile=section==='Profile'
  useEffect(()=>{
    const dialog=ref.current
    dialog.showModal()
    const controller=new AbortController()
    if(!profile) fetch(API_BASE+'/leaderboard',{signal:controller.signal})
      .then(r=>{if(!r.ok) throw Error();return r.json()})
      .then(data=>setRows(Array.isArray(data)?data:[]))
      .catch(()=>{if(!controller.signal.aborted)setRows(false)})
    return ()=>{controller.abort();dialog.close()}
  },[profile])
  return <dialog className="game-panel" ref={ref} onCancel={close} aria-label={section}>
    <button className="dismiss" onClick={close} aria-label="Close">×</button>
    <h2>{section}</h2>
    {profile?<Profile close={close}/>:<>
      <p>Grid Wars · Shared battlefield</p>
      {rows===null?'Loading scores…':rows===false?'The leaderboard is unavailable right now.':
        !rows.length?'No tiles claimed yet.':<ol>{rows.map((row,i)=>
          <li key={row.userId}><span>{i+1}. {row.name || row.userId}</span><b>{row.count} tiles</b></li>)}</ol>}
    </>}
  </dialog>
}

export default function Menu({games}){
  const [panel,setPanel]=useState('')
  return <main className="games">
    <header>
      <a href="#" className="wordmark">
        <svg viewBox="0 0 33 30" aria-hidden="true" fill="currentColor">
          <path d="M0 0H10V9H0ZM21 0H32V9H21ZM1 10H9V19H1ZM11 10H21V19H11ZM22 11H32V18H22ZM1 20H13V30H1ZM22 20H32V30H22Z"/>
        </svg>Grid Wars
      </a>
      <nav aria-label="Main">
        <a href="#games">Games</a><i>/</i>
        <button onClick={()=>setPanel('Leaderboard')}>Leaderboard</button><i>/</i>
        <button onClick={()=>setPanel('Profile')}>Profile</button>
        <i>/</i><AccountNav/>
      </nav>
    </header>
    <div className="catalog">
      <aside>
        <h1 aria-label="Choose your game.">
          <svg viewBox="0 0 362 370" fill="currentColor" aria-hidden="true">
            {['CHOOSE','YOUR','GAME.'].map((line,i)=><text key={line} x="0" y={113+125*i} textLength={[360,247,325][i]} lengthAdjust="spacingAndGlyphs">{line}</text>)}
          </svg>
        </h1>
        <div className="marker"/>
        <p>A collection of<br/>abstract strategy<br/>games.</p>
        <svg className="corner-arrow" viewBox="0 0 64 64" aria-hidden="true"><path d="M2 61 61 2M2 2H61V61" fill="none" stroke="currentColor" strokeWidth="3"/></svg>
      </aside>
      <nav id="games" aria-label="Choose a game">
        {Object.entries(games).map(([mode,info],i)=>
          <a className={'game-card card-'+mode} key={mode} style={{'--order':i,...previewStyle(mode)}} href={'#'+mode} aria-label={'Play '+info.title}>
            <div className="card-meta"><strong>0{i+1}</strong><small>{info.label || 'Inspired by '+info.source}</small></div>
            <div className="board-art" aria-hidden="true"><Preview mode={mode}/></div>
            <h2>{info.title}</h2>
            <p>{info.summary}</p>
            <b>Play <svg viewBox="0 0 24 16" aria-hidden="true"><path d="M1 8H21M15 2L21 8L15 14" fill="none" stroke="currentColor" strokeWidth="2.3"/></svg></b>
          </a>)}
      </nav>
    </div>
    {panel && <Panel section={panel} close={()=>setPanel('')}/>}
  </main>
}
