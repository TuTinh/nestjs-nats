# Chat API Testing Guide

## 🚀 Quick Start

### 1. Start Services
```bash
# Ensure Docker services are running
docker-compose ps

# If not running:
docker-compose up -d
```

### 2. Start Application
```bash
npm run start:dev
```

### 3. Setup Keycloak

1. Open Keycloak: http://localhost:8080
2. Login with `admin/admin`
3. Create realm: `chat-realm`
4. Create client:
   - Client ID: `chat-client`
   - Client Protocol: `openid-connect`
   - Access Type: `public`
   - Valid Redirect URIs: `*`
   - Web Origins: `*`
5. Create test user:
   - Username: `testuser`
   - Email: `test@example.com`
   - Set password (Credentials tab)

### 4. Get JWT Token

#### Option 1: Using curl
```bash
curl -X POST "http://localhost:8080/realms/chat-realm/protocol/openid-connect/token" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "username=testuser" \
  -d "password=YOUR_PASSWORD" \
  -d "grant_type=password" \
  -d "client_id=chat-client"
```

#### Option 2: Using Postman
- Method: POST
- URL: `http://localhost:8080/realms/chat-realm/protocol/openid-connect/token`
- Body (x-www-form-urlencoded):
  - username: `testuser`
  - password: `YOUR_PASSWORD`
  - grant_type: `password`
  - client_id: `chat-client`

Copy the `access_token` from response.

## 📡 Testing WebSocket (Real-time Chat)

### Using Test Client (Recommended)

1. Open `test-client.html` in browser
2. Paste JWT token (without "Bearer " prefix)
3. Click "Connect"
4. Enter conversation ID and test features:
   - Join conversation
   - Send messages
   - Typing indicators
   - Get message history

### Using Socket.io Client (JavaScript)

```javascript
const io = require('socket.io-client');

const socket = io('http://localhost:3000', {
  transports: ['websocket'],
  auth: {
    token: 'YOUR_JWT_TOKEN'
  }
});

socket.on('connect', () => {
  console.log('Connected!');
  
  // Join conversation
  socket.emit('joinConversation', { 
    conversationId: 'YOUR_CONVERSATION_ID' 
  }, (response) => {
    console.log('Join response:', response);
  });
  
  // Send message
  socket.emit('sendMessage', {
    conversationId: 'YOUR_CONVERSATION_ID',
    content: 'Hello World!',
    type: 'TEXT'
  }, (response) => {
    console.log('Send response:', response);
  });
});

// Listen for new messages
socket.on('newMessage', (data) => {
  console.log('New message:', data);
});

// Listen for typing
socket.on('userTyping', (data) => {
  console.log('User typing:', data);
});
```

## 🔌 Testing REST API

All REST endpoints require JWT token in header:
```
Authorization: Bearer YOUR_JWT_TOKEN
```

### 1. Create Conversation

**Direct Chat (1-1):**
```bash
curl -X POST http://localhost:3000/chat/conversations \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "type": "DIRECT",
    "memberIds": ["OTHER_USER_ID"]
  }'
```

**Group Chat:**
```bash
curl -X POST http://localhost:3000/chat/conversations \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "type": "GROUP",
    "memberIds": ["USER_ID_1", "USER_ID_2"],
    "name": "My Group Chat",
    "avatar": "https://example.com/avatar.jpg"
  }'
```

### 2. Get Conversations
```bash
curl -X GET http://localhost:3000/chat/conversations \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

### 3. Get Messages
```bash
curl -X GET "http://localhost:3000/chat/conversations/CONVERSATION_ID/messages?page=1&limit=50" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

### 4. Add Members to Group
```bash
curl -X POST http://localhost:3000/chat/conversations/CONVERSATION_ID/members \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "userIds": ["USER_ID_1", "USER_ID_2"]
  }'
```

### 5. Remove Member from Group
```bash
curl -X DELETE http://localhost:3000/chat/conversations/CONVERSATION_ID/members/USER_ID \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

### 6. Search Messages
```bash
curl -X GET "http://localhost:3000/chat/messages/search?conversationId=CONV_ID&query=hello" \
  -H "Authorization: Bearer YOUR_JWT_TOKEN"
