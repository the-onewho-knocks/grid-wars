using Microsoft.AspNetCore.SignalR;
using System.Text.Json;
using System.Text.RegularExpressions;

record Round(int Id,string Body);
record Registration(string Name,string Color);
record Capture(int TileId,string UserId);
class LiveBoard : Hub {}
class Battle(IServiceScopeFactory scopes,IHubContext<LiveBoard> hub):BackgroundService {
    class Participant {
        public string Name {get;set;}
        public string Color {get;set;}
        public string Token {get;set;}
        public int Claims {get;set;}
        public int Steals {get;set;}
        public DateTime Next {get;set;}
    }
    class Board {
        public Dictionary<string,Participant> Players {get;set;}=new();
        public Dictionary<int,string> Tiles {get;set;}=new();
        public DateTime? Reset {get;set;}
        public object[] Rankings()=>Tiles.Values.GroupBy(id=>id).OrderByDescending(g=>g.Count())
            .Select(g=>new {userId=g.Key,name=Players[g.Key].Name,color=Players[g.Key].Color,count=g.Count()}).ToArray();
        public object End() {
            var rankings=Rankings();
            return new {type="game_over",winner=rankings[0],rankings,resetIn=Math.Max(1,(int)Math.Ceiling((Reset.Value-DateTime.UtcNow).TotalSeconds))};
        }
    }
    readonly object gate=new();
    Board board=new();
    void Save(Board updated) {
        using var scope=scopes.CreateScope();
        var db=scope.ServiceProvider.GetRequiredService<GameDb>();
        var row=new Round(1,JsonSerializer.Serialize(updated));
        if(db.Rounds.Any()) db.Rounds.Update(row);
        else db.Rounds.Add(row);
        db.SaveChanges();
        board=updated;
    }
    Board Copy()=>JsonSerializer.Deserialize<Board>(JsonSerializer.Serialize(board));
    public override Task StartAsync(CancellationToken ct) {
        using var scope=scopes.CreateScope();
        var row=scope.ServiceProvider.GetRequiredService<GameDb>().Rounds.Find(1);
        if(row!=null) board=JsonSerializer.Deserialize<Board>(row.Body);
        return base.StartAsync(ct);
    }
    protected override async Task ExecuteAsync(CancellationToken ct) {
        using var timer=new PeriodicTimer(TimeSpan.FromMilliseconds(500));
        while(await timer.WaitForNextTickAsync(ct)) {
            lock(gate) {
                if(!(board.Reset<=DateTime.UtcNow)) continue;
                Save(new Board());
            }
            await hub.Clients.All.SendAsync("event",new {type="new_game"},ct);
        }
    }
    IResult Register(Registration input) {
        if(input.Name?.Trim() is not {Length:>0 and <=40} || !Regex.IsMatch(input.Color??"",@"\A#[a-fA-F0-9]{6}\z"))
            return Results.BadRequest();
        lock(gate) {
            if(board.Reset!=null || board.Players.Count>=5000) return Results.Conflict();
            var updated=Copy();
            var id=Guid.NewGuid().ToString("N");
            var token=Guid.NewGuid().ToString("N");
            updated.Players[id]=new Participant{Name=input.Name.Trim(),Color=input.Color,Token=token};
            Save(updated);
            return Results.Json(new {id,token});
        }
    }
    async Task<IResult> Claim(Capture move,HttpRequest request) {
        var id=move.TileId;
        var ownerId=move.UserId;
        object end=null, update;
        lock(gate) {
            if(id<1 || id>1000 || ownerId==null || board.Reset!=null) return Results.BadRequest();
            if(!board.Players.TryGetValue(ownerId,out var player) || player.Token!=request.Headers["X-Battle-Token"])
                return Results.Unauthorized();
            var remaining=(player.Next-DateTime.UtcNow).TotalSeconds;
            if(remaining>0) return Results.Json(new {remaining},statusCode:429);
            var previousOwner=board.Tiles.GetValueOrDefault(id);
            var stolen=previousOwner!=null;
            if(previousOwner==ownerId) return Results.Text("Already owned",statusCode:409);
            if(stolen && player.Claims/5<=player.Steals) return Results.Text("Claim more tiles to steal",statusCode:409);
            var updated=Copy();
            player=updated.Players[ownerId];
            if(stolen) player.Steals++; else player.Claims++;
            player.Next=DateTime.UtcNow.AddSeconds(2);
            updated.Tiles[id]=ownerId;
            update=new {type="tile_update",id,ownerId,previousOwner,stolen};
            if(updated.Tiles.Count==1000) {
                updated.Reset=DateTime.UtcNow.AddSeconds(20);
                end=updated.End();
            }
            Save(updated);
        }
        await hub.Clients.All.SendAsync("event",update);
        if(end!=null) await hub.Clients.All.SendAsync("event",end);
        return Results.Json(update);
    }
    public static void Map(WebApplication app) {
        var group=app.MapGroup("/api/classic");
        group.MapHub<LiveBoard>("/live");
        group.MapPost("/register",(Battle b,Registration input)=>b.Register(input));
        group.MapPost("/capture",(Battle b,Capture move,HttpRequest req)=>b.Claim(move,req));
        group.MapGet("/tiles",(Battle b)=> {
            lock(b.gate) return Results.Json(b.board.Tiles.Select(t=>new {id=t.Key,ownerId=t.Value}).ToArray());
        });
        group.MapGet("/leaderboard",(Battle b)=> {
            lock(b.gate) return Results.Json(b.board.Rankings());
        });
        group.MapGet("/round",(Battle b)=> {
            lock(b.gate) return Results.Json(new {end=b.board.Reset==null?null:b.board.End()});
        });
    }
}
