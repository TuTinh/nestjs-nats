# System Architecture

## 📐 Overview

```
┌──────────────────────────────────────────────────────────────────┐
│                         Load Balancer                            │
│                    (nginx/HAProxy/AWS ALB)                       │
└────────────┬─────────────────────────────────────┬───────────────┘
             │                                     │
             ▼                                     ▼
    ┌────────────────┐                   ┌────────────────┐
    │   NestJS       │                   │   NestJS       │
    │   Server 1     │                   │   Server 2     │
    │   :3001        │                   │   :3002        │
    └────────────────┘                   └────────────────┘
             │                                     │
             └──────────┬─────────────────────────┘
                        │
        ┌───────────────┼───────────────┬─────────────────┐
        │               │               │                 │
        ▼               ▼               ▼                 ▼
   ┌─────────┐    ┌─────────┐    ┌──────────┐    ┌──────────┐
   │  NATS   │    │  Redis  │    │PostgreSQL│    │ Keycloak │
   │  :4222  │    │  :6379  │    │  :5433   │    │  :8080   │
   └─────────┘    └─────────┘    └──────────┘    └──────────┘
```

## 🔄 Data Flow

### 1. User Connection Flow

```
Client                      Server                    Keycloak
  │                           │                          │
  │ ──── WebSocket ─────────► │                          │
  │     (with JWT)            │                          │
  │                           │ ──── Verify JWT ───────► │
  │                           │                          │
  │                           │ ◄─── Public Key ──────── │
  │                           │     (JWKS)               │
  │                           │                          │
  │                           │ ──── Create User ──────► PostgreSQL
  │                           │    (if not exists)       │
  │                           │                          │
  │                           │ ──── Set Online ───────► Redis
  │                           │    (presence)            │
  │                           │                          │
  │ ◄──── Connected ───────── │                          │
```

### 2. Message Sending Flow

```
Client A        Server 1        Redis Queue      BullMQ      NATS        Server 2        Client B
   │                │               │             │           │              │              │
   │──sendMessage──►│               │             │           │              │              │
   │                │               │             │           │              │              │
   │                │──push msg────►│             │           │              │              │
   │                │               │             │           │              │              │
   │◄──ack (tmpId)──│               │             │           │              │              │
   │                │               │             │           │              │              │
   │                │────publish event───────────────────────►│              │              │
   │                │               │             │           │              │              │
   │                │               │             │           │──subscribe──►│              │
   │                │               │             │           │              │              │
   │                │               │             │           │              │──broadcast──►│
   │                │               │             │           │              │  (Socket.io) │
   │                │               │             │           │              │              │
   │                │               │◄──scheduled worker──────┤              │              │
   │                │               │    (every 10s)          │              │              │
   │                │               │             │           │              │              │
   │                │               │──get msgs───┤           │              │              │
   │                │               │             │           │              │              │
   │                │               └──batch insert to DB────►│              │              │
   │                │                             PostgreSQL  │              │              │
   │                │                             │           │              │              │
   │                │◄────publish persistence event──────────►│              │              │
   │                │                             │           │              │              │
   │◄──messageStored─────────────────────────────────────────────────────────┤              │
   │  (real msgId)  │                             │           │              │              │
```

### 3. Typing Indicator Flow

```
Client A        Server 1        NATS        Server 2        Client B
   │                │            │              │              │
   │────typing─────►│            │              │              │
   │  (isTyping)    │            │              │              │
   │                │            │              │              │
   │                │──publish──►│              │              │
   │                │            │              │              │
   │                │            │──subscribe──►│              │
   │                │            │              │              │
   │                │            │              │──broadcast──►│
   │                │            │              │              │
```

## 🗄️ Database Schema

```
User
├── id (UUID)
├── keycloakId (String) - unique
├── username
├── email
└── ──┬──► ConversationMember
       │
       └──► Message

Conversation
├── id (UUID)
├── type (DIRECT | GROUP)
├── name (optional for GROUP)
├── avatar (optional)
└── ──┬──► ConversationMember
       │
       └──► Message

ConversationMember
├── id (UUID)
├── conversationId ──► Conversation
├── userId ──► User
├── role (ADMIN | MEMBER)
└── joinedAt

Message
├── id (UUID)
├── conversationId ──► Conversation
├── senderId ──► User
├── content
├── type (TEXT | REACTION | SYSTEM)
├── replyToId (optional) ──► Message
├── createdAt
└── ──┬──► MessageReaction
       │
       └──► MessageReadReceipt

MessageReaction
├── id (UUID)
├── messageId ──► Message
├── userId ──► User
└── emoji

MessageReadReceipt
├── id (UUID)
├── messageId ──► Message
├── userId ──► User
└── readAt
```

## 📊 Redis Data Structures

### 1. User Presence (Sorted Set)
```
Key: users:online
Type: ZSET
Structure: { userId: timestamp }
TTL: Items removed by cleanup job if timestamp > 30s old
```

### 2. Socket Mapping (Hash)
```
Key: socket:user:{userId}
Type: HASH
Structure: { socketId: serverId }
Purpose: Track which sockets belong to which user
```

### 3. Message Queue (List)
```
Key: message:queue:{conversationId}
Type: LIST
Structure: [{ tempId, senderId, content, type, ... }]
Purpose: Buffer messages before batch insert
```

### 4. Cached Messages (String - JSON)
```
Key: conversation:{conversationId}:messages:page:{page}
Type: STRING (JSON)
TTL: 5 minutes
Purpose: Cache recent messages for performance
```