```

## 🧪 Test Scenarios

### Scenario 1: Basic Chat Flow
1. Create 2 users in Keycloak (user1, user2)
2. Get JWT tokens for both
3. User1: Create direct conversation with user2
4. User1: Connect WebSocket, join conversation
5. User2: Connect WebSocket, join conversation
6. User1: Send message → User2 should receive
7. User2: Reply → User1 should receive

### Scenario 2: Group Chat
1. Create 3+ users
2. User1: Create group conversation
3. All users: Connect WebSocket and join
4. Test: Messages broadcast to all members
5. User1: Add new member
6. User1: Remove a member

### Scenario 3: Typing Indicators
1. User1 connect and join conversation
2. User2 connect and join same conversation
3. User1: Emit 'typing' event with isTyping=true
4. User2: Should receive 'userTyping' event
5. User1: Emit 'typing' event with isTyping=false
6. User2: Typing indicator should disappear

### Scenario 4: Message Reactions
1. User1 send a message (get messageId from response)
2. User2 WebSocket: emit 'addReaction' with messageId and emoji
3. Both users should receive 'reactionAdded' event

### Scenario 5: Read Receipts
1. User1 send message
2. User2 WebSocket: emit 'messageRead' with messageId
3. User1 should receive 'messageRead' event

### Scenario 6: Multi-Server (Load Balancing)
1. Start 2 server instances:
   ```bash
   # Terminal 1
   PORT=3001 npm run start:dev
   
   # Terminal 2
   PORT=3002 npm run start:dev
   ```
2. User1 connect to server1 (port 3001)
3. User2 connect to server2 (port 3002)
4. They join same conversation
5. User1 sends message → User2 should receive (via NATS sync)

## 🔍 Monitoring

### Check Message Batching
Messages are queued in Redis and batch-inserted to PostgreSQL every 10 seconds.

1. Send multiple messages quickly
2. Check Redis queue:
   ```bash
   docker exec -it chat-redis redis-cli
   KEYS message:queue:*
   LRANGE message:queue:CONVERSATION_ID 0 -1
   ```
3. Wait 10 seconds
4. Check PostgreSQL:
   ```bash
   docker exec -it chat-postgres psql -U postgres -d chat
   SELECT * FROM messages ORDER BY "createdAt" DESC LIMIT 10;
   ```

### Check User Presence (Redis)
```bash
docker exec -it chat-redis redis-cli
ZRANGE users:online 0 -1 WITHSCORES
```

### Check NATS Events
```bash
docker logs chat-nats --tail=50 -f
```

### Check Application Logs
```bash
# In your terminal running the app
# Watch for:
# - "User {username} connected"
# - "Message batch scheduler initialized"
# - "Batching X messages for conversation..."
```

## 🐛 Troubleshooting

### Connection Rejected
- Verify JWT token is valid and not expired
- Check Keycloak realm and client configuration
- Ensure user exists in Keycloak

### Messages Not Syncing Between Servers
- Verify NATS is running: `docker ps | grep nats`
- Check NATS logs: `docker logs chat-nats`
- Ensure both servers connected to same NATS instance

### Messages Not Persisting to DB
- Check Redis connection
- Verify BullMQ worker is running (check app logs)
- Check PostgreSQL connection

### WebSocket Disconnects Immediately
- Open browser console to see error
- Verify token format (just the token, no "Bearer " prefix in auth)
- Check CORS settings if connecting from different domain

## 📊 Database Inspection

### View Data with Prisma Studio
```bash
npm run prisma:studio
# Opens http://localhost:5555
```

### Direct PostgreSQL Access
```bash
docker exec -it chat-postgres psql -U postgres -d chat

# Useful queries:
SELECT * FROM users;
SELECT * FROM conversations;
SELECT * FROM messages ORDER BY "createdAt" DESC LIMIT 20;
SELECT * FROM conversation_members;
SELECT * FROM message_reactions;
```

## 🎯 Performance Testing

Use a tool like Artillery or k6:

```yaml
# artillery-test.yml
config:
  target: 'http://localhost:3000'
  phases:
    - duration: 60
      arrivalRate: 10
scenarios:
  - name: Create and send messages
    flow:
      - post:
          url: '/chat/conversations'
          headers:
            Authorization: 'Bearer YOUR_TOKEN'
          json:
            type: 'DIRECT'
            memberIds: ['USER_ID']
```

Run: `artillery run artillery-test.yml`
