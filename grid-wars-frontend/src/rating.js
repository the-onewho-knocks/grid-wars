const opponentRatings={easy:750,medium:1150,hard:1450,online:1000}
export const startingRating=1000

export function tier(score){
  if(score>=1600) return 'Master'
  if(score>=1400) return 'Diamond'
  if(score>=1200) return 'Gold'
  if(score>=1000) return 'Silver'
  return 'Bronze'
}

// Rebuild each ladder from completed games so a refresh cannot award points twice.
export function ratings(history){
  const games={},changes=new Map()
  for(const match of [...history].reverse()){
    const rival=opponentRatings[match.kind]
    if(!rival || !['Win','Loss','Draw'].includes(match.outcome)) continue
    const skill=games[match.mode]??={score:startingRating,best:startingRating,played:0}
    const actual=match.outcome==='Win'?1:match.outcome==='Draw'?.5:0
    const expected=1/(1+10**((rival-skill.score)/400))
    const delta=Math.round(32*(actual-expected))
    skill.score+=delta
    skill.played++
    skill.best=Math.max(skill.best,skill.score)
    changes.set(match.key,{delta,score:skill.score})
  }
  return {games,changes}
}
export function signed(value){
  return value>0?'+'+value:String(value)
}
