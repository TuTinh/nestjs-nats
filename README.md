# NestJS Real-time Chat Application

Hệ thống chat realtime hỗ trợ multi-server với NATS, WebSocket, Redis và PostgreSQL.

## ✨ Tính năng

- ✅ Chat đơn (1-1) và chat nhóm
- ✅ User online/offline status (presence tracking)
- ✅ Typing indicators
- ✅ Read receipts (seen status)
- ✅ Message reactions (emoji)
- ✅ Search messages (full-text search)
- ✅ Message history pagination
- ✅ Multi-server support với load balancing
- ✅ Message batching vào DB (time-based với BullMQ)
- ✅ Rate limiting (DDoS protection)
- ✅ Keycloak JWT authentication

## 🛠 Công nghệ

- **Backend**: NestJS 11
- **WebSocket**: Socket.io với Redis adapter
- **Message Broker**: NATS JetStream
- **Database**: PostgreSQL với Prisma ORM
- **Cache**: Redis (ioredis)
- **Queue**: BullMQ
- **Authentication**: Keycloak JWT

## 🚀 Quick Start

### 1. Cài đặt dependencies

```bash
pnpm install
```

### 2. Cấu hình môi trường

```bash
cp .env.example .env
```

Chỉnh sửa `.env` nếu cần thiết.

### 3. Khởi động Docker services

```bash
pnpm docker:up
```

Services sẽ chạy:
- PostgreSQL: `localhost:5433`
- Redis: `localhost:6379`
- NATS: `localhost:4222`
- Keycloak: `http://localhost:8080` (admin/admin)

### 4. Setup Database

```bash
pnpm prisma:migrate
```

### 5. Setup Keycloak

Xem hướng dẫn chi tiết: [scripts/setup-keycloak.md](scripts/setup-keycloak.md)

**Tóm tắt:**
1. Truy cập `http://localhost:8080`
2. Login với `admin/admin`
3. Tạo realm: `chat-realm`
4. Tạo client: `chat-client` (public, enable Direct access grants)
5. Tạo test users: `testuser`, `testuser2`, `testuser3`

### 6. Khởi động application

```bash
pnpm start:dev
```

Server chạy tại: `http://localhost:3000`

## 🧪 Testing

Xem hướng dẫn chi tiết: [TESTING.md](TESTING.md)

### Get JWT Token

```bash
npx ts-node scripts/get-token.ts testuser password123
```

### Test REST API

```bash
npx ts-node scripts/test-api.ts YOUR_JWT_TOKEN
```

### Test WebSocket (Real-time)

Mở file `test-client.html` trong browser:
1. Paste JWT token vào input
2. Click "Connect"
3. Nhập conversation ID
4. Test các tính năng: send message, typing, reactions, etc.

### Multi-Server Test

Terminal 1:
```bash
PORT=3001 pnpm start:dev
```

Terminal 2:
```bash
PORT=3002 pnpm start:dev
```

Kết nối users tới các server khác nhau và test messaging giữa các servers.

## 📋 Available Scripts

```bash
# Development
pnpm start:dev          # Start với watch mode
pnpm start:debug        # Start với debug mode

# Multi-server
pnpm start:server1      # Start server trên port 3001
pnpm start:server2      # Start server trên port 3002

# Build & Production
pnpm build             # Build application
pnpm start:prod        # Run production build

# Database
pnpm prisma:generate   # Generate Prisma Client
pnpm prisma:migrate    # Run migrations
pnpm prisma:studio     # Open Prisma Studio (GUI)
pnpm prisma:push       # Push schema to DB without migration

# Docker
pnpm docker:up         # Start all services
pnpm docker:down       # Stop all services
pnpm docker:logs       # View logs

# Code Quality
pnpm format            # Format code với Prettier
pnpm lint              # Lint code với ESLint

# Testing
pnpm test              # Run unit tests
pnpm test:e2e          # Run e2e tests
```

## 🏗 Kiến trúc
3. Tạo realm mới: `chat-realm`
4. Tạo client: `chat-client`
5. Configure client: Access Type: `public`, Valid Redirect URIs: `*`
6. Tạo user test và set password

## Chạy database migrations

```bash
$ pnpm prisma:migrate
$ pnpm prisma:generate
```

## Compile and run the project

```bash
# development - single server
$ pnpm run start:dev

# production mode
$ pnpm run start:prod

# Multi-server (để test load balancing)
# Terminal 1
$ pnpm start:server1

# Terminal 2
$ pnpm start:server2
```

## Run tests

```bash
# unit tests
$ pnpm run test

# e2e tests
$ pnpm run test:e2e

# test coverage
$ pnpm run test:cov
```

## API Endpoints

### REST API

- `GET /chat/conversations` - Lấy danh sách conversations
- `POST /chat/conversations` - Tạo conversation mới
- `GET /chat/conversations/:id/messages` - Lấy message history
- `POST /chat/conversations/:id/members` - Thêm members vào group
- `DELETE /chat/conversations/:id/members/:userId` - Remove member
- `GET /chat/messages/search` - Search messages

### WebSocket Events

**Client → Server:**
- `joinConversation` - Join vào conversation room
- `sendMessage` - Gửi message
- `typing` - Typing indicator
- `messageRead` - Đánh dấu message đã đọc
- `addReaction` - Thêm reaction emoji
- `getMessages` - Lấy messages với pagination
- `searchMessages` - Search trong conversation
- `heartbeat` - Keep-alive connection

**Server → Client:**
- `newMessage` - Nhận message mới
- `userTyping` - User đang typing
- `userPresence` - User online/offline
- `messageRead` - Message read receipt
- `reactionAdded` - Reaction mới
- `error` - Error messages

## Kiến trúc

### Message Flow
```
Client (Socket.io) → Gateway → Redis Queue → NATS → BullMQ Worker → PostgreSQL
```

### Multi-Server Support
```
Load Balancer → [Server 1, Server 2] → Redis Adapter → NATS → PostgreSQL
```

## Environment Variables

See `.env` file for all configuration options.

## License

UNLICENSED
