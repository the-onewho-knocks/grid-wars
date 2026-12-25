import {useState} from 'react'

export const modes = {
  gridwars: {
    title:'Grid Wars', size:7,
    rules:'Claim a tile. Trap a line of enemy tiles horizontally or vertically between yours to flip them. Hold the most tiles when the 7 × 7 board fills.',
  },
  crown: {
    title:'Crown', source:'Havannah', size:13, accent:'#ffbc69',
    summary:'Build a ring, join two corners or reach three edges.',
    rules:'Place one stone per turn. Surround at least one cell, connect two marked corners, or touch three different edges in one group. Corners only count for a bridge.',
  },
  delta: {
    title:'Delta', source:'Y', size:11, accent:'#6de5de',
    summary:'Grow one connected group to reach all three sides.',
    rules:'Place one stone per turn. Connect all three sides of the triangle with a single group. Each corner touches two sides.',
  },
  spire: {
    title:'Spire', source:'PÜNCT', size:9, accent:'#d3a7ff',
    summary:'Stack two-cell blocks to connect any opposite edges.',
    rules:'Pick two neighboring cells. Both must be empty or both one layer high with at least one yours. Stacking covers both stones permanently. Connect opposite sides using visible stones.',
  },
  relay: {
    title:'Relay', source:'TwixT', size:15, accent:'#ff87ab',
    summary:'Link your pegs across the board and block rival bridges.',
    rules:'Place a peg on an empty point away from rival borders. Friendly pegs two steps across and one over link automatically. Links never cross or move. Player 1 connects top to bottom and Player 2 connects left to right.',
  },
}

const colors=['#252525','var(--seat-one,#dbff00)','var(--seat-two,#ff3081)']
const polygon='0,-11 9.53,-5.5 9.53,5.5 0,11 -9.53,5.5 -9.53,-5.5'

function layout(mode) {
  const n=modes[mode].size, m=n-1, r=m/2
  const peg=mode==='relay', triangle=mode==='delta'
  const points=Array.from({length:n*n},(_,id)=>{
    const a=id%n,b=Math.floor(id/n)
    const skip=peg ? (a===0||a===m)&&(b===0||b===m) :
      triangle ? a+b>m : a+b<r || a+b>3*r
    if(skip) return null
    const edge=[a===0,b===0,a===m,b===m,a+b===r,a+b===3*r].filter(Boolean).length
    const border=peg ? a===0||a===m ? 2 : b===0||b===m ? 1 : 0 : 0
    return {id,a,b,border,corner:mode==='crown' && edge===2,
      x:14+(peg?a:a+b/2)*20,y:14+(peg?20*b:17.32*(triangle?m-b:b))}
  })
  const valid=points.filter(Boolean)
  const xs=valid.map(p=>p.x),ys=valid.map(p=>p.y)
  return {points,valid,view:[Math.min(...xs)-14,0,Math.max(...xs)-Math.min(...xs)+28,Math.max(...ys)+14].join(' ')}
}
const layouts=Object.fromEntries(Object.keys(modes).filter(k=>k!=="gridwars").map(k=>[k,layout(k)]))

export function ArenaBoard({mode,game,play,enabled,player}) {
  const [first,pick]=useState(null)
  const {points,valid,view}=layouts[mode]
  const peg=mode==='relay', stack=mode==='spire'
  const board=game?.Board || points.map(p=>{
    if(!p) return 0
    if(peg) return [32,63,94,125,156,187].includes(p.id)?1:[92,109,126,113,130].includes(p.id)?2:0
    return (p.a+2*p.b)%7===1 || (p.a===4 && p.b%4) ? 1 : (p.a+p.b*3)%5===0 ? 2 : 0
  })
  const links=game?.Links || (peg?[[32,63],[63,94],[94,125],[125,156],[156,187],[92,109],[109,126],[126,113],[113,130]]:[])
  function legalPair(a,b) {
    const dx=a.a-b.a,dy=a.b-b.b,h=game.Height[a.id]
    return Math.max(Math.abs(dx),Math.abs(dy),Math.abs(dx+dy))===1 &&
      h===game.Height[b.id] && (h===0 || (h===1 && [board[a.id],board[b.id]].includes(player)))
  }
  function choose(id) {
    if (!stack) return play(id)
    if (first===null) return pick(id)
    if (first!==id) play(first,id)
    pick(null)
  }
  return <svg className="arena-board" viewBox={view} aria-label={modes[mode].title+' board'}>
    {links.map(([a,b])=><line key={a+'-'+b} x1={points[a].x} y1={points[a].y}
      x2={points[b].x} y2={points[b].y} stroke={colors[board[a]]} strokeWidth="3"/>)}
    {valid.map(pt=>{
      const {x,y,border,id,corner,a,b}=pt
      const active=enabled && (stack ? first===null ? valid.some(q=>legalPair(pt,q)) :
        first===id || legalPair(points[first],pt) : !board[id] && (!border || border===player))
      const stroke=first===id || game?.Path.includes(id) ? 'white' :
        active && first!==null ? '#67eafa' : corner?'#ffbc69':border?colors[border]:'#484848'
      return <g key={id} transform={`translate(${x} ${y})`} fill={colors[board[id]]}
        stroke={stroke} strokeWidth={stroke==='#484848'?.7:1.6}
        data-cell={game?id:undefined} className={active?'selectable':board[id]?'placed':''} role={active?'button':undefined}
        tabIndex={active?0:undefined} aria-label={String.fromCharCode(65+a)+(b+1)}
        onClick={()=>active && choose(id)} onKeyDown={e=>{
          if(active && ['Enter',' '].includes(e.key)){e.preventDefault();choose(id)}
        }}>
        {peg ? <><circle r="9.8" fill="transparent" stroke="none"/><circle r={board[id]?6:4}/></> :
          <polygon points={polygon}/>}
        {game?.Height[id]===2 && <circle r="5" stroke="#191927" fill="none"/>}
        {game?.Last===id && <circle r="2" stroke="none" fill="#10121b"/>}
      </g>
    })}
  </svg>
}
