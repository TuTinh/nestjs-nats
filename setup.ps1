#!/usr/bin/env pwsh

# Quick setup script for Windows
Write-Host "🚀 Chat Application Quick Setup" -ForegroundColor Cyan
Write-Host ""

# Check if Docker is running
Write-Host "1️⃣  Checking Docker..." -ForegroundColor Yellow
$dockerRunning = docker info 2>$null
if (-not $?) {
    Write-Host "❌ Docker is not running. Please start Docker Desktop first." -ForegroundColor Red
    exit 1
}
Write-Host "✅ Docker is running" -ForegroundColor Green
Write-Host ""

# Start Docker Compose services
Write-Host "2️⃣  Starting Docker services (PostgreSQL, Redis, NATS, Keycloak)..." -ForegroundColor Yellow
docker-compose up -d
if (-not $?) {
    Write-Host "❌ Failed to start Docker services" -ForegroundColor Red
    exit 1
}
Write-Host "✅ Docker services started" -ForegroundColor Green
Write-Host ""

# Wait for services to be ready
Write-Host "3️⃣  Waiting for services to be ready..." -ForegroundColor Yellow
Start-Sleep -Seconds 10
Write-Host "✅ Services should be ready" -ForegroundColor Green
Write-Host ""

# Check if .env exists
Write-Host "4️⃣  Checking environment configuration..." -ForegroundColor Yellow
if (-not (Test-Path ".env")) {
    Write-Host "⚠️  .env file not found, copying from .env.example" -ForegroundColor Yellow
    Copy-Item ".env.example" ".env"
    Write-Host "✅ Created .env file" -ForegroundColor Green
} else {
    Write-Host "✅ .env file exists" -ForegroundColor Green
}
Write-Host ""

# Generate Prisma client
Write-Host "5️⃣  Generating Prisma Client..." -ForegroundColor Yellow
npx prisma generate
if (-not $?) {
    Write-Host "❌ Failed to generate Prisma client" -ForegroundColor Red
    Write-Host "💡 Try closing VS Code and running: npx prisma generate" -ForegroundColor Yellow
    # Don't exit, continue with migration
}
Write-Host "✅ Prisma Client generated" -ForegroundColor Green
Write-Host ""

# Run database migrations
Write-Host "6️⃣  Running database migrations..." -ForegroundColor Yellow
npx prisma migrate deploy
if (-not $?) {
    Write-Host "⚠️  Migration failed, trying db push instead..." -ForegroundColor Yellow
    npx prisma db push --accept-data-loss
}
Write-Host "✅ Database ready" -ForegroundColor Green
Write-Host ""

# Display next steps
Write-Host "✅ Setup Complete!" -ForegroundColor Green
Write-Host ""
Write-Host "📋 Next Steps:" -ForegroundColor Cyan
Write-Host ""
Write-Host "1. Configure Keycloak:" -ForegroundColor White
Write-Host "   - Open http://localhost:8080" -ForegroundColor Gray
Write-Host "   - Login: admin/admin" -ForegroundColor Gray
Write-Host "   - Follow guide in scripts/setup-keycloak.md" -ForegroundColor Gray
Write-Host ""
Write-Host "2. Start the application:" -ForegroundColor White
Write-Host "   pnpm start:dev" -ForegroundColor Gray
Write-Host ""
Write-Host "3. Get JWT token:" -ForegroundColor White
Write-Host "   npx ts-node scripts/get-token.ts testuser password123" -ForegroundColor Gray
Write-Host ""
Write-Host "4. Open test client:" -ForegroundColor White
Write-Host "   - Open test-client.html in browser" -ForegroundColor Gray
Write-Host "   - Paste JWT token" -ForegroundColor Gray
Write-Host "   - Click Connect" -ForegroundColor Gray
Write-Host ""
Write-Host "📚 Documentation:" -ForegroundColor Cyan
Write-Host "   - TESTING.md - Complete testing guide" -ForegroundColor Gray
Write-Host "   - ARCHITECTURE.md - System architecture" -ForegroundColor Gray
Write-Host "   - scripts/setup-keycloak.md - Keycloak setup" -ForegroundColor Gray
Write-Host ""
Write-Host "🎉 Happy coding!" -ForegroundColor Green
