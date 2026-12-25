$ErrorActionPreference = "Stop"
$dotnet = Join-Path $PSScriptRoot "../.dotnet/dotnet.exe"
if (!(Test-Path $dotnet)) { $dotnet = "dotnet" }
if (!$env:ASPNETCORE_URLS) { $env:ASPNETCORE_URLS = "http://127.0.0.1:5094" }
Push-Location $PSScriptRoot
try {
    & $dotnet run --project GridWars.csproj --no-launch-profile -- @args
    if ($LASTEXITCODE) { throw "Grid Wars failed" }
} finally { Pop-Location }