## 📨 NATS Event Patterns

### Published Events
```typescript
// Message events
'chat.message.new'          // New message sent
'chat.message.stored'       // Message persisted to DB

// Typing events
'typing.start'              // User started typing
'typing.stop'               // User stopped typing

// Presence events
'presence.online'           // User went online
'presence.offline'          // User went offline

// Read receipt events
'message.read.update'       // Message marked as read

// Reaction events
'reaction.added'            // Reaction added to message
'reaction.removed'          // Reaction removed
```

### Event Payload Examples

**chat.message.new**
```json
{
  "conversationId": "uuid",
  "tempId": "temp-uuid",
  "senderId": "uuid",
  "content": "Hello!",
  "type": "TEXT",
  "timestamp": 1234567890
}
```

**typing.start**
```json
{
  "conversationId": "uuid",
  "userId": "uuid",
  "username": "testuser"
}
```

## 🔐 Security Flow

### JWT Verification
```
1. Client sends JWT in WebSocket handshake auth
2. Server extracts token from handshake.auth.token
3. Server calls Keycloak JWKS endpoint for public keys
4. Server verifies JWT signature with public key
5. Server extracts user info from JWT payload
6. Server creates/updates user in PostgreSQL
7. Connection established
```

### Rate Limiting
```
- Global: 100 requests per 60 seconds per IP
- WebSocket events: Custom throttle guard
- Uses NestJS @nestjs/throttler with Redis storage
```

## ⚙️ Message Batching Mechanism

### How It Works

1. **Message Arrival**
   - Client sends message via WebSocket
   - Server validates and pushes to Redis queue
   - Returns acknowledgment with temporary ID immediately

2. **Queue Buffering**
   - Messages stored in Redis list per conversation
   - No individual DB writes on each message

3. **Scheduled Processing**
   - BullMQ worker runs every 10 seconds
   - Worker fetches all queued messages
   - Batch insert to PostgreSQL (single query)
   - Map temp IDs to real database IDs

4. **Persistence Notification**
   - Publish 'chat.message.stored' to NATS
   - All servers receive the event
   - Socket.io broadcasts to clients
   - Clients update message with real ID

### Benefits
- Reduced DB load (1 query per batch vs N queries)
- Better performance for high-traffic conversations
- Eventual consistency model
- Message ordering preserved

### Configuration
```typescript
// .env
MESSAGE_BATCH_INTERVAL=10000  // 10 seconds
MESSAGE_BATCH_SIZE=100        // Max messages per batch
```

## 🔄 Multi-Server Synchronization

### Challenge
- Multiple NestJS servers behind load balancer
- Users connected to different servers
- Messages must reach all users regardless of server

### Solution: NATS + Redis

**NATS (Event Synchronization)**
- All servers subscribe to same NATS subjects
- When Server A publishes event, Server B receives it
- Event-driven architecture ensures consistency

**Redis Adapter (Socket.io)**
- Configured with @socket.io/redis-adapter
- When Server A broadcasts, it publishes to Redis pub/sub
- Server B receives from Redis and broadcasts to its own clients
- Seamless multi-server WebSocket support

### Flow Example
```
User A (Server 1) sends message to conversation

Server 1:
1. Push message to Redis queue
2. Publish 'chat.message.new' to NATS
3. Emit 'newMessage' via Socket.io (to local clients)

Server 2:
1. Receives 'chat.message.new' from NATS subscription
2. Emits 'newMessage' via Socket.io (to its clients)

Both servers' Socket.io use Redis adapter:
- Ensures broadcast reaches all connected clients
- Even if they're on different servers
```

## 📈 Scalability Considerations

### Horizontal Scaling
- Add more NestJS instances
- All connect to same Redis, NATS, PostgreSQL
- Load balancer distributes WebSocket connections
- No shared state in application layer

### Database Optimization
- Indexes on frequently queried fields
- Pagination for message history
- Full-text search on message content
- Connection pooling

### Caching Strategy
- Redis cache for recent messages (5 min TTL)
- Cache-aside pattern (check cache first, then DB)
- Invalidate cache on new messages

### Future Enhancements
- Read replicas for PostgreSQL
- Redis Cluster for high availability
- NATS JetStream for message persistence
- Message archiving (move old messages to cold storage)
- CDN for media files
- ElasticSearch for advanced search

## 🛠️ Technology Choices

| Requirement | Technology | Reason |
|-------------|-----------|--------|
| Real-time Communication | Socket.io | Mature, fallback support, Redis adapter |
| Multi-server Sync | NATS | Lightweight, fast pub/sub, no single point of failure |
| Presence Tracking | Redis Sorted Set | Fast sorted queries, TTL support |
| Message Persistence | PostgreSQL | ACID compliance, relations, full-text search |
| Job Queue | BullMQ | Redis-based, reliable, supports delayed jobs |
| Authentication | Keycloak JWT | Industry standard, SSO ready, JWKS support |
| Message Batching | Redis + BullMQ | Efficient buffering, scheduled processing |
| Caching | Redis | In-memory speed, expiration support |

## 🎯 Performance Metrics

### Target Metrics
- WebSocket connection: < 100ms
- Message delivery: < 50ms (same server), < 200ms (cross-server)
- Database query: < 50ms (cached), < 200ms (uncached)
- Batch processing: 10s interval, 1000+ messages/batch
- Concurrent users: 10,000+ per server instance

### Monitoring Points
- WebSocket connections count
- NATS message throughput
- Redis memory usage
- PostgreSQL query performance
- BullMQ job completion rates
- Message delivery latency
