import {ratings,tier} from './rating.js'
import {palette,previewStyle} from './palette.js'
import {activeProfile,seatKey,saveDuel,records} from './history.js'
import {Callsign,Searching,Results} from './Overlays.jsx'
import {Selector,GridDuel} from './Selector.jsx'
import {Mute,useTouch} from './Touch.jsx'
import {ArenaBoard, modes} from './Arena.jsx'
import { useState, useEffect, useRef } from 'react'
import './hex.css'

const base = import.meta.env.VITE_HEX_API || '/api/hex'

const cells = Array.from({length:121}, (_,i) => ({
  x: 22 + (i%11)*30, y: 21 + (Math.floor(i/11) + (i%11)/2)*34.641,
}))
const outline = '20,0 10,17.32 -10,17.32 -20,0 -10,-17.32 10,-17.32'

async function send(mode, action, session, id, second) {

  const endpoint = mode==='hex' ? base : import.meta.env.VITE_DUEL_API || '/api/duel'
  const params = new URLSearchParams({mode,...(session?.kind?{kind:session.kind}:{}),second:second ?? "",room:session?.code || '', id:id ?? ''})
  if(session?.callsign && (action==='create'||action==='join'))params.set('callsign',session.callsign)
  const response = await fetch(endpoint + '/' + action + '?' + params, {
    method:'POST', headers:{'X-Hex':'1','X-Player':session?.key || ''},
  })
  if (response.status === 409) throw new Error(action === 'join' ? 'Room unavailable or full.' : 'Move rejected or room expired.')
  if (!response.ok) throw new Error('Room server unavailable.')
  return response.json()
}

function Board({game, play, enabled}) {
  return <svg className="hx-board" viewBox="0 0 344 562" aria-label="Hex board">
    {cells.map(({x,y},i) => {
      const owner = game?.Board[i] || 0
      const active = enabled && !owner
      const win = game?.Path.includes(i)
      return <g key={i} transform={`translate(${x} ${y})`} className={'hx-p'+owner}>
        <polygon data-cell={i} points={outline} className={'hx-cell '+(active?'open ':'')+(win?'won':'')}
          role={active?'button':undefined} tabIndex={active?0:undefined}
          aria-label={String.fromCharCode(65+i%11)+(1+Math.floor(i/11))}
          onClick={()=>active && play(i)}
          onKeyDown={e=>{if(active && ['Enter',' '].includes(e.key)){e.preventDefault();play(i)}}}/>
        {i<11 && <path d="M-10 -17.32H10L20 0" className="hx-edge seat-one"/>}
        {i>=110 && <path d="M10 17.32H-10L-20 0" className="hx-edge seat-one"/>}
        {i%11===0 && <path d="M-10 -17.32L-20 0L-10 17.32" className="hx-edge seat-two"/>}
        {i%11===10 && <path d="M10 -17.32L20 0L10 17.32" className="hx-edge seat-two"/>}
        {game?.Last===i && <circle r="4" fill="#171820" pointerEvents="none"/>}
      </g>
    })}
  </svg>
}

const isBot=s=>['easy','medium','hard'].includes(s?.kind)

function Player({id,game,session,mode,profile,names}) {
  const seconds = Math.ceil((game?.Time[id-1] ?? (mode==="hex"?90000:180000))/1000)
  return <div className={'hx-player hx-p'+id+(game?.Ready && !game.Winner && game.Turn===id?' active':'')}>
    <i/> <b>{game?.Callsigns?.[id-1] || (session.kind==='local'?(id===1 && profile?profile.name:'Player '+id):id===session.player?(profile?.name||localStorage.getItem('gw-name')||'You'):isBot(session)?'Bot · '+session.kind:game?.Ready?'Opponent':'Waiting…')}</b>
    <small>{modes[mode] && mode!=='relay' ? names[id] : id===1?'↕ Top to bottom':'↔ Left to right'}</small>
    <strong>{Math.floor(seconds/60)}:{String(seconds%60).padStart(2,'0')}</strong>
  </div>
}

const demo = {Board:cells.map((_,i)=>[11,24,36,48,58,70,110,52,76,86].includes(i)?1:
  [2,14,26,49,61,63,92,41,31].includes(i)?2:0),Path:[],Last:11}

