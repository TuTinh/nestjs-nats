/**
 * Test script for Chat API
 * Usage: ts-node scripts/test-api.ts <token>
 */

const API_URL = 'http://localhost:3000';

interface ApiResponse<T = any> {
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
}

async function apiRequest<T = any>(
  endpoint: string,
  token: string,
  options: RequestInit = {},
): Promise<ApiResponse<T>> {
  try {
    const response = await fetch(`${API_URL}${endpoint}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...options.headers,
      },
    });

    const data = await response.json();

    return {
      ok: response.ok,
      status: response.status,
      data: response.ok ? data : undefined,
      error: response.ok ? undefined : data.message || 'Unknown error',
    };
  } catch (error) {
    return {
      ok: false,
      status: 0,
      error: error instanceof Error ? error.message : 'Network error',
    };
  }
}

async function runTests(token: string) {
  console.log('🧪 Starting API Tests...\n');

  // Test 1: Get user's conversations
  console.log('📋 Test 1: Get Conversations');
  const conversationsRes = await apiRequest('/chat/conversations', token);
  if (conversationsRes.ok) {
    console.log('✅ Success:', conversationsRes.data);
  } else {
    console.log('❌ Failed:', conversationsRes.error);
  }
  console.log();

  // Test 2: Create a direct conversation (you'll need another user ID)
  console.log('💬 Test 2: Create Direct Conversation');
  console.log(
    '⚠️  Skipping - Need another user ID. Use the API directly:',
  );
  console.log(`curl -X POST ${API_URL}/chat/conversations \\`);
  console.log(`  -H "Authorization: Bearer ${token.substring(0, 20)}..." \\`);
  console.log(`  -H "Content-Type: application/json" \\`);
  console.log(`  -d '{"type": "DIRECT", "memberIds": ["OTHER_USER_ID"]}'`);
  console.log();

  // Test 3: Create a group conversation
  console.log('👥 Test 3: Create Group Conversation');
  const groupRes = await apiRequest('/chat/conversations', token, {
    method: 'POST',
    body: JSON.stringify({
      type: 'GROUP',
      name: 'Test Group',
      memberIds: [], // Add user IDs here
    }),
  });

  let conversationId: string | undefined;
  if (groupRes.ok) {
    console.log('✅ Success:', groupRes.data);
    conversationId = groupRes.data?.id;
  } else {
    console.log('❌ Failed:', groupRes.error);
  }
  console.log();

  // Test 4: Get messages from conversation
  if (conversationId) {
    console.log('📨 Test 4: Get Messages');
    const messagesRes = await apiRequest(
      `/chat/conversations/${conversationId}/messages?page=1&limit=20`,
      token,
    );
    if (messagesRes.ok) {
      console.log('✅ Success:', messagesRes.data);
    } else {
      console.log('❌ Failed:', messagesRes.error);
    }
    console.log();
  }

  // Test 5: Search messages
  console.log('🔍 Test 5: Search Messages');
  const searchRes = await apiRequest(
    '/chat/messages/search?query=test&page=1&limit=10',
    token,
  );
  if (searchRes.ok) {
    console.log('✅ Success:', searchRes.data);
  } else {
    console.log('❌ Failed:', searchRes.error);
  }
  console.log();

  console.log('✨ API Tests Complete!\n');
  console.log('💡 Tips:');
  console.log('- Use test-client.html for WebSocket testing');
  console.log('- Create multiple users in Keycloak to test conversations');
  console.log('- Check TESTING.md for detailed test scenarios');
}

async function main() {
  const token = process.argv[2];

  if (!token) {
    console.error('Usage: ts-node scripts/test-api.ts <token>');
    console.error(
      '\nGet token first: ts-node scripts/get-token.ts <username> <password>',
    );
    process.exit(1);
  }

  console.log('🚀 Testing Chat API');
  console.log(`📡 API URL: ${API_URL}`);
  console.log(`🔑 Token: ${token.substring(0, 20)}...`);
  console.log();

  try {
    await runTests(token);
  } catch (error) {
    console.error('❌ Test failed:', error);
    process.exit(1);
  }
}

main();
