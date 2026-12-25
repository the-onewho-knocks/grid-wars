import {useState} from 'react'

export function GridDuel({game,enabled,play}) {
  const board=game?.Board || Array.from({length:49},(_,i)=>i%10<4?1:i%6<2?2:0)
  return <div className="duel-grid">
    {board.map((owner,i)=><button key={i} data-cell={i} className={'hx-p'+owner}
      aria-label={'Tile '+(i+1)} disabled={!enabled || !!owner} onClick={()=>play(i)}>
      {game?.Last===i?'●':''}
    </button>)}
  </div>
}

export function Selector({mode,busy,enter,search,error}) {
  const [level,setLevel]=useState('medium')
  const [code,setCode]=useState('')
  return <div className="mode-picker">
    <h2>Choose mode</h2>
    {mode==='gridwars' && <a href="#classic">Enter shared battlefield ↗</a>}
    <label>Bot difficulty
      <select value={level} onChange={e=>setLevel(e.target.value)}>
        <option value="easy">Easy</option>
        <option value="medium">Medium</option>
        <option value="hard">Hard</option>
      </select>
    </label>
    <button disabled={busy} onClick={()=>enter(level)}>Play vs. Bot</button>
    <button disabled={busy} onClick={search}>Random online match</button>
    <button disabled={busy} onClick={()=>enter('local')}>Local pass &amp; play</button>
    <details>
      <summary>Private room</summary>
      <button disabled={busy} onClick={()=>enter('private')}>Create room</button>
      <form onSubmit={e=>{e.preventDefault();enter('join',code)}}>
        <input aria-label="Room code" placeholder="Room code" value={code} required pattern="[a-f0-9]{8}" maxLength={8}
          onChange={e=>setCode(e.target.value.trim().toLowerCase())}/>
        <button disabled={busy}>Join</button>
      </form>
    </details>
    <output>{error}</output>
  </div>
}
