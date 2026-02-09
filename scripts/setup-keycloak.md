# Keycloak Setup Guide

## Step-by-Step Configuration

### 1. Access Keycloak Admin Console

1. Open browser: http://localhost:8080
2. Click "Administration Console"
3. Login:
   - Username: `admin`
   - Password: `admin`

### 2. Create Realm

1. Hover over "master" dropdown (top-left)
2. Click "Create Realm"
3. Fill in:
   - Realm name: `chat-realm`
4. Click "Create"

### 3. Create Client

1. In left sidebar, click "Clients"
2. Click "Create client"
3. **General Settings:**
   - Client type: `OpenID Connect`
   - Client ID: `chat-client`
   - Click "Next"

4. **Capability config:**
   - Client authentication: `OFF` (public client)
   - Authorization: `OFF`
   - Authentication flow:
     - ☑ Standard flow
     - ☑ Direct access grants (enable this for password grant)
     - ☐ Implicit flow
     - ☐ Service accounts roles
   - Click "Next"

5. **Login settings:**
   - Root URL: `http://localhost:3000`
   - Valid redirect URIs: `*`
   - Valid post logout redirect URIs: `*`
   - Web origins: `*`
   - Click "Save"

### 4. Configure Client Settings (Optional but Recommended)

1. Click on `chat-client` 
2. Go to "Settings" tab
3. Scroll down to "Access settings":
   - Admin URL: (leave empty)
   - Root URL: `http://localhost:3000`
   - Home URL: (leave empty)

4. Scroll down to "Login settings":
   - Valid redirect URIs: `*` (or specific URLs like `http://localhost:3000/*`)
   - Valid post logout redirect URIs: `*`
   - Web origins: `*` (allows CORS from any origin)

5. Click "Save"

### 5. Create Test Users

#### User 1: testuser
1. In left sidebar, click "Users"
2. Click "Add user"
3. Fill in:
   - Username: `testuser`
   - Email: `test@example.com`
   - First name: `Test`
   - Last name: `User`
   - Email verified: `ON`
   - Enabled: `ON`
4. Click "Create"

5. Set Password:
   - Click "Credentials" tab
   - Click "Set password"
   - Password: `password123`
   - Temporary: `OFF`
   - Click "Save"
   - Confirm "Save password"

#### User 2: testuser2
Repeat above steps:
- Username: `testuser2`
- Email: `test2@example.com`
- First name: `Test2`
- Last name: `User2`
- Password: `password123`

#### User 3: testuser3 (for group chat testing)
Repeat above steps:
- Username: `testuser3`
- Email: `test3@example.com`
- First name: `Test3`
- Last name: `User3`
- Password: `password123`

### 6. Configure Token Settings (Optional)

To adjust token expiration:

1. Go to "Realm settings" in left sidebar
2. Click "Tokens" tab
3. Adjust:
   - Access Token Lifespan: `60 Minutes` (default is 5 minutes)
   - SSO Session Idle: `30 Minutes`
   - SSO Session Max: `10 Hours`
4. Click "Save"

### 7. Verify Configuration

#### Test with curl:

```bash
curl -X POST "http://localhost:8080/realms/chat-realm/protocol/openid-connect/token" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "username=testuser" \
  -d "password=password123" \
  -d "grant_type=password" \
  -d "client_id=chat-client"
```

Expected response:
```json
{
  "access_token": "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9...",
  "expires_in": 3600,
  "refresh_expires_in": 1800,
  "refresh_token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "token_type": "Bearer",
  "not-before-policy": 0,
  "session_state": "...",
  "scope": "profile email"
}
```

#### Test with helper script:

```bash
npx ts-node scripts/get-token.ts testuser password123
```

## Troubleshooting

### Error: "Invalid client credentials"
- Verify client ID is exactly `chat-client`
- Ensure "Client authentication" is OFF (public client)

### Error: "Invalid username or password"
- Check user exists in correct realm (`chat-realm`)
- Verify password was set correctly (check Credentials tab)
- Ensure user is enabled

### Error: "Invalid grant type"
- In client settings, ensure "Direct access grants" is enabled
- Check capability config has "Standard flow" and "Direct access grants" checked

### CORS Errors
- In client settings, set Web origins to `*` or specific domain
- Ensure realm has correct CORS settings

### Token expired too quickly
- Adjust token lifespan in Realm settings → Tokens tab

## Notes

- **Production:** Use specific redirect URIs instead of `*`
- **Security:** Change default admin password
- **SSL:** Enable HTTPS in production
- **Client Secret:** For production, use confidential client with client secret
- **User Federation:** Connect to LDAP/Active Directory if needed
- **Social Login:** Configure Google, Facebook, etc. in Identity Providers

## Quick Reference

| Setting | Value |
|---------|-------|
| Keycloak URL | http://localhost:8080 |
| Admin Username | admin |
| Admin Password | admin |
| Realm | chat-realm |
| Client ID | chat-client |
| Client Type | Public |
| Grant Type | Password |
| Test User | testuser / password123 |

## Token Endpoint

```
POST http://localhost:8080/realms/chat-realm/protocol/openid-connect/token
Content-Type: application/x-www-form-urlencoded

username=testuser
password=password123
grant_type=password
client_id=chat-client
```

## JWKS Endpoint (for application)

```
http://localhost:8080/realms/chat-realm/protocol/openid-connect/certs
```

This endpoint is used by your NestJS application to verify JWT signatures.
