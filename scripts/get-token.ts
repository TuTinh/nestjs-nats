/**
 * Helper script to get JWT token from Keycloak
 * Usage: ts-node scripts/get-token.ts <username> <password>
 */

async function getKeycloakToken(
  username: string,
  password: string,
): Promise<string> {
  const params = new URLSearchParams();
  params.append('username', username);
  params.append('password', password);
  params.append('grant_type', 'password');
  params.append('client_id', 'chat-client');

  try {
    const response = await fetch(
      'http://localhost:8080/realms/chat-realm/protocol/openid-connect/token',
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: params,
      },
    );

    if (!response.ok) {
      const error = await response.text();
      throw new Error(`Failed to get token: ${response.status} - ${error}`);
    }

    const data = await response.json();
    return data.access_token;
  } catch (error) {
    console.error('Error getting token:', error);
    throw error;
  }
}

async function main() {
  const username = process.argv[2];
  const password = process.argv[3];

  if (!username || !password) {
    console.error('Usage: ts-node scripts/get-token.ts <username> <password>');
    console.error('Example: ts-node scripts/get-token.ts testuser mypassword');
    process.exit(1);
  }

  console.log('Getting token from Keycloak...');
  console.log(`Username: ${username}`);

  try {
    const token = await getKeycloakToken(username, password);
    console.log('\n✅ Token obtained successfully!\n');
    console.log('Access Token:');
    console.log(token);
    console.log('\n📋 Copy this token to use in:');
    console.log('- Test client (test-client.html)');
    console.log('- Authorization header: Bearer ' + token);
  } catch (error) {
    console.error('\n❌ Failed to get token');
    console.error('Make sure:');
    console.error('1. Keycloak is running (http://localhost:8080)');
    console.error('2. Realm "chat-realm" exists');
    console.error('3. Client "chat-client" exists');
    console.error('4. User credentials are correct');
    process.exit(1);
  }
}

main();
