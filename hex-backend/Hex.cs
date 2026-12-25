using System;
using System.Collections.Generic;
using System.Linq;

using System.Net;

using System.Diagnostics;
partial class Hex
{
    const int N = 11;
    static readonly int[,] Directions = { {1,0}, {-1,0}, {0,1}, {0,-1}, {1,-1}, {-1,1} };

    static int[] Connection(int[] board, int player)
    {
        var queue = new Queue<int>();
        var parent = Enumerable.Repeat(-2, board.Length).ToArray();
        for (int i = 0; i < N; i++)
        {
            int start = player == 1 ? i : i*N;
            if (board[start] != player) continue;
            parent[start] = -1;
            queue.Enqueue(start);
        }
        while (queue.Count > 0)
        {
            int cell = queue.Dequeue(), x = cell % N, y = cell / N;
            if ((player == 1 ? y : x) == N-1)
            {
                var path = new List<int>();
                for (int i = cell; i != -1; i = parent[i]) path.Add(i);
                return path.ToArray();
            }
            for (int d = 0; d < 6; d++)
            {
                int col = x + Directions[d,0], row = y + Directions[d,1];
                if (col < 0 || row < 0 || col >= N || row >= N) continue;
                int next = row*N + col;
                if (board[next] != player || parent[next] != -2) continue;
                parent[next] = cell;
                queue.Enqueue(next);
            }
        }
        return new int[0];
    }


    class Match
    {
        public string Mode, Kind, Reason;
        public Arena Arena;
        public string[] Keys = { Token(), null };
        public string[] Callsigns = new string[2];
        public int[] Board = new int[N*N], Path = new int[0];
        public int Turn=1, Winner, Last=-1, Moves;
        public long Started, Finished;
        public long[] Offers=new long[2];
        public object[] Rematch=new object[2];
        public long[] Time = {90000,90000}, Seen = {0,0};
        public long Updated=Clock.ElapsedMilliseconds;
        public bool Bot { get { return Kind=="easy" || Kind=="medium" || Kind=="hard"; } }

        public Match(string mode,string kind)
        {
            Mode=mode;
            Kind=kind;
            if (mode!="hex")
            {
                Arena=new Arena(mode);
                Board=Arena.Board;
                Time=new long[]{180000,180000};
            }
            if (kind!="private") Start();
        }

        public void Start()
        {
            Keys[1]=Token();
            Started=Seen[0]=Seen[1]=Updated=Clock.ElapsedMilliseconds;
        }

        public void Tick(long now,int seat)
        {
            if (Keys[1]!=null && Winner==0)
            {
                long deadline=Updated+Time[Turn-1];
                if (Kind=="online" || Kind=="private")
                {
                    int absent=Seen[0]<Seen[1]?0:1;
                    long lost=Seen[absent]+20000;
                    if (lost<=now && lost<deadline)
                    {
                        Finished=lost; Winner=2-absent;
                        Reason="Disconnected";
                    }
                }
                if (Winner==0)
                {
                    Time[Turn-1]=Math.Max(0,deadline-now);
                    if (Time[Turn-1]==0) { Finished=deadline; Winner=3-Turn; Reason="Time expired"; }
                }
            }
            Seen[seat]=Updated=now;
        }

        public bool Apply(int id,int second)
        {
            if (Arena==null)
            {
                if (id>=N*N || id<0 || Board[id]!=0) return false;
                Board[id]=Turn;
                Path=Connection(Board,Turn);
            }
            else
            {
                if (!Arena.Move(id,second,Turn)) return false;
                Path=Arena.Path;
            }
            Moves++;
            Last=id;
            Time[Turn-1]+=2000;
            if (Path.Length>0) Winner=Turn;
            else if (Mode=="gridwars" && !Board.Contains(0))
            {
                Winner=Board.Count(v=>v==1)>Board.Length/2?1:2;
                Reason="Territory";
            }
            else if (Arena==null || Arena.CanPlay(3-Turn)) Turn=3-Turn;
            else if (!Arena.CanPlay(Turn)) Winner=3;
            return true;
        }

        public Match Copy(int player)
        {
            var clone=(Match)MemberwiseClone();
            clone.Turn=player;
            clone.Time=(long[])Time.Clone();
            if (Arena!=null) clone.Arena=Arena.Copy();
            clone.Board=Arena==null?(int[])Board.Clone():clone.Arena.Board;
            return clone;
        }
    }

    static string Token() { return Guid.NewGuid().ToString("N"); }
    static readonly Stopwatch Clock=Stopwatch.StartNew();
    static readonly Dictionary<string,Match> Rooms=new Dictionary<string,Match>();
    static readonly string[] Modes={"hex","gridwars","crown","spire","delta","relay"};

    static string Register(Match game)
    {
        lock(Rooms)
        {
            long now=Clock.ElapsedMilliseconds;
            foreach (var stale in Rooms.Where(r=>now-r.Value.Updated>1800000).ToArray())
                Rooms.Remove(stale.Key);
            if (Rooms.Count>=1000) return null;
            string code;
            do { code=Token().Substring(0,8); } while (Rooms.ContainsKey(code));
            Rooms.Add(code,game);
            return code;
        }
    }

