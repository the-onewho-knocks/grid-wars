FROM node:22-bookworm-slim AS ui
WORKDIR /ui
COPY grid-wars-frontend/package*.json ./
RUN npm ci
COPY grid-wars-frontend/ ./
RUN npm run build

FROM mcr.microsoft.com/dotnet/sdk:10.0 AS api
WORKDIR /src
COPY hex-backend/GridWars.csproj hex-backend/packages.lock.json ./
RUN dotnet restore --locked-mode
COPY hex-backend/*.cs ./
RUN dotnet publish --no-restore -c Release -o /publish

FROM mcr.microsoft.com/dotnet/aspnet:10.0
WORKDIR /app
COPY --from=api /publish/ ./
COPY --from=ui /ui/dist/ ./wwwroot/
USER $APP_UID
EXPOSE 10000
ENV PORT=10000
ENTRYPOINT ["dotnet","GridWars.dll"]
