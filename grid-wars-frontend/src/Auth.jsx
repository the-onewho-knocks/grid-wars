import {useState} from 'react'
import {activeProfile, records, syncResult, setAccount, account} from './history.js'

export async function auth(action,body){
  const response=await fetch('/api/auth/'+action,{
    method:body?'POST':'GET',credentials:'same-origin',
    headers:{'Content-Type':'application/json','X-Grid-Wars':'1'},
    body:body?JSON.stringify(body):undefined
  })
  if(!response.headers.get('content-type')?.includes('application/json'))throw Error('Account service unavailable. Try again later.')
  const data=await response.json()
  if(!response.ok)throw Error(data.error||'Account request failed.')
  return data.user
}

export function AccountNav(){
  const [error,setError]=useState('')
  async function logout(){
    try{
      await auth('logout',{})
      setAccount(null)
      location.hash='login'
    }catch(e){setError(e.message)}
  }
  if(account())return <><button onClick={logout}>Log out</button>{error && <output role="alert">{error}</output>}</>
  return <><a href="#login">Log in</a><a className="signup-link" href="#signup">Sign up</a></>
}

function Artwork({signup}){
  const pattern=signup?['11000002','01100022','00100220','00112200','00021100','00200110','02200010','22000011']:
    ['01000020','01100220','00100200','00012200','00221100','02200100','02000110','20000001']
  return <svg className="auth-art" viewBox="0 0 240 154" aria-hidden="true">
    <g transform="translate(120 5) scale(1 .64) rotate(45)">
      {pattern.map((row,y)=>row.split('').map((v,x)=>
        <rect key={x} x={x*20} y={y*20} width="17" height="17" rx="1.5"
          fill={['#272724','#dbff00','#ff327d'][v]} style={{'--delay':(x+y)*35+'ms'}}/>))}
    </g>
  </svg>
}

export default function Auth({signup}){
  const guest=activeProfile()
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const [visible,setVisible]=useState(false)
  const completed=signup && guest?records(guest.id).filter(m=>m.outcome):[]
  async function submit(event){
    event.preventDefault()
    const form=new FormData(event.currentTarget)
    const password=form.get('password')
    if(signup && password!==form.get('confirm')){setError('The passwords do not match.');return}
    setBusy(true);setError('')
    try{
      const user=await auth(signup?'signup':'login',{name:form.get('name'),email:form.get('email'),password})
      setAccount(user)
      if(form.has('copy'))for(const result of completed){
        localStorage.setItem('gw-match:'+user.id+':'+result.key,JSON.stringify(result)); syncResult(user.id,result)
      }
      location.hash=''
    }catch(e){setError(e.message);setBusy(false)}
  }
  return <main className="games auth-screen">
    <header>
      <a href="#" className="wordmark"><span className="pixel-logo"/>Grid Wars</a>
      <nav><a href="#">← All games</a><i>/</i><a href={signup?'#login':'#signup'}>{signup?'Log in':'Sign up'}</a></nav>
    </header>
    <div className="auth-columns">
      <section>
        <small>Grid Wars &nbsp; / &nbsp; 06 strategy games</small>
        <h1>{signup?'Sharpen':'Make'}{' '}<br/>{signup?'your':'your next'}{' '}<br/>{signup?'strategy':'move'}<em>.</em></h1>
        <Artwork signup={signup}/>
      </section>
      <div className="auth-side">
        <form onSubmit={submit}>
          <small>{signup?'New player':'Welcome back'}</small>
          <h2>{signup?'Sign up':'Log in'}</h2>
          {signup && <label>Player name<input name="name" autoComplete="nickname" placeholder="Your callsign" maxLength={24} defaultValue={guest?.name||''} required/></label>}
          <label>Email<input name="email" autoComplete="username" type="email" placeholder="you@example.com" maxLength={254} required/></label>
          <label htmlFor="gw-pass">Password</label>
          <div className="secret-field">
            <input id="gw-pass" name="password" type={visible?'text':'password'} autoComplete={signup?'new-password':'current-password'}
              placeholder={signup?'At least 12 characters':'Enter password'} minLength={signup?12:1} maxLength={256} required/>
            <button type="button" aria-pressed={visible} onClick={()=>setVisible(!visible)}>{visible?'Hide':'Show'}</button>
          </div>
          {signup && <label>Confirm password<input name="confirm" type={visible?'text':'password'} autoComplete="new-password" placeholder="Repeat password" required/></label>}
          {!!completed.length && <label className="copy-history"><input type="checkbox" name="copy"/>Copy {guest.name}’s {completed.length} saved results to this profile</label>}
          <p className="auth-info">Sign in to sync completed matches and ratings.</p>
          {error && <output role="alert">{error}</output>}
          <button className="submit-auth" disabled={busy}>{busy?'Please wait…':signup?'Create account':'Log in'}<span aria-hidden="true">→</span></button>
          <p>{signup?'Already have an account?':'New to Grid Wars?'} <a href={signup?'#login':'#signup'}>{signup?'Log in':'Sign up'}</a></p>
        </form>
      </div>
    </div>
  </main>
}
