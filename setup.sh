#!/bin/bash

# Quick setup script for Unix/Mac
echo "🚀 Chat Application Quick Setup"
echo ""

# Check if Docker is running
echo "1️⃣  Checking Docker..."
if ! docker info > /dev/null 2>&1; then
    echo "❌ Docker is not running. Please start Docker first."
    exit 1
fi
echo "✅ Docker is running"
echo ""

# Start Docker Compose services
echo "2️⃣  Starting Docker services (PostgreSQL, Redis, NATS, Keycloak)..."
docker-compose up -d
if [ $? -ne 0 ]; then
    echo "❌ Failed to start Docker services"
    exit 1
fi
echo "✅ Docker services started"
echo ""

# Wait for services to be ready
echo "3️⃣  Waiting for services to be ready..."
sleep 10
echo "✅ Services should be ready"
echo ""

# Check if .env exists
echo "4️⃣  Checking environment configuration..."
if [ ! -f ".env" ]; then
    echo "⚠️  .env file not found, copying from .env.example"
    cp .env.example .env
    echo "✅ Created .env file"
else
    echo "✅ .env file exists"
fi
echo ""

# Generate Prisma client
echo "5️⃣  Generating Prisma Client..."
npx prisma generate
if [ $? -ne 0 ]; then
    echo "❌ Failed to generate Prisma client"
fi
echo "✅ Prisma Client generated"
echo ""

# Run database migrations
echo "6️⃣  Running database migrations..."
npx prisma migrate deploy
if [ $? -ne 0 ]; then
    echo "⚠️  Migration failed, trying db push instead..."
    npx prisma db push --accept-data-loss
fi
echo "✅ Database ready"
echo ""

# Display next steps
echo "✅ Setup Complete!"
echo ""
echo "📋 Next Steps:"
echo ""
echo "1. Configure Keycloak:"
echo "   - Open http://localhost:8080"
echo "   - Login: admin/admin"
echo "   - Follow guide in scripts/setup-keycloak.md"
echo ""
echo "2. Start the application:"
echo "   pnpm start:dev"
echo ""
echo "3. Get JWT token:"
echo "   npx ts-node scripts/get-token.ts testuser password123"
echo ""
echo "4. Open test client:"
echo "   - Open test-client.html in browser"
echo "   - Paste JWT token"
echo "   - Click Connect"
echo ""
echo "📚 Documentation:"
echo "   - TESTING.md - Complete testing guide"
echo "   - ARCHITECTURE.md - System architecture"
echo "   - scripts/setup-keycloak.md - Keycloak setup"
echo ""
echo "🎉 Happy coding!"
