param(
  [ValidateSet("start", "stop", "status", "init")]
  [string]$Action = "start",
  [int]$Port = 5433
)

$ErrorActionPreference = "Stop"
$PgBin = "C:\Program Files\PostgreSQL\17\bin"
$RootDir = Split-Path -Parent $PSScriptRoot
$DataDir = Join-Path $RootDir ".local-pgdata"
$LogFile = Join-Path $DataDir "postgres.log"

if (-not (Test-Path $PgBin)) {
  Write-Error "PostgreSQL 17 binaries not found at $PgBin. Please use Docker Compose or install PostgreSQL 17."
  exit 1
}

function Ensure-Initialized {
  if (-not (Test-Path (Join-Path $DataDir "PG_VERSION"))) {
    Write-Host "Initializing local PostgreSQL 17 cluster at $DataDir..."
    New-Item -ItemType Directory -Force -Path $DataDir | Out-Null
    $PwFile = Join-Path $env:TEMP "syncwrite_pgpass.txt"
    Set-Content -Path $PwFile -Value "syncwrite_dev_password" -NoNewline
    & "$PgBin\initdb.exe" -D $DataDir -U syncwrite --pwfile="$PwFile" -E UTF8 -A scram-sha-256 | Out-Null
    Remove-Item $PwFile -Force -ErrorAction SilentlyContinue
  }
}

function Ensure-Database {
  $env:PGPASSWORD = "syncwrite_dev_password"
  $exists = & "$PgBin\psql.exe" -h 127.0.0.1 -p $Port -U syncwrite -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='syncwrite'"
  if ($exists -ne "1") {
    & "$PgBin\createdb.exe" -h 127.0.0.1 -p $Port -U syncwrite syncwrite
    Write-Host "Created database 'syncwrite' on port $Port."
  } else {
    Write-Host "Database 'syncwrite' is ready on port $Port."
  }
}

switch ($Action) {
  "init" {
    Ensure-Initialized
  }
  "start" {
    Ensure-Initialized
    & "$PgBin\pg_isready.exe" -h 127.0.0.1 -p $Port | Out-Null
    if ($LASTEXITCODE -ne 0) {
      & "$PgBin\pg_ctl.exe" -D $DataDir -l $LogFile -o "-p $Port" start
      Start-Sleep -Seconds 1
    } else {
      Write-Host "Local PostgreSQL already running on port $Port."
    }
    Ensure-Database
  }
  "stop" {
    if (Test-Path (Join-Path $DataDir "postmaster.pid")) {
      & "$PgBin\pg_ctl.exe" -D $DataDir stop
    } else {
      Write-Host "Local PostgreSQL is not running."
    }
  }
  "status" {
    & "$PgBin\pg_isready.exe" -h 127.0.0.1 -p $Port
  }
}