    static object Seat(Match m,string code,int index)
    {
        return new {code,key=m.Keys[index],player=index+1,kind=m.Kind};
    }

    static string Callsign(HttpRequest req)
    {
        var name=req.Query["callsign"].ToString().Trim();
        return name.Length<=16 && System.Text.RegularExpressions.Regex.IsMatch(name,
            @"\A[\p{L}\p{N}][\p{L}\p{N}\p{M} _-]{1,15}\z") ? name : null;
    }

    static object Handle(HttpRequest req)
    {
        if (req.Method!="POST" || req.Headers["X-Hex"]!="1") return null;
        string action=req.Path.Value.Split('/').Last(), code=req.Query["room"];
        string mode=req.Query["mode"].FirstOrDefault()??"hex";
        if (!Modes.Contains(mode)) return null;
        if (action=="create")
        {
            string kind=req.Query["kind"].FirstOrDefault()??"private";
            if (!new[]{"private","local","easy","medium","hard"}.Contains(kind)) return null;
            var game=new Match(mode,kind);
            if(kind=="private"){
                game.Callsigns[0]=Callsign(req);
                if(game.Callsigns[0]==null)return null;
            }
            code=Register(game);
            return code==null?null:Seat(game,code,0);
        }
        Match m;
        lock(Rooms) if (code==null || !Rooms.TryGetValue(code,out m) || m.Mode!=mode) return null;
        lock(m)
        {
            if (action=="join" && m.Kind=="private" && m.Keys[1]==null && m.Winner==0)
            {
                var name=Callsign(req);
                if(name==null)return null;
                m.Callsigns[1]=name;
                m.Start();
                return Seat(m,code,1);
            }
            string key=req.Headers["X-Player"].FirstOrDefault();
            int seat=Array.IndexOf(m.Keys,key);
            if (key==null || seat<0) return null;
            m.Tick(Clock.ElapsedMilliseconds,seat);
            if (action=="rematch" || action=="withdraw")
            {
                if (m.Winner==0 || m.Bot || m.Kind=="local") return null;
                if (m.Rematch[seat]!=null) return new {ticket=m.Rematch[seat]};
                m.Offers[seat]=action=="withdraw"?0:m.Updated+5000;
                if (action=="rematch" && m.Offers[1-seat]>m.Updated)
                {
                    var next=new Match(mode,m.Kind);
                    next.Callsigns=new[]{m.Callsigns[1],m.Callsigns[0]};
                    if (m.Kind=="private") next.Start();
                    var nextCode=Register(next);
                    if (nextCode==null) return null;
                    for(int i=0;i<2;i++) m.Rematch[i]=Seat(next,nextCode,1-i);
                }
                return new {ticket=m.Rematch[seat]};
            }
            if (action=="leave" && m.Winner==0)
            {
                m.Winner=2-seat;
                m.Reason="Opponent left";
            }
            else if (action=="move")
            {
                int id,second;
                if (!int.TryParse(req.Query["second"],out second)) second=-1;
                if (m.Keys[1]==null || m.Winner!=0 || (m.Kind!="local" && seat+1!=m.Turn) ||
                    !int.TryParse(req.Query["id"],out id) || !m.Apply(id,second)) return null;
            }
            else if (action!="state" && action!="leave") return null;
            // At most one reply per request, even when a player must skip a turn.
            if (m.Bot && m.Turn==2 && m.Winner==0)
            {
                var move=Choose(m);
                m.Tick(Clock.ElapsedMilliseconds,seat);
                if (m.Winner==0) m.Apply(move.A,move.B);
            }
            if (m.Winner!=0 && m.Finished==0) m.Finished=m.Updated;
            long duration=m.Keys[1]==null?0:(m.Winner==0?m.Updated:m.Finished)-m.Started;
            bool away=(m.Kind=="private" || m.Kind=="online") && m.Keys[1]!=null &&
                m.Winner==0 && m.Updated-m.Seen[1-seat]>5000;
            return new {Callsigns=m.Callsigns.ToArray(),m.Moves,Duration=duration,m.Board,m.Path,m.Time,m.Turn,m.Winner,m.Last,Ready=m.Keys[1]!=null,
                Away=away,Height=m.Arena==null?null:m.Arena.Height,Links=m.Arena==null?null:m.Arena.Links,
                Result=m.Reason ?? (m.Arena==null?null:m.Arena.Result)};
        }
    }

    public static void Map(WebApplication app)
    {
        foreach(var prefix in new[]{"/api/hex","/api/duel"})
            app.MapPost(prefix+"/{action}", (HttpRequest req) => {
                var value=Handle(req);
                return Results.Text(Serialize(value),"application/json",statusCode:value==null?409:200);
            });
        app.MapGet("/api/queue/", QueuePlayer);
    }
}
