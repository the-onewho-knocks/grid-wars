using System;
using System.Linq;
using System.Collections.Generic;

// Coordinates use a square backing array. -1 marks holes outside the playing surface.
class Arena
{
    public string Mode, Result;
    public int Size;
    public int[] Board, Height, Path = new int[0];
    public List<int[]> Links = new List<int[]>();
    readonly int[][] neighbors;
    readonly int[] sides;
    readonly int r;

    public Arena(string mode)
    {
        Mode = mode;
        Size = mode=="gridwars" ? 7 : mode == "relay" ? 15 : mode == "delta" ? 11 : mode == "spire" ? 9 : 13;
        r = Size/2;
        Board = new int[Size*Size];
        Height = new int[Board.Length];
        sides = new int[Board.Length];
        neighbors = new int[Board.Length][];
        for (int i=0; i<Board.Length; i++)
        {
            int x=i%Size, y=i/Size, n=Size-1;
            bool outside = mode=="gridwars" ? false : mode=="relay" ? (x==0 || x==n) && (y==0 || y==n)
                : mode=="delta" ? x+y>n : x+y<r || x+y>3*r;
            if (outside) { Board[i]=-1; continue; }
            sides[i] = (x==0?1:0) | (y==0?2:0) | (x+y==3*r?4:0) |
                       (x==n?8:0) | (y==n?16:0) | (x+y==r?32:0);
            if (mode=="delta") sides[i]=(x==0?1:0)|(y==0?2:0)|(x+y==n?4:0);
        }
        for (int i=0;i<Board.Length;i++)
        {
            int cell=i;
            neighbors[i]=Enumerable.Range(0,Board.Length).Where(j=>{
                int dx=cell%Size-j%Size, dy=cell/Size-j/Size;
                return Board[j]>=0 && (mode=="relay" ? dx*dx+dy*dy==5 :
                    Math.Max(Math.Abs(dx+dy),Math.Max(Math.Abs(dx),Math.Abs(dy)))==1);
            }).ToArray();
        }
    }

    public Arena Copy()
    {
        var copy=(Arena)MemberwiseClone();
        copy.Board=(int[])Board.Clone();
        copy.Height=(int[])Height.Clone();
        copy.Links=new List<int[]>(Links);
        return copy;
    }

    public int[] Neighbors(int id) { return neighbors[id]; }

    public int Sides(int i) { return sides[i]; }

    public bool CanLink(int a,int b)
    {
        foreach (var link in Links)
            if (Crosses(a,b,link[0],link[1])) return false;
        return true;
    }

    void Capture(int a,int p)
    {
        foreach (var d in new[]{1,-1,Size,-Size})
        {
            var line=new List<int>();
            for (int j=a+d;j>=0 && j<Board.Length;j+=d)
            {
                if (Math.Abs(d)==1 && j/Size!=a/Size) break;
                if (Board[j]!=3-p)
                {
                    if (Board[j]==p) foreach (var cell in line) Board[cell]=p;
                    break;
                }
                line.Add(j);
            }
        }
    }

    int Orient(int a,int b,int c)
    {
        return (b%Size-a%Size)*(c/Size-a/Size)-(b/Size-a/Size)*(c%Size-a%Size);
    }

    bool Crosses(int a,int b,int c,int d)
    {
        return Orient(a,b,c)*Orient(a,b,d)<0 && Orient(c,d,a)*Orient(c,d,b)<0;
    }

    public bool Legal(int a,int b,int p)
    {
        if (a<0 || a>=Board.Length || Board[a]<0) return false;
        if (Mode=="spire")
            return neighbors[a].Contains(b) && Height[a]==Height[b] &&
                (Height[a]==0 || (Height[a]==1 && (Board[a]==p || Board[b]==p)));
        if (Board[a]!=0) return false;
        if (Mode!="relay") return true;
        int t=p==1 ? a%Size : a/Size;
        return t>0 && t<Size-1;
    }

    public bool CanPlay(int p)
    {
        for (int i=0;i<Board.Length;i++)
            if (Mode=="spire" ? neighbors[i].Any(j=>Legal(i,j,p)) : Legal(i,0,p)) return true;
        return false;
    }

    public bool Move(int a,int b,int p)
    {
        if (!Legal(a,b,p)) return false;
        Board[a]=p;
        Height[a]++;
        if (Mode=="gridwars") { Capture(a,p); return true; }
        if (Mode=="spire") { Board[b]=p; Height[b]++; }
        if (Mode=="relay")
            foreach (int j in neighbors[a])
                if (Board[j]==p && !Links.Any(l=>Crosses(a,j,l[0],l[1])))
                    Links.Add(new[]{a,j});

        var group=new HashSet<int>{a};
        var queue=new Queue<int>();
        queue.Enqueue(a);
        int edges=0, corners=0;
        while (queue.Count>0)
        {
            int i=queue.Dequeue(), mask=sides[i];
            if (Mode=="crown" && (mask & (mask-1))!=0) corners++;
            else edges|=mask;
            foreach (int j in neighbors[i])
            {
                if (Board[j]!=p || group.Contains(j)) continue;
                if (Mode=="relay" && !Links.Any(l=>l.Contains(i) && l.Contains(j))) continue;
                group.Add(j);
                queue.Enqueue(j);
            }
        }
        if (Mode=="crown")
        {
            if (corners>=2) Result="Bridge";
            else if (Enumerable.Range(0,6).Count(k=>(edges & (1<<k))!=0)>=3) Result="Fork";
            else if (group.Count>=6 && Ring(group)) Result="Ring";
        }
        if (Mode=="delta" && edges==7) Result="Three sides";
        if (Mode=="spire" && (edges & (edges>>3) & 7)!=0) Result="Summit";
        if (Mode=="relay" && (edges & (p==1?18:9))==(p==1?18:9)) Result="Relay";
        if (Result!=null) Path=group.ToArray();
        return true;
    }

    // Flood from the rim. An enclosed friendly cell also counts if none of
    // its neighbors is reachable from outside without crossing the group.
    bool Ring(HashSet<int> group)
    {
        var outside=new HashSet<int>();
        var queue=new Queue<int>();
        for (int i=0;i<Board.Length;i++)
            if (sides[i]!=0 && !group.Contains(i)) { outside.Add(i); queue.Enqueue(i); }
        while (queue.Count>0)
            foreach (int j in neighbors[queue.Dequeue()])
                if (!group.Contains(j) && outside.Add(j)) queue.Enqueue(j);
        for (int i=0;i<Board.Length;i++)
            if (Board[i]>=0 && sides[i]==0 && !outside.Contains(i) &&
                !neighbors[i].Any(outside.Contains)) return true;
        return false;
    }
}

