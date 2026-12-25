using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using System.Text.Json;
using System.Threading.RateLimiting;

if(args.Contains("--tactics")) { Hex.Tactics(); return; }
if(args.Contains("--benchmark")) { Hex.Bench(); return; }
var builder = WebApplication.CreateBuilder(args);
var pg = builder.Configuration.GetConnectionString("Postgres");
var hosted = builder.Configuration["RENDER"] == "true";
if (hosted && string.IsNullOrWhiteSpace(pg))
    throw new InvalidOperationException("Set ConnectionStrings__Postgres to the Neon Npgsql connection string.");
if (int.TryParse(builder.Configuration["PORT"], out var port))
    builder.WebHost.UseUrls($"http://0.0.0.0:{port}");
builder.Services.AddDbContext<GameDb>(o => {
    if (pg == null) o.UseSqlite("Data Source=gridwars.db");
    else o.UseNpgsql(pg);
});
builder.Services.AddIdentity<Player,IdentityRole>(o => {
    o.User.RequireUniqueEmail = true;
    o.Password.RequiredLength = 12;
    o.Password.RequireDigit = o.Password.RequireLowercase = o.Password.RequireUppercase = o.Password.RequireNonAlphanumeric = false;
}).AddEntityFrameworkStores<GameDb>();
builder.Services.ConfigureApplicationCookie(o => {
    o.Cookie.Name = "gw.identity";
    if (hosted) o.Cookie.SecurePolicy = CookieSecurePolicy.Always;
    o.Cookie.SameSite = SameSiteMode.Lax;
    o.ExpireTimeSpan = TimeSpan.FromDays(7);
    o.SlidingExpiration = false;
});
builder.Services.AddRateLimiter(o => {
    o.RejectionStatusCode = 429;
    o.AddPolicy("auth", ctx => RateLimitPartition.GetFixedWindowLimiter(
        ctx.Connection.RemoteIpAddress?.ToString() ?? "local",
        _ => new FixedWindowRateLimiterOptions { PermitLimit=15,Window=TimeSpan.FromMinutes(1) }));
});
var hubs = builder.Services.AddSignalR();
if (builder.Configuration.GetConnectionString("Redis") is string redis) {
    hubs.AddStackExchangeRedis(redis);
    builder.Services.AddSingleton<StackExchange.Redis.IConnectionMultiplexer>(_=>StackExchange.Redis.ConnectionMultiplexer.Connect(redis));
}
builder.Services.AddSingleton<Battle>();
builder.Services.AddHostedService(sp => sp.GetRequiredService<Battle>());
var app = builder.Build();
using (var scope = app.Services.CreateScope())
    scope.ServiceProvider.GetRequiredService<GameDb>().Database.EnsureCreated();
if (Directory.Exists(app.Environment.WebRootPath)) {
    app.UseDefaultFiles();
    app.UseStaticFiles();
}
app.UseWebSockets();
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();
app.Use(async (ctx,next) => {
    if (ctx.Request.Path.StartsWithSegments("/api/auth")) {
        ctx.Response.Headers.CacheControl="no-store";
        if(ctx.Request.Headers["X-Grid-Wars"]!="1") { ctx.Response.StatusCode=403; return; }
    }
    await next();
});
app.MapGet("/health",()=>Results.Ok());
Hex.Map(app);
Battle.Map(app);
var auth = app.MapGroup("/api/auth");
auth.MapGet("/session",async (HttpContext ctx,UserManager<Player> users, GameDb db) => {
    var p=await users.GetUserAsync(ctx.User);
    return p==null ? Results.Json(new {user=(object)null}) : await Profile(p,db);
});
auth.MapPost("/logout",async (SignInManager<Player> sign) => {
    await sign.SignOutAsync();
    return Results.Json(new {user=(object)null});
});
auth.MapPost("/{action:regex(^(signup|login)$)}",async (string action, Credentials input,
    UserManager<Player> users, SignInManager<Player> sign, GameDb db) => {
    var email=input.Email?.Trim();
    if(email is not {Length:>0 and <=254} || !new System.ComponentModel.DataAnnotations.EmailAddressAttribute().IsValid(email)
        || input.Password is not {Length:>=12 and <=256})
        return Results.BadRequest(new {error="Use a valid email and a password of 12 to 256 characters."});
    Player p;
    if(action=="signup") {
        var name=input.Name?.Trim();
        if(name is not {Length:>=2 and <=24}) return Results.BadRequest(new {error="Use 2 to 24 characters for your name."});
        p=new Player { UserName=email, Email=email, DisplayName=name };
        var result=await users.CreateAsync(p,input.Password);
        if(!result.Succeeded) return Results.BadRequest(new {error="Check your email address or log in if already registered."});
        await sign.SignInAsync(p,true);
    } else {
        p=await users.FindByEmailAsync(email);
        if(p==null || !(await sign.PasswordSignInAsync(p,input.Password,true,true)).Succeeded)
            return Results.Json(new {error="Email or password incorrect, or account temporarily locked."},statusCode:401);
    }
    return await Profile(p,db);
}).RequireRateLimiting("auth");
auth.MapPost("/history",async (Report report,HttpContext ctx,UserManager<Player> users,GameDb db) => {
    var id=users.GetUserId(ctx.User);
    if(id==null || id!=report.PlayerId) return Results.Unauthorized();
    var e=report.Entry;
    if(e.ValueKind!=JsonValueKind.Object || !e.TryGetProperty("key",out var key) || key.ValueKind!=JsonValueKind.String ||
       key.GetString().Length>160 || !e.TryGetProperty("outcome",out var outcome) || outcome.ValueKind!=JsonValueKind.String ||
       outcome.GetString() is not ("Win" or "Loss" or "Draw" or "Left") || e.TryGetProperty("seat",out _) ||
       e.GetRawText().Length>4096) return Results.BadRequest();
    var k=key.GetString();
    if(await db.Results.FindAsync(id,k)==null) {
        db.Results.Add(new SavedResult(id,k,e.GetRawText()));
        try {await db.SaveChangesAsync();}
        catch(DbUpdateException) {if(!await db.Results.AnyAsync(r=>r.PlayerId==id && r.Key==k)) throw;}
    }
    return Results.Ok();
});
app.Run();

static async Task<IResult> Profile(Player p,GameDb db) {
    var rows=await db.Results.Where(r=>r.PlayerId==p.Id).Select(r=>r.Body).ToListAsync();
    return Results.Json(new {user=new {id=p.Id,name=p.DisplayName,history=rows.Select(r=>JsonSerializer.Deserialize<JsonElement>(r))}});
}
record Credentials(string Email,string Password,string Name);
record Report(string PlayerId,JsonElement Entry);
class Player:IdentityUser { public string DisplayName {get;set;} }
[PrimaryKey(nameof(PlayerId),nameof(Key))]
record SavedResult(string PlayerId,string Key,string Body);
class GameDb(DbContextOptions<GameDb> options):IdentityDbContext<Player>(options) {
    public DbSet<SavedResult> Results => Set<SavedResult>();
    public DbSet<Round> Rounds => Set<Round>();
}


