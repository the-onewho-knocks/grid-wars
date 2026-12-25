import Auth,{auth} from './Auth.jsx'
import {account,setAccount} from './history.js'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import {modes} from './Arena.jsx'
import GridWars from './GridWars.jsx'
import Hex from './Hex.jsx'
import Menu from './Menu.jsx'
import './arcade.css'
import './auth.css'

const games={
  gridwars:{title:'Grid Wars',label:'SHARED GRID · 1V1',summary:'Join the shared battlefield or capture territory in a duel.'},
  hex:{title:'Hex',label:'1 VS 1 · TURN-BASED',summary:'Connect opposite sides of the board before your rival does.'},
  crown:modes.crown,delta:modes.delta,spire:modes.spire,relay:modes.relay,
}

const root=createRoot(document.getElementById('root'))
function renderMode() {
  const mode=location.hash.slice(1)
  const isAuth=mode==='signup'||mode==='login'
  const page=isAuth && !account()?<Auth key={mode} signup={mode==='signup'}/>:mode==='classic'?<GridWars/>:Object.hasOwn(games,mode)?<Hex key={mode} mode={mode}/>:<Menu games={games}/>
  if(mode!=='games') window.scrollTo(0,0)
  root.render(<StrictMode>{page}</StrictMode>)
}
auth('session').then(setAccount).catch(()=>setAccount(null)).finally(()=>{
  window.addEventListener('hashchange', renderMode)
  renderMode()
})
