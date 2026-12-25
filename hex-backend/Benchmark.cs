using System;
using System.Linq;
using System.Diagnostics;
partial class Hex {
    public static void Bench(){
        foreach(bool hard in new[]{false,true}) foreach(var mode in Modes){
            int wins=0,loss=0,peak=0,moves=0;
            foreach(int side in new[]{1,2}){
                var m=new Match(mode,hard?"hard":"medium");
                while(m.Winner==0 && m.Moves<225){
                    Choice c;
                    if(m.Turn==side){
                        var watch=Stopwatch.StartNew();
                        c=Best(m,side,hard);
                        peak=Math.Max(peak,(int)watch.ElapsedMilliseconds);
                    } else c=Baseline(m,m.Turn,hard);
                    if(!m.Apply(c.A,c.B)) throw new Exception("illegal");
                }
                moves+=m.Moves;
                if(m.Winner==side) wins++;
                if(m.Winner==3-side) loss++;
            }
            Console.WriteLine("{0} {1} W{2} L{3} moves {4} peak {5}ms",mode,hard?"hard":"medium",wins,loss,moves,peak);
        }
    }
    static Choice Baseline(Match m,int p,bool hard){
        int q=3-p,sign=p==2?1:-1;
        var choices=Options(m,p).OrderBy(x=>Guid.NewGuid()).ToList();
        var threats=Options(m,q).Where(x=>After(m,x,q).Winner==q).ToList();
        foreach(var move in choices){
            var next=After(m,move,p);
            if(next.Winner==p)return move;
            move.Score=sign*Evaluate(next);
            if(threats.Count>0 && threats.All(x=>{var reply=After(next,x,q);return reply==null || reply.Winner!=q;})) move.Score+=50000;
        }
        var ranked=choices.OrderByDescending(x=>x.Score).ToList();
        var best=ranked[0];
        if(!hard)return best;
        int alpha=int.MinValue;
        foreach(var move in ranked.Take(8)){
            var next=After(m,move,p);
            int worst=sign*Evaluate(next);
            if(next.Turn==q && next.Winner==0){
                worst=int.MaxValue;
                foreach(var reply in Options(next,q)){
                    worst=Math.Min(worst,sign*Evaluate(After(next,reply,q)));
                    if(worst<=alpha)break;
                }
            }
            if(worst>alpha){best=move;alpha=worst;}
        }
        return best;
    }
}
