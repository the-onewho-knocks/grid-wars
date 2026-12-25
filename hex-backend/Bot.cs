using System;
using System.Collections.Generic;
using System.Linq;

partial class Hex
{
    class Choice
    {
        public int A,B,Score;
    }

    static IEnumerable<Choice> Options(Match m,int p)
    {
        for(int i=0;i<m.Board.Length;i++)
        {
            if(m.Mode=="spire")
            {
                foreach(int j in m.Arena.Neighbors(i))
                    if(j>i && m.Arena.Legal(i,j,p)) yield return new Choice{A=i,B=j};
            }
            else if(m.Arena==null ? m.Board[i]==0 : m.Arena.Legal(i,0,p))
                yield return new Choice{A=i};
        }
    }

    // Evaluate connected span along each goal axis, counting only actual relay links.
    static int Progress(Match m,int p)
    {
        if (m.Mode=="gridwars") return 40*m.Board.Count(v=>v==p);
        int n=m.Arena==null?N:m.Arena.Size, best=0,total=0;
        var seen=new bool[m.Board.Length];
        var queue=new Queue<int>();
        for(int start=0;start<m.Board.Length;start++)
        {
            if (seen[start] || m.Board[start]!=p) continue;
            int loX=n,loY=n,loZ=2*n,hiX=0,hiY=0,hiZ=0,count=0;
            queue.Enqueue(start);
            seen[start]=true;
            while(queue.Count>0)
            {
                int i=queue.Dequeue(),x=i%n,y=i/n;
                count++;
                loX=Math.Min(loX,x);hiX=Math.Max(hiX,x);
                loY=Math.Min(loY,y);hiY=Math.Max(hiY,y);
                loZ=Math.Min(loZ,x+y);hiZ=Math.Max(hiZ,x+y);
                if(m.Arena==null)
                {
                    for(int d=0;d<6;d++)
                    {
                        int a=x+Directions[d,0],b=y+Directions[d,1],j=a+n*b;
                        if(a>=0 && a<n && b>=0 && b<n && !seen[j] && m.Board[j]==p)
                        { seen[j]=true; queue.Enqueue(j); }
                    }
                }
                else foreach(int j in m.Arena.Neighbors(i))
                {
                    if(seen[j] || m.Board[j]!=p) continue;
                    if(m.Mode=="relay" && !m.Arena.Links.Any(l=>l.Contains(i)&&l.Contains(j))) continue;
                    seen[j]=true; queue.Enqueue(j);
                }
            }
            int span=p==1?hiY-loY:hiX-loX;
            if(m.Mode=="delta") span=hiZ-loX-loY;
            if(m.Mode=="crown" || m.Mode=="spire") span=Math.Max(hiZ-loZ,Math.Max(hiX-loX,hiY-loY));
            best=Math.Max(best,span*24+count*5);
            total+=count*count;
        }
        return best+total;
    }

    static int Evaluate(Match m)
    {
        if (m.Winner!=0) return m.Winner==3?0:m.Winner==2?100000:-100000;
        return Progress(m,2)-Progress(m,1);
    }

    static Match After(Match m,Choice move,int p)
    {
        var next=m.Copy(p);
        return next.Apply(move.A,move.B)?next:null;
    }


    static readonly int[][] HexNeighbors=Enumerable.Range(0,N*N).Select(i=>
        Enumerable.Range(0,N*N).Where(j=>{
            int dx=i%N-j%N,dy=i/N-j/N;
            return Math.Max(Math.Abs(dx+dy),Math.Max(Math.Abs(dx),Math.Abs(dy)))==1;
        }).ToArray()).ToArray();

