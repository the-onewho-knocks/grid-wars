import {signed,tier} from './rating.js'
import {useEffect,useRef,useState} from 'react'
import './overlays.css'

function time(ms){
  const seconds=Math.floor(ms/1000)
  return [Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':')
}

function Overlay({theme,label,onCancel,children}){
  const ref=useRef(null)
  useEffect(()=>{
    const el=ref.current
    el.showModal()
    return ()=>el.close()
  },[])
  return <dialog ref={ref} className={'duel-overlay '+theme} aria-label={label}
    onCancel={e=>{e.preventDefault();onCancel?.()}}>
    {children}
  </dialog>
}

export function Searching({title,cancel}){
  const [start]=useState(Date.now)
  const [elapsed,setElapsed]=useState(0)
  useEffect(()=>{
    const id=setInterval(()=>setElapsed(Date.now()-start),250)
    return ()=>clearInterval(id)
  },[start])
  return <Overlay theme="finding" label="Online matchmaking" onCancel={cancel}>
    <div className="mode-badge">{title} · Online 1v1</div>
    <div className="radar" aria-hidden="true">
      <svg viewBox="0 0 48 48" fill="currentColor">
        <circle cx="24" cy="16" r="8"/>
        <path d="M8 40v-3a16 11 0 0 1 32 0v3Z"/>
      </svg>
    </div>
    <h2 role="status">Finding an opponent</h2>
    <div className="search-time" role="timer">{time(elapsed)}</div>
    <button onClick={cancel}>Cancel Search</button>
  </Overlay>
}

export function Callsign({initial,kind,title,cancel,submit}){
  const [value,setValue]=useState(initial)
  const name=value.trim()
  const valid=/^[\p{L}\p{N}][\p{L}\p{N}\p{M} _-]{1,15}$/u.test(name)
  return <Overlay theme="callsign" label="Enter callsign" onCancel={cancel}>
    <div className="result-meta"><span>{title}</span><span>Live 1v1</span></div>
    <h2>Enter callsign</h2>
    <form onSubmit={e=>{e.preventDefault();if(valid)submit(name)}}>
      <label htmlFor="callsign">Your opponent will see this name</label>
      <input id="callsign" autoFocus required maxLength={16} autoComplete="off"
        placeholder="Callsign" value={value} onChange={e=>setValue(e.target.value)}
        aria-describedby="callsign-help"/>
      <small id="callsign-help">2–16 characters. Start with a letter or number. Spaces, _ and - are allowed.</small>
      <button className="primary" disabled={!valid}>{kind==='online'?'Find match':kind==='private'?'Create room':'Join room'} →</button>
      <button type="button" className="plain" onClick={cancel}>Cancel</button>
    </form>
  </Overlay>
}

function summary(game,subject){
  const other=subject==='You'?'Your opponent':subject==='Your opponent'?'You':'Player '+(3-game.Winner)
  const goal=game.Winner===1?'top to bottom':'left to right'
  switch(game.Result){
    case 'Ring': return subject+' completed a Ring around a cell.'
    case 'Bridge': return subject+' completed a Bridge between two corners.'
    case 'Fork': return subject+' completed a Fork across three edges.'
    case 'Three sides': return subject+' connected all three sides of the triangle.'
    case 'Summit': return subject+' connected opposite edges with visible blocks.'
    case 'Relay': return subject+' linked pegs from '+goal+'.'
    case 'Territory': return subject+' captured '+game.Board.filter(p=>p===game.Winner).length+' of 49 tiles.'
    case 'Disconnected': return other+' disconnected.'
    case 'Opponent left': return other+' left the match.'
    case 'Time expired': return other+' ran out of time.'
    default: return subject+' connected '+goal+' with '+game.Path.length+' tiles.'
  }
}

export function Results({change,title,game,session,again,find,close,busy,error,waiting,withdraw}){
  const local=session.kind==='local'
  const drawn=game.Winner===3
  const won=!drawn && (local || game.Winner===session.player)
  const subject=local?'Player '+game.Winner:won?'You':'Your opponent'
  const heading=drawn?'Draw':won?(local?subject+' wins':'Victory'):'Defeat'
  return <Overlay theme={'result '+(drawn?'draw':won?'victory':'defeat')} label={heading} onCancel={waiting?withdraw:close}>
    {won && <div className="sparks" aria-hidden="true">
      {Array.from({length:22},(_,i)=><i key={i} style={{left:(i*37%100)+'%',animationDelay:-(i%11)*.53+'s',animationDuration:4+i%4+'s'}}/>)}
    </div>}
    <div className="result-meta"><span>{title}</span><span>Final result</span></div>
    <div className="result-title">
      <h2>{heading}</h2>
      <svg viewBox="0 0 9 9" fill="currentColor" aria-hidden="true">
        {drawn?<path d="M0 2h9v2H0zM0 5h9v2H0z"/>:won?
          <path fillRule="evenodd" d="M2 0h5v1h2v3H8v1H6v1H5v2h2v1H2V8h2V6H3V5H1V4H0V1h2zM1 2v1h1V2zm6 0v1h1V2z"/>:
          <path d="M3 0h2v1H4v1H3v1h5v1h1v4H8v1H3V7h4V5H3v1h1v1H3V6H2V5H1V4H0V3h1V2h1V1h1z"/>}
      </svg>
    </div>
    <p>{drawn?'Neither player has a legal move left.':summary(game,subject)}</p>
    {!drawn && !won && <p className="encourage">Every rematch starts with a fresh board.</p>}
    <dl><div><dt>Total moves</dt><dd>{game.Moves ?? '—'}</dd></div>
      <div><dt>Duration</dt><dd>{game.Duration==null?'—':time(game.Duration)}</dd></div></dl>
    {change && <div className="skill-label">{tier(change.score)} · {change.score} <b>{signed(change.delta)} pts</b></div>}
    {waiting ? <>
      <p role="status">Waiting for your opponent to accept…</p>
      <button disabled={busy} onClick={withdraw}>Cancel Rematch</button>
    </> : <>
      <button className="primary" disabled={busy} onClick={again}>{won || drawn?'Play Again':'Rematch'}</button>
      <button disabled={busy} onClick={find}>{won || drawn?'Find New Match':'New Opponent'}</button>
      <button className="plain" disabled={busy} onClick={close}>Back to lobby</button>
    </>}
    {error && <output>{error}</output>}
  </Overlay>
}
