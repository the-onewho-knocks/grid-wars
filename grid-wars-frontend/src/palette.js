// Stable preview colors distinguish the games before a room assigns its own hues.
const previews={
  gridwars:['#19e1f3','#9872ff'],
  hex:['#dbff00','#ff2788'],
  crown:['#ffae31','#488fff'],
  delta:['#38efad','#ff6353'],
  spire:['#c875ff','#ffed80'],
  relay:['#ff476c','#41edee'],
}

export function previewStyle(mode){
  const [one,two]=previews[mode]
  return {'--seat-one':one,'--seat-two':two}
}

const wheel=['Coral','Orange','Gold','Lime','Green','Mint','Cyan','Azure','Blue','Violet','Magenta','Rose']

// The C# server generates a random room code, shared by both seats.
export function palette(code){
  if(!code) return {names:['','Lime','Pink'],style:{}}
  const start=parseInt(code,16)%360
  const opposite=(start+180)%360
  const name=h=>wheel[Math.round(h/30)%wheel.length]
  const color=h=>'hsl('+h+' 92% '+(h>=205 && h<=280?73:61)+'%)'
  return {
    names:['',name(start),name(opposite)],
    style:{'--seat-one':color(start),'--seat-two':color(opposite)}
  }
}