    // Weighted distance to each goal. Owned cells cost zero, empty cells cost one.
    static int Routes(Match m,int p)
    {
        var board=m.Board;
        int n=m.Arena==null?N:m.Arena.Size, size=board.Length;
        if(m.Mode=="gridwars") return Territory(board,n,p);
        bool relay=m.Mode=="relay", crown=m.Mode=="crown", delta=m.Mode=="delta";
        int goals=crown||m.Mode=="spire"?6:delta?3:2;
        var cost=new int[size];
        var mask=new int[size];
        int positional=0;
        for(int i=0;i<size;i++)
        {
            int x=i%n,y=i/n,axis=p==1?y:x;
            cost[i]=board[i]==p?0:board[i]==0?1:100;
            if(relay && board[i]==0 && !m.Arena.Legal(i,0,p)) cost[i]=100;
            mask[i]=goals==2?(axis==0?1:axis==n-1?2:0):m.Arena.Sides(i);
            if(board[i]!=p) continue;
            int center=delta?n/3:n/2;
            positional+=n-Math.Abs(x-center)-Math.Abs(y-center);
            if(m.Mode=="spire")
            {
                if(m.Arena.Height[i]==2) positional+=40;
                else if(m.Arena.Neighbors(i).Any(j=>board[j]==3-p && m.Arena.Height[j]==1))
                    positional-=8;
            }
            if(crown && (mask[i]&(mask[i]-1))!=0) positional+=24;
        }
        if(m.Mode=="hex" || delta || crown)
            positional+=Bridges(m,p);
        if(crown) positional+=CornerRoute(m,cost);
        var dist=new int[goals][];
        var queue=new Queue<int>();
        for(int k=0;k<goals;k++)
        {
            int bit=1<<k;
            var d=dist[k]=new int[size];
            for(int i=0;i<size;i++)
            {
                d[i]=100;
                if(cost[i]>=100 || (mask[i]&bit)==0 || (crown && mask[i]!=bit)) continue;
                d[i]=cost[i];queue.Enqueue(i);
            }
            while(queue.Count!=0)
            {
                int i=queue.Dequeue();
                foreach(int j in m.Arena==null?HexNeighbors[i]:m.Arena.Neighbors(i))
                {
                    if(d[i]+cost[j]>=d[j]) continue;
                    if(relay && !m.Arena.CanLink(i,j)) continue;
                    d[j]=d[i]+cost[j];queue.Enqueue(j);
                }
            }
        }
        int best=50,flex=0,ring=0;
        if(relay)
        {
            // Extend both ends of a link chain. A blocked crossing cannot be reopened.
            foreach(var pair in m.Arena.Links)
                if(board[pair[0]]==p) positional+=22;
        }
        for(int i=0;i<size;i++)
        {
            if(board[i]<0) continue;
            if(crown && mask[i]==0)
            {
                int stones=0;
                foreach(int j in m.Arena.Neighbors(i))
                    if(board[j]==p) stones++;
                    else if(board[j]!=0){stones=0;break;}
                ring=Math.Max(ring,stones*stones*stones);
            }
            if(cost[i]>=100) continue;
            int length=100;
            if(delta || crown)
            {
                int first=100,second=100,third=100;
                for(int k=0;k<goals;k++)
                {
                    int value=dist[k][i];
                    if(value<first){third=second;second=first;first=value;}
                    else if(value<second){third=second;second=value;}
                    else if(value<third)third=value;
                }
                length=first+second+third-2*cost[i];
            }
            else for(int k=0;k<goals/2;k++)
                length=Math.Min(length,dist[k][i]+dist[k+goals/2][i]-cost[i]);
            if(length<best){best=length;flex=0;}
            if(length==best) flex++;
        }
        // A near-complete path forces the other player to answer now.
        int pressure=best==1?430:best==2?85:0;
        if(m.Mode=="spire") pressure=0;
        return positional+pressure+ring*5-Math.Min(n+2,best)*160+Math.Min(flex,30)*2;
    }

    static int Territory(int[] board,int n,int p)
    {
        int score=0,flips=0,options=0,empty=0;
        for(int i=0;i<board.Length;i++)
        {
            int x=i%n,y=i/n;
            if(board[i]==p)
            {
                bool edge=x==0||x==n-1, rim=y==0||y==n-1;
                score+=edge&&rim?175:edge||rim?55:24;
            }
            if(board[i]!=0) continue;
            empty++;
            int gain=0;
            foreach(int d in Axes)
            {
                int count=0;
                for(int j=i+d;j>=0 && j<board.Length;j+=d)
                {
                    if(Math.Abs(d)==1 && j/n!=y) break;
                    if(board[j]==3-p){count++;continue;}
                    if(board[j]==p) gain+=count;
                    break;
                }
            }
            if(gain>0) options++;
            flips=Math.Max(flips,gain);
        }
        // Prefer stable territory early and the actual tile margin near the end.
        return score+flips*24+options*11+Math.Max(0,18-empty)*board.Count(c=>c==p)*4;
    }

    static readonly int[] Axes={1,-1,7,-7};

