using System;
using System.Linq;
partial class Hex
{
    static void Check(string mode, int[] stones, bool block)
    {
        var m=new Match(mode,"hard");
        int player=block?1:2;
        for(int i=0;i<stones.Length;i++)
        {
            m.Turn=player;
            int id=stones[i], second=mode=="spire"?stones[++i]:-1;
            if(!m.Apply(id,second)||m.Winner!=0) throw new Exception("Invalid test position "+mode);
        }
        m.Turn=2;
        if(!Options(m,player).Any(c=>After(m,c,player).Winner==player)) throw new Exception("Missing threat "+mode);
        foreach(bool hard in new[]{false,true})
        {
            var next=After(m,Best(m,2,hard),2);
            if(block ? Options(next,1).Any(c=>After(next,c,1).Winner==1) : next.Winner!=2)
                throw new Exception("Failed "+mode+" "+(block?"defense":"win"));
        }
        Console.WriteLine(mode+" "+(block?"block":"win")+" passed");
    }

    public static void Tactics()
    {
        foreach(bool block in new[]{true,false})
        {
            Check("hex",Enumerable.Range(0,11).Where(i=>i!=5).Select(i=>block?i*11+5:55+i).ToArray(),block);
            Check("crown",new[]{85,97,96,83,71},block);
            Check("crown",new[]{6,7,8,9,10,11},block);
            Check("delta",new[]{0,1,2,3,4,6,7,8,9,10},block);
            Check("relay",block?new[]{3,34,65,127,158,189,220}:new[]{45,62,79,113,130,147,164},block);
        }
        Check("spire",new[]{36,37,38,39,40,41,42,43},false);
        var fork=new Match("hex","medium");
        foreach(int id in new[]{55,56,57,58,50,51,52,53,54})
        {fork.Turn=2;fork.Apply(id,-1);}
        fork.Turn=2;
        var setup=After(fork,Best(fork,2,false),2);
        if(Options(setup,2).Count(x=>After(setup,x,2).Winner==2)<2)throw new Exception("Fork");
        Console.WriteLine("Double threat passed");
        var grid=new Match("gridwars","hard");
        for(int i=0;i<42;i++) grid.Apply(i,-1);
        var move=Best(grid,grid.Turn,true);
        int side=grid.Turn;
        var best=Options(grid,side).Max(c=>FinishGrid(After(grid,c,side),side,-100,100,long.MaxValue));
        if(FinishGrid(After(grid,move,side),side,-100,100,long.MaxValue)!=best)throw new Exception("Grid endgame");
        Console.WriteLine("Grid Wars endgame passed");
    }
}

