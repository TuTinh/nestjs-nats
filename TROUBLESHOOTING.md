🔄 **HƯỚNG DẪN KHẮC PHỤC**

## Vấn đề
WebSocket connect rồi ngay lập tức disconnect do:
1. ❌ File `.env` chưa được tạo
2. ✅ Database migration đã chạy thành công

## Cách khắc phục

### Bước 1: Restart Server
```bash
# Nếu server đang chạy, nhấn Ctrl+C để dừng
# Sau đó chạy lại:
pnpm start:dev
```

### Bước 2: Lấy Token Mới
```bash
npx ts-node scripts/get-token.ts testuser password123
```

Copy token (KHÔNG bao gồm "Bearer " prefix)

### Bước 3: Test trong Browser
1. Mở http://localhost:3000/test-client.html
2. Paste token vào ô "JWT Token" (chỉ token, không có "Bearer ")
3. Click "Connect"
4. Bây giờ sẽ thấy "Connected" và không bị disconnect

## Debug Tips

**Nếu vẫn bị disconnect:**

1. Mở Browser Console (F12) để xem error chi tiết
2. Kiểm tra server logs xem có lỗi authentication không
3. Đảm bảo đã nhập token CHÍNH XÁC (không có khoảng trắng, không có "Bearer ")

**Test token hợp lệ:**
```bash
# Decode token để xem payload
node -e "console.log(JSON.parse(Buffer.from('PASTE_MIDDLE_PART_OF_TOKEN', 'base64')))"
```

Token phải có:
- iss: http://localhost:8080/realms/chat-realm
- preferred_username: testuser
- exp: chưa hết hạn

## Kiểm tra nhanh

✅ Keycloak: http://localhost:8080 (admin/admin)
✅ Database: PostgreSQL port 5433
✅ Redis: port 6379
✅ NATS: port 4222
✅ Server: http://localhost:3000
