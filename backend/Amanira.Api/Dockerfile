# syntax=docker/dockerfile:1

FROM mcr.microsoft.com/dotnet/sdk:9.0 AS build
WORKDIR /src

COPY Amanira.Api.csproj ./
RUN dotnet restore Amanira.Api.csproj

COPY . ./
RUN dotnet publish Amanira.Api.csproj -c Release -o /app/publish /p:UseAppHost=false /p:DebugType=None /p:DebugSymbols=false

FROM mcr.microsoft.com/dotnet/aspnet:9.0 AS final
WORKDIR /app

# curl dipakai healthcheck Docker Compose untuk /api/health.
RUN apt-get update \
    && apt-get install -y --no-install-recommends curl \
    && rm -rf /var/lib/apt/lists/*

ENV ASPNETCORE_URLS=http://+:8080
EXPOSE 8080

# Folder penyimpanan media upload (banner, galeri, QRIS). Di Compose di-mount volume `media`.
# /app/App_Data ikut disiapkan agar default Media:RootPath (ContentRoot/App_Data/media) tetap
# dapat ditulis oleh user non-root "app" bila Media__RootPath tidak diisi.
RUN mkdir -p /data/media /app/App_Data && chown -R app:app /data /app/App_Data

COPY --from=build --chown=app:app /app/publish ./

# Image resmi .NET 9 menyediakan user non-root "app".
USER app

ENTRYPOINT ["dotnet", "Amanira.Api.dll"]