export default function Hex({mode}) {
  const info=modes[mode]
  const request=(...args)=>send(mode,...args)
  const [profile]=useState(activeProfile)
  const storageKey=seatKey(profile?.id,mode)
  const [session,setSession] = useState(()=>JSON.parse(sessionStorage.getItem(storageKey) || 'null'))
  const [searching,setSearching]=useState(false)
  const [prompt,setPrompt]=useState(null)
  const callsignKey='gw-callsign:'+(profile?.id||'guest')
  const [ladder,setLadder]=useState(()=>ratings(profile?records(profile.id):[]))
  const rating=ladder.games[mode]
  const [waiting,setWaiting]=useState(false)
  const socket=useRef(null)
  const local=session?.kind==='local'
  const bot=isBot(session)
  const [game,setGame] = useState(null)
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  const revision = useRef(0)

  useTouch(mode,game,bot)
  useEffect(()=>{
    if(!profile || !game || !session) return
    saveDuel(profile.id,mode,session,game)
    if(game.Winner) setLadder(ratings(records(profile.id)))
  },[profile,mode,session,game?.Moves,game?.Winner,game?.Ready])

  function stopSearch(){
    const ws=socket.current
    socket.current=null
    ws?.close()
  }
  useEffect(()=>()=>stopSearch(),[])
  function cancel(){
    stopSearch()
    setSearching(false)
  }
  function search(){setPrompt({kind:'online'})}
  function startLive(callsign){
    sessionStorage.setItem(callsignKey,callsign)
    setPrompt(null)
    if(prompt.kind!=='online')return enter(prompt.kind,prompt.code,callsign)
    changeRoom(null)
    const url=new URL(import.meta.env.VITE_QUEUE_API || '/api/queue/',location.href)
    url.protocol=location.protocol==='https:'?'wss:':'ws:'
    url.searchParams.set('mode',mode)
    url.searchParams.set('callsign',callsign)
    const ws=new WebSocket(url)
    socket.current=ws
    setSearching(true)
    ws.onmessage=e=>{
      const ticket=JSON.parse(e.data)
      if(socket.current!==ws){
        if(ticket) request('leave',ticket).catch(()=>{})
        return
      }
      cancel()
      if(ticket) changeRoom(ticket)
      else setError('Queue full. Try again shortly.')
    }
    ws.onclose=()=>{
      if(socket.current!==ws) return
      cancel()
      setError('Search ended. Check your connection and retry.')
    }
  }
  function leave(){
    if(!game?.Winner){
      saveDuel(profile?.id,mode,session,game,true)
      request('leave',session).catch(()=>{})
    }
    changeRoom(null)
  }

  function changeRoom(next) {
    revision.current++
    setWaiting(false)
    if(next) next={...next,engine:3}
    sessionStorage.setItem(storageKey,JSON.stringify(next))
    setSession(next); setGame(null); setError(''); setBusy(false)
  }

  async function enter(kind,code='',callsign) {
    if((kind==='private'||kind==='join')&&!callsign)return setPrompt({kind,code})
    setBusy(true)
    try { changeRoom(await request(kind==='join'?'join':'create',{code,kind,callsign})) }
    catch(e) { setError(e.message); setBusy(false) }
  }

  useEffect(()=>{
    if (!session || game?.Winner || busy) return
    let stopped = false, timer
    async function poll() {
      const version = revision.current
      try {
        const data = await request('state',session)
        if (!stopped && version===revision.current) { setGame(data); setError('') }
      } catch(e) { if (!stopped) setError(e.message) }
      if (!stopped) timer=setTimeout(poll,600)
    }
    poll()
    return ()=>{ stopped=true; clearTimeout(timer) }
  },[session,busy,game?.Winner])

  function again(){
    if(local || bot) enter(session.kind)
    else setWaiting(true)
  }

  useEffect(()=>{
    if(!waiting) return
    let stopped=false,timer
    async function offer(){
      try {
        const data=await request('rematch',session)
        if(stopped) return
        if(data.ticket) changeRoom(data.ticket)
        else timer=setTimeout(offer,1200)
      } catch(e){
        if(!stopped){setWaiting(false);setError(e.message)}
      }
    }
    offer()
    return ()=>{stopped=true;clearTimeout(timer)}
  },[waiting,session])

  async function withdraw(){
    setWaiting(false)
    setBusy(true)
    try {
      const data=await request('withdraw',session)
      if(data.ticket) changeRoom(data.ticket)
    } catch(e){setError(e.message)}
    finally {setBusy(false)}
  }

  async function play(id,second) {
    const version = ++revision.current
    setBusy(true)
    try {
      const data = await request('move',session,id,second)
      if (revision.current===version) setGame(data)
    } catch(e) { if(revision.current===version) setError(e.message) }
    finally { if(revision.current===version) setBusy(false) }
  }

  const mine = game?.Ready && !game.Winner && (local || game.Turn===session?.player)
  const {names,style}=palette(session?.code)
  const current=local?game?.Turn:session?.player
  const title=info?.title || 'Hex'
  const BoardView=mode==='gridwars'?GridDuel:info?ArenaBoard:Board
  const scores=mode==='gridwars' && game ? ' · '+game.Board.filter(x=>x===1).length+' – '+game.Board.filter(x=>x===2).length : ''
  const turnText=local?'Player '+current+' · '+names[current]:mine?'Your move':bot?'Bot thinking…':names[game?.Turn]+' to move'
  const result=local?'Player '+game?.Winner+' wins':game?.Winner===session?.player?'You win':'You lose'
  const number=['gridwars','hex','crown','delta','spire','relay'].indexOf(mode)+1
  const rules=info?.rules || 'Take turns claiming hexagons. Connect your two edges with an unbroken chain to win.'
  const label=local?'Pass & play':bot?'Bot / '+session.kind:session?.kind==='private'?'Private room':'Online 1v1'
  return <main className="hx">
    <header><a href="#">← All games</a><b><span>0{number}</span> / {title}</b><Mute/></header>
    {searching && <Searching title={title} cancel={cancel}/>}
    {prompt && <Callsign initial={sessionStorage.getItem(callsignKey)||''} title={title} kind={prompt.kind} submit={startLive} cancel={()=>setPrompt(null)}/>}
    {!prompt && game?.Winner>0 && <Results change={ladder.changes.get(mode+':'+session.code+':'+session.player)} title={title} game={game} session={session}
      again={again} find={search} close={leave} busy={busy} error={error}
      waiting={waiting} withdraw={withdraw}/>}
    {!session ? <section className="hx-lobby">
      <article>
        <small>Grid Wars / Duel 0{number}</small>
        <h1 className="arena-title">{title}<span>.</span></h1>
        <div className="rule-line"/>
        {profile && <div className="skill-label">{profile.name} / {rating?tier(rating.score):'Unrated'} · {rating?.score??1000}</div>}
        <p>{rules}</p>
        <p>Player 1 starts. Each match gets a new pair of opposite colors.</p>
        <small>{info?'3 min':'90 sec'} · +2 sec per move</small>
      </article>
      <div className="showcase" style={previewStyle(mode)} aria-hidden="true"><BoardView mode={mode} game={info?undefined:demo}/></div>
      <Selector mode={mode} busy={busy} enter={enter} search={search} error={error}/>
    </section> : <section style={style} className={'hx-match hx-turn'+current}>
      <aside className="match-guide">
        <small>{label}</small>
        <h1>{title}<span>.</span></h1>
        <div className="rule-line"/>
        <p>{rules}</p>
        <small>Moves / <b key={game?.Moves}>{game?.Moves ?? 0}</b></small>
      </aside>
      <Player names={names} profile={profile} mode={mode} game={game} session={session} id={3-session.player}/>
      <div className="live-board"><BoardView mode={mode} game={game} player={current} enabled={mine && !busy} play={play}/></div>
      <Player names={names} profile={profile} mode={mode} game={game} session={session} id={session.player}/>
      <div key={game?.Turn} className="hx-info" aria-live="polite">{error || (!game?'Connecting…':!game.Ready?'Share room code  '+session.code.toUpperCase():
        game.Winner===3?'Draw':game.Winner?result+' · '+(game.Result || 'Connected'):
        game.Away?'Opponent disconnected · waiting for reconnect':
        turnText+(mine && mode==='spire'?' · Pick adjacent cells':''))}{scores}</div>
      <footer>
        {!local && !bot && <small>Room {session.code.toUpperCase()}</small>}
        <button onClick={leave}>{game?.Winner?'New game':'Leave room'}</button>
      </footer>
    </section>}
  </main>
}
