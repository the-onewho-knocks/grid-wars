using System;
using StackExchange.Redis;
using System.Net.WebSockets;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using System.Collections.Generic;


partial class Hex
{
    class Search
    {
        public string Id=Guid.NewGuid().ToString();
        public string Mode;
        public string Name;
        public WebSocket Socket;
        public TaskCompletionSource<object> Ticket=new TaskCompletionSource<object>();
    }
    static string Serialize(object value) { return System.Text.Json.JsonSerializer.Serialize(value,new System.Text.Json.JsonSerializerOptions {IncludeFields=true}); }
    static readonly List<Search> Waiting=new List<Search>();

    // Shuffle a short batch so simultaneous searches do not always pair in arrival order.
    static readonly string QueuePrefix="gridwars:queue:"+Guid.NewGuid()+":";
    static async Task Pair(string mode, IDatabase redis, string key)
    {
        await Task.Delay(450);
        var order=redis==null ? null : (await redis.SortedSetRangeByRankAsync(key))
            .Select((id,i)=>(id,i)).ToDictionary(x=>x.id.ToString(),x=>x.i);
        lock(Waiting)
        {
            var candidates=Waiting.Where(x=>x.Mode==mode && x.Socket.State==WebSocketState.Open);
            var players=order==null ? candidates.OrderBy(x=>Guid.NewGuid()).ToArray()
                : candidates.Where(x=>order.ContainsKey(x.Id)).OrderBy(x=>order[x.Id]).ToArray();
                for(int i=1;i<players.Length;i+=2)
                {
                    var game=new Match(mode,"online");
                    game.Callsigns=new[]{players[i-1].Name,players[i].Name};
                    var code=Register(game);
                    for(int j=0;j<2;j++)
                    {
                        var player=players[i-1+j];
                        Waiting.Remove(player);
                        player.Ticket.TrySetResult(code==null?null:Seat(game,code,j));
                    }
                }
        }
    }

    static async Task QueuePlayer(HttpContext context)
    {
        if(!context.WebSockets.IsWebSocketRequest){context.Response.StatusCode=400;return;}
        string mode=context.Request.Query["mode"];
        var name=Callsign(context.Request);
        if (!Modes.Contains(mode) || name==null) { context.Response.StatusCode=400; return; }
        using(var socket=await context.WebSockets.AcceptWebSocketAsync())
        using(var timeout=new CancellationTokenSource(TimeSpan.FromMinutes(5)))
        {
            var search=new Search{Mode=mode,Socket=socket,Name=name};
            var buffer=new ArraySegment<byte>(new byte[32]);
            var redis=context.RequestServices.GetService<IConnectionMultiplexer>()?.GetDatabase();
            var key=QueuePrefix+mode;
            try
            {
                if(redis!=null) {
                    await redis.SortedSetAddAsync(key,search.Id,Random.Shared.NextDouble());
                    await redis.KeyExpireAsync(key,TimeSpan.FromMinutes(6));
                }
                lock(Waiting) Waiting.Add(search);
                var incoming=socket.ReceiveAsync(buffer,timeout.Token);
                var pairing=Pair(mode,redis,key);
                if(await Task.WhenAny(incoming,pairing)==pairing)await pairing;
                while (await Task.WhenAny(search.Ticket.Task,incoming)==incoming)
                {
                    var message=await incoming;
                    if (message.MessageType==WebSocketMessageType.Close) return;
                    incoming=socket.ReceiveAsync(buffer,timeout.Token);
                }
                var seat=await search.Ticket.Task;
                var data=System.Text.Encoding.UTF8.GetBytes(Serialize(seat));
                await socket.SendAsync(new ArraySegment<byte>(data),WebSocketMessageType.Text,true,timeout.Token);
                await socket.CloseOutputAsync(WebSocketCloseStatus.NormalClosure,"paired",timeout.Token);
                await Task.WhenAny(incoming,Task.Delay(1500));
            }
            finally {
                lock(Waiting) Waiting.Remove(search);
                if(redis!=null)await redis.SortedSetRemoveAsync(key,search.Id);
            }
        }
    }
}