    // Two shared empty neighbors form a virtual bridge: if one is cut the other survives.
    static int Bridges(Match m,int p)
    {
        int score=0;
        for(int i=0;i<m.Board.Length;i++)
        {
            if(m.Board[i]!=p) continue;
            var near=m.Arena==null?HexNeighbors[i]:m.Arena.Neighbors(i);
            foreach(int a in near)
            {
                if(m.Board[a]!=0) continue;
                foreach(int j in m.Arena==null?HexNeighbors[a]:m.Arena.Neighbors(a))
                {
                    if(j<=i || m.Board[j]!=p || Array.IndexOf(near,j)>=0) continue;
                    var far=m.Arena==null?HexNeighbors[j]:m.Arena.Neighbors(j);
                    foreach(int b in near)
                        if(b>a && m.Board[b]==0 && Array.IndexOf(far,b)>=0)
                            score+=m.Mode=="hex" && Math.Abs(p==1?i/N-j/N:i%N-j%N)==2?40:25;
                }
            }
        }
        return score;
    }

    // Multi-source shortest path: fronts started at different corners meet at a bridge.
    static int CornerRoute(Match m,int[] cost)
    {
        var queue=new Queue<int>();
        int n=cost.Length,best=100;
        var owner=new int[n];
        var dist=new int[n];
        for(int i=0;i<n;i++)
        {
            int mask=m.Arena.Sides(i);
            dist[i]=100;
            if((mask&(mask-1))==0 || cost[i]>=100) continue;
            owner[i]=i+1;
            dist[i]=cost[i];
            queue.Enqueue(i);
        }
        while(queue.Count>0)
        {
            int i=queue.Dequeue();
            foreach(int j in m.Arena.Neighbors(i))
            {
                if(owner[j]!=0 && owner[i]!=owner[j]) best=Math.Min(best,dist[i]+dist[j]);
                if(dist[i]+cost[j]>=dist[j]) continue;
                dist[j]=dist[i]+cost[j];owner[j]=owner[i];queue.Enqueue(j);
            }
        }
        return best>7?0:(7-best)*85+(best==1?1100:best==2?200:0);
    }

    static int Utility(Match m,int side)
    {
        if(m.Winner!=0) return m.Winner==3?0:m.Winner==side?100000:-100000;
        return Routes(m,side)-Routes(m,3-side)+(Progress(m,side)-Progress(m,3-side))/2;
    }

    // Order both attacking moves and moves that deny the opponent a critical cell.
    static List<Choice> Rank(Match m)
    {
        int p=m.Turn;
        var choices=Options(m,p).ToList();
        var threats=Options(m,3-p).Where(x=>After(m,x,3-p).Winner==3-p).ToList();
        foreach(var move in choices)
        {
            var next=After(m,move,p);
            if(next.Winner==p) return new List<Choice>{move};
            move.Score=Utility(next,p);
            if(threats.Count!=0 && next.Winner==0 && next.Turn!=p &&
                threats.Any(x=>{var reply=After(next,x,3-p);return reply!=null && reply.Winner==3-p;}))
                move.Score-=50000;
        }
        return choices.OrderByDescending(x=>x.Score).ToList();
    }

    static int Minimax(Match m,int side,int depth,int alpha,int beta,long limit)
    {
        if(depth==0 || m.Winner!=0) return Utility(m,side);
        bool maximize=m.Turn==side;
        int value=maximize?int.MinValue:int.MaxValue;
        var ranked=Rank(m);
        if(Clock.ElapsedMilliseconds>=limit) throw new TimeoutException();
        foreach(var c in ranked.Take(m.Mode=="gridwars"?9:5))
        {
            var next=After(m,c,m.Turn);
            int score=Minimax(next,side,depth-1,alpha,beta,limit);
            if(maximize){value=Math.Max(value,score);alpha=Math.Max(alpha,value);}
            else {value=Math.Min(value,score);beta=Math.Min(beta,value);}
            if(beta<=alpha) break;
        }
        return value;
    }

