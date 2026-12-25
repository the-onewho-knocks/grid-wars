import {useEffect,useRef,useState} from 'react'
import './touch.css'

let audio, bus
let muted=localStorage.getItem('gw-muted')==='1'
function unlock(){
  if(muted || !window.AudioContext) return
  if(!audio){
    audio=new AudioContext()
    bus=audio.createGain()
    bus.gain.value=.62
    bus.connect(audio.destination)
  }
  if(audio.state==='suspended') audio.resume().catch(()=>{})
}

export function Mute(){
  const [off,setOff]=useState(muted)
  useEffect(()=>{
    document.addEventListener('pointerdown',unlock)
    document.addEventListener('keydown',unlock)
    return ()=>{
      document.removeEventListener('pointerdown',unlock)
      document.removeEventListener('keydown',unlock)
    }
  },[])
  return <button className="gw-sound" aria-pressed={off} aria-label={off?'Unmute':'Mute'} onClick={()=>{
    muted=!muted
    setOff(muted)
    localStorage.setItem('gw-muted',muted?'1':'0')
    unlock()
    if(bus) bus.gain.setTargetAtTime(muted?0:.62,audio.currentTime,.008)
  }}>{off?'Sound off':'Sound on'}</button>
}

// Damped resonances with a short transient and a slower ceramic tail.
function sound(victory,delay){
  if(muted || audio?.state!=='running') return
  const pitch=.965+Math.random()*.07
  const at=audio.currentTime+delay/1000
  function tone(hz,volume,duration,sweep=1,attack=.003){
    const osc=audio.createOscillator(),gain=audio.createGain()
    osc.frequency.setValueAtTime(hz*pitch,at)
    osc.frequency.exponentialRampToValueAtTime(hz*pitch*sweep,at+duration*.4)
    gain.gain.setValueAtTime(.0001,at)
    gain.gain.exponentialRampToValueAtTime(volume,at+attack)
    gain.gain.exponentialRampToValueAtTime(.0001,at+duration)
    osc.connect(gain).connect(bus)
    osc.start(at);osc.stop(at+duration+.01)
  }
  if(victory){
    for(const hz of [220,275,330,440]) tone(hz,.062,1.6,1,.05)
    return
  }
  tone(480,.21,.135,.46)
  tone(1060,.085,.074,.78)
  tone(2430,.038,.032,.9)

}

// Sample an underdamped spring with a small initial downward impulse.
const drop=Array.from({length:37},(_,i)=>{
  const t=i/60, displacement=i===36?0:Math.exp(-10*t)*Math.cos(23*t)
  return {translate:'0 '+(-11*displacement)+'px',scale:String(1+.23*displacement)}
})
export function useTouch(mode,game,bot=false){
  const previous=useRef(null)
  useEffect(()=>{
    const old=previous.current
    previous.current=game
    if(!old || !game) return
    const board=game.Board
    const changed=[]
    board.forEach((p,i)=>{
      if(p && p!==-1 && (p!==old.Board[i] || game.Height?.[i]!==old.Height?.[i])) changed.push(i)
    })
    const animate=!matchMedia('(prefers-reduced-motion: reduce)').matches
    const cell=i=>document.querySelector('[data-cell="'+i+'"]')
    if(changed.length && changed.length<40){
      const groups=mode==='classic'?[changed]:[1,2].map(p=>changed.filter(i=>board[i]===p))
      groups.forEach(ids=>{
        if(!ids.length) return
        const delay=bot && board[ids[0]]===2 && groups[0].length?240:0
        if(animate) for(const id of ids){
          cell(id)?.animate(drop,{duration:600,delay,fill:'backwards'})
        }
        sound(false,delay+45)
      })
    }
    if(game.Winner && game.Winner!==3 && !old.Winner){
      sound(true,420)
    }
  },[game,mode,bot])
}
