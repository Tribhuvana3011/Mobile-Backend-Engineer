# API examples

Request OTP:
```http
POST /auth/otp/request
Content-Type: application/json

{ "phone": "+910000000001" }
```

Verify:
```http
POST /auth/otp/verify
Content-Type: application/json

{ "phone": "+910000000001", "code": "123456" }
```

Top up (Bearer token required):
```http
POST /wallet/topups
Authorization: Bearer <token>
Content-Type: application/json

{ "amount": 5 }
```

Start call:
```http
POST /calls
Authorization: Bearer <token>
Content-Type: application/json

{ "listener_id": "listener_asha" }
```

Heartbeat:
```http
POST /calls/<call-id>/heartbeat
Authorization: Bearer <token>
```