    // Find setups with two different winning continuations. For placement games
    // the order of the two stones is immaterial. Links and stacks need both orders.
    static List<Choice> Forks(Match m,int p,List<Choice> options,long limit)
    {
        var forks=new List<Choice>();
        int minimum=m.Mode=="crown"?4:m.Mode=="relay"?6:m.Mode=="spire"?3:9;
        if(m.Board.Count(v=>v==p)<minimum) return forks;
        bool simple=m.Mode!="relay" && m.Mode!="spire";
        var counts=new int[options.Count];
        for(int i=0;i<options.Count;i++)
        {
            if(Clock.ElapsedMilliseconds>=limit) break;
            var next=After(m,options[i],p);
            if(next.Winner!=0) continue;
            var wins=new List<Choice>();
            if(simple)
            {
                for(int j=i+1;j<options.Count;j++)
                {
                    if(After(next,options[j],p).Winner!=p) continue;
                    counts[i]++; counts[j]++;
                }
            }
            else
            {
                foreach(var finish in Options(next,p))
                    if(After(next,finish,p).Winner==p) wins.Add(finish);
                if(wins.Count<2) continue;
                // One stack or crossing link can sometimes neutralize both threats.
                bool defended=false;
                if(next.Turn!=p) foreach(var block in Options(next,3-p))
                {
                    var reply=After(next,block,3-p);
                    if(reply.Winner!=0 || reply.Turn!=p ||
                        !wins.Any(w=>{var end=After(reply,w,p);return end!=null && end.Winner==p;}))
                    {defended=true;break;}
                }
                if(!defended) counts[i]=2;
            }
        }
        for(int i=0;i<counts.Length;i++) if(counts[i]>=2) forks.Add(options[i]);
        return forks;
    }

    // Full-width alpha-beta endgame: a corner bonus must never outweigh the final margin.
    static int FinishGrid(Match m,int side,int alpha,int beta,long limit)
    {
        if(Clock.ElapsedMilliseconds>=limit) throw new TimeoutException();
        if(m.Winner!=0) return 2*m.Board.Count(x=>x==side)-m.Board.Length;
        bool max=m.Turn==side;
        int value=max?-100:100;
        foreach(var move in Options(m,m.Turn))
        {
            var next=After(m,move,m.Turn);
            int score=FinishGrid(next,side,alpha,beta,limit);
            if(max){value=Math.Max(value,score);alpha=Math.Max(alpha,value);}
            else {value=Math.Min(value,score);beta=Math.Min(beta,value);}
            if(alpha>=beta) break;
        }
        return value;
    }

    static Choice Best(Match m,int side,bool hard)
    {
        long start=Clock.ElapsedMilliseconds,limit=start+(hard?1150:360);
        var ranked=Rank(m);
        var best=ranked.First();
        if(ranked.Count==1) return best;
        if(m.Mode=="gridwars" && ranked.Count<=(hard?8:6))
        {
            int margin=-100;
            try
            {
                foreach(var move in ranked)
                {
                    int score=FinishGrid(After(m,move,side),side,margin,100,limit);
                    if(score>margin){margin=score;best=move;}
                }
                return best;
            }
            catch(TimeoutException){return best;}
        }
        if(m.Mode!="gridwars")
        {
            var safe=ranked.Where(c=>c.Score>-40000).ToList();
            if(safe.Count>0) ranked=safe;
            if(ranked.Count==1) return ranked[0];
            var attack=Forks(m,side,ranked,start+(hard?270:90));
            if(attack.Count>0) return attack[0];
            var enemy=Options(m,3-side).ToList();
            var danger=Forks(m,3-side,enemy,start+(hard?530:170));
            if(danger.Count>0 && Clock.ElapsedMilliseconds<limit)
            {
                // Force a response ourselves, or occupy a key setup cell.
                foreach(var c in ranked)
                {
                    if(Clock.ElapsedMilliseconds>=limit) break;
                    var next=After(m,c,side);
                    if(Options(next,side).Any(x=>After(next,x,side).Winner==side)) c.Score+=30000;
                    foreach(var threat in danger)
                        if(After(next,threat,3-side)==null) c.Score+=20000;
                }
                ranked=ranked.OrderByDescending(c=>c.Score).ToList();
                best=ranked[0];
                if(best.Score>=15000) ranked=ranked.Where(c=>c.Score>=15000).ToList();
            }
        }
        int target=hard?(m.Mode=="gridwars"?7:5):(m.Mode=="gridwars"?4:3);
        if(m.Mode=="spire") target=hard?4:2;
        // Keep the last complete depth if the search budget is exhausted.
        for(int depth=2;depth<=target;depth++)
        {
            int alpha=int.MinValue;
            Choice candidate=best;
            try
            {
                foreach(var c in ranked.Take(hard?10:6).OrderByDescending(x=>x==best))
                {
                    int score=Minimax(After(m,c,side),side,depth-1,alpha,int.MaxValue,limit);
                    if(score>alpha){candidate=c;alpha=score;}
                    if(alpha==100000) return candidate;
                }
            }
            catch(TimeoutException){break;}
            if(alpha>-100000) best=candidate;
        }
        return best;
    }

    static Choice Choose(Match m)
    {
        if(m.Kind=="easy") return Options(m,2).OrderBy(x=>Guid.NewGuid()).First();
        return Best(m,2,m.Kind=="hard");
    }
}

