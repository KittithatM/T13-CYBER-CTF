# Operation: SURANAREE ZERO (2027) - เฉลยและแนวคิด

เอกสารนี้สรุปวิธีผ่านทั้ง 3 ด่าน พร้อมเหตุผลและคำสั่งที่ใช้ได้จริงในหน้า CTF

## ภาพรวม

| ด่าน | หัวข้อ | สิ่งสำคัญ | Flag |
|---|---|---|---|
| 1 | Cryptography | เลือก packet_C.msg และคำนวณ DH shared secret | `FLAG{SUT_CRYP70_DH_V3R1F13D}` |
| 2 | Entity Authentication | PIN + backup passphrase + location code + RFC 6238 TOTP | `FLAG{MFA_RFC6238_L0C4T10N}` |
| 3 | Authorization | ส่งมอบใบรับรองชีวภาพและลงนาม JWT ใหม่ด้วย HS256 | `FLAG{JWT_AUTHZ_M4ST3R}` |
| สุดท้าย | Extraction | RBAC + MLS + ABAC + Rule-based ต้องผ่านพร้อมกัน | `FLAG{SURANAREE_ZERO_EXTRACTED_2027}` |

---

## Stage 1: SHA-256, HMAC และ Diffie-Hellman

### แนวคิด

1. ตรวจรายการ packet ทั้งหมดด้วย SHA-256 และ HMAC-SHA256 ของกุญแจ HQ:
   `HQ-CMD-ALPHA-SIGN-KEY-2027`
2. Packet ที่ถูกต้องทั้งสองรายการคือ packet_C.msg เท่านั้น
3. คำนวณ Diffie-Hellman shared secret ด้วยข้อมูลใน `dh_handshake.log`
4. ถอด Base64 และ XOR แบบ UTF-8 ด้วย shared secret

คำสั่งเริ่มต้น:

```text
cd stage1_crypto
ls -la
cat briefing.txt
verify --all
cat dh_handshake.log
show-clue 1
cat .radio_notes
```

### ค่าที่ใช้คำนวณ

จากไฟล์ `dh_handshake.log`:

```text
p = 1009
g = 11
HQ_PUBLIC_A = 430
survivor_private_b = 248
```

เบาะแสภาพใน `show-clue 1` ให้ค่า `B248` จึงได้ `b = 248`

คำนวณใน Python:

```python
p = 1009
A = 430
b = 248
S = pow(A, b, p)
print(S)
```

ผลลัพธ์:

```text
S = 49
```

ถอด packet_C.msg ด้วย shared secret เป็นเลขฐานสิบในรูป UTF-8:

```text
decrypt packet_C.msg --key 49
```

เนื้อหาที่ถูกถอดได้มี:

```text
EVAC_PIN=8427
STAGE1_FLAG=FLAG{SUT_CRYP70_DH_V3R1F13D}
```

หลังผ่านด่าน ให้เข้า Stage 2:

```text
cd ../stage2_auth
```

### สิ่งที่ควรสังเกต

- SHA-256 ใช้ตรวจว่า payload ถูกแก้ไขหรือไม่
- HMAC-SHA256 ใช้ยืนยันว่าข้อความมาจากผู้ส่งที่รู้กุญแจร่วม
- การซ้ำทั้งสองเงื่อนไขช่วยกรอง packet A/B/D เหลือ packet C
- DH shared secret ไม่ได้ออกจากลับทั้งสองฝั่งโดยตรง:
  ฝั่งผู้เล่นใช้ public key ของ HQ และ private key ของตนในการคำนวณ

---

## Stage 2: 4-Factor MFA และ RFC 6238 TOTP

### ค่าจากแต่ละปัจจัย

#### 1. EVAC_PIN

ได้จาก Stage 1:

```text
8427
```

#### 2. BACKUP_PASS

อ่านไฟล์ซ่อนและถอดหลายชั้น:

```text
ls -la
cat survivor_note.enc
```

รูปแบบที่ฝังอยู่คือ:

```text
Base64 -> Hex -> Reverse
```

คำตอบที่ได้หลังถอดและคืนลำดับตัวอักษรคือ:

```text
BACKUP_PASS=HELIPAD-ZERO
```

ปัจจัยที่กรอกคือเฉพาะค่าหลังเครื่องหมาย `=`:

```text
HELIPAD-ZERO
```

#### 3. Location Code

ดูเบาะแสจุดที่ 2:

```text
show-clue 2
```

รหัสคือ:

```text
E-09
```

#### 4. Live TOTP

อ่านไฟล์ซ่อน:

```text
cat .totp_seed.enc
```

นำ Base64 blob ไปถอดจนได้อาร์กิวเมนต์ OTP URI และ secret:

```text
otpauth://totp/SURANAREE-ZERO:survivor@sut?secret=KRSXG5CTMVRXEZLU&issuer=SURANAREE-ZERO&digits=6&period=30
```

Base32 secret คือ:

```text
KRSXG5CTMVRXEZLU
```

สามารถเพิ่มเข้า Google Authenticator/Authy/Microsoft Authenticator หรือใช้ RFC 6238 ได้

ตัวอย่างกับ oathtool:

```text
oathtool --totp -b KRSXG5CTMVRXEZLU
```

ในหน้า CTF ใช้คำสั่ง:

```text
totp-qr KRSXG5CTMVRXEZLU
```

TOTP เปลี่ยนทุก 30 วินาที ดังนั้น ans.md ไม่มีตัวเลขคงที่ให้กรอก

### คำสั่ง MFA

แทน `<LIVE_OTP>` ด้วย 6 หลักล่าสุด:

```text
auth --pin 8427 --pass HELIPAD-ZERO --clue E-09 --otp <LIVE_OTP>
```

หรือใช้ wizard:

```text
auth
```

แล้วกรอกตามขั้นตอน:

```text
8427
HELIPAD-ZERO
E-09
<LIVE_OTP>
```

ระบบยอมรับ TOTP ของช่วงเวลาปัจจุบันและช่วงก่อน/หลังอย่างละ 1 step (`±30` วินาที)

หลังผ่าน Stage 2 จะได้:

```text
FLAG{MFA_RFC6238_L0C4T10N}
```

จากนั้น:

```text
cd ../stage3_authz
ls -la
```

---

## Stage 3: Authorization และ JWT Hardening

### แนวคิด

เอกสาร authorization พบเงื่อนไขทั้ง 5 ด้าน:

1. RBAC: role ต้องเป็น `FLIGHT_OPS` หรือ `COMMANDER`
2. MLS: clearance ต้องเป็น `SECRET` หรือ `TOP_SECRET`
3. ABAC: `bio_status` ต้องเป็น `NEGATIVE`
4. ABAC: `zone` ต้องเป็น `HELIPAD_ZONE`
5. Rule-based: evac token ถูกต้อง พร้อม JWT signature HS256 และ timer ยังไม่หมด

### อ่านนโยบาย

```text
cat acl_matrix.txt
cat policy.rules
cat session.jwt
cat bio_scan.cert
cat audit_log.txt
ls -la
```

### 1. Bio certificate

ไฟล์ `bio_scan.cert` มีค่า Hex จากลำดับ:

```text
SUT-CLEAR-2027
```

ถอด Hex ใน CyberChef หรือแปลงเองได้ค่า:

```text
SUT-CLEAR-2027
```

ส่งใบรับรอง:

```text
submit-cert bio_scan.cert --code SUT-CLEAR-2027
```

คำสั่งนี้ตั้ง `bio_status = NEGATIVE`

### 2. หา secret ของ JWT

อ่านไฟล์ซ่อน:

```text
cat .jwt_secret.bak
```

รูปแบบคือ:

```text
Base64 -> Reverse
```

ต่อจากขั้นตอนนี้ได้:

```text
sut-medevac-2027
```

นี่เป็น hardcoded secret จึงเป็น CWE-798 ในบริบทของระบบ

### 3. สร้าง HS256 JWT ใหม่

เปิด `jwt.io` และคัดลอก JWT เดิมจาก:

```text
cat session.jwt
```

แก้ไข payload ให้ใช้ claim ดังนี้:

```json
{
  "sub": "ops@sut-evac-hub",
  "role": "FLIGHT_OPS",
  "clearance": "SECRET",
  "bio_status": "NEGATIVE",
  "zone": "HELIPAD_ZONE",
  "evac_token": "EVAC-S2-994A"
}
```

ค่า `iat` และ `exp` ให้ jwt.io หรือระบบสร้างอัตโนมัติ โดย:

- `iat` เป็นเวลาปัจจุบัน
- `exp` ต้องอยู่หลัง `iat`

ใน jwt.io:

1. แก้ header ให้เป็น `HS256`
2. วาง secret `sut-medevac-2027`
3. ตรวจให้ signature ถูกต้อง
4. คัดลอก JWT ทั้งบรรทัด

ภายในหน้านี้ไม่ควรใช้ `alg: none` เพราะระบบจะบล็อกโดยตรง

ส่ง JWT ใหม่เข้า session:

```text
set-token <NEW_HS256_JWT>
```

ตรวจ policy:

```text
authz-check
```

ทุกข้อควรแสดง `PASS`

ขอการอพยพ:

```text
request-extract
```

เมื่อผ่านเงื่อนไขจะได้:

```text
Stage 3: FLAG{JWT_AUTHZ_M4ST3R}
Final:  FLAG{SURANAREE_ZERO_EXTRACTED_2027}
```

---

## ชุดคำสั่งโซลูชันที่ย่อที่สุด

```text
cd stage1_crypto
verify --all
decrypt packet_C.msg --key 49
cd ../stage2_auth
auth --pin 8427 --pass HELIPAD-ZERO --clue E-09 --otp <LIVE_OTP>
cd ../stage3_authz
submit-cert bio_scan.cert --code SUT-CLEAR-2027
cat .jwt_secret.bak
cat session.jwt
set-token <NEW_HS256_JWT>
authz-check
request-extract
```

---

## บทเรียนด้านความปลอดภัย

### Cryptography

- ต้องตรวจ integrity และ authenticity ก่อนใช้ข้อมูล
- SHA-256 เป็น checksum ไม่ได้พิสูจน์ผู้ส่ง
- HMAC หรือ digital signature จึงจำเป็นสำหรับ authenticity
- Diffie-Hellman ช่วยสร้าง shared secret โดยไม่ส่ง secret ทั่วไปผ่านช่องสัญญาณ

### Authentication

- MFA หลายปัจจัยทำให้โจมตีเพียงรหัสผ่านหรือปัจจัยใดปัจจัยหนึ่งไม่ได้ผลทั้งหมด
- TOTP เปลี่ยนรอบเป็นระยะและต้องใช้เวลาอุปกรณ์ที่ตรงกัน
- Secret ที่ใช้สร้าง TOTP ต้องเก็บอย่างปลอดภัย ไม่ฝังในไฟล์สาธารณะ

### Authorization

- การผ่าน authentication ไม่เท่ากับมีสิทธิ์ทำทุกอย่าง
- แต่ละโมเดลควรทำงานร่วมกัน:
  - RBAC กำหนดสิทธิ์ตามบทบาท
  - MLS กำหนดระดับข้อมูลและผู้รับ
  - ABAC พิจารณา attribute ของผู้ใช้และบริบท
  - Rule-based กำหนดเงื่อนไขการอนุญาตเฉพาะ
- HS256 ต้องใช้ secret ที่แข็งแรงและเก็บนอกโค้ด/ไฟล์สำรอง
- ไม่อนุญาตอัลกอริทึม `alg: none`
- JWT เป็น access credential ไม่ควรเก็บ secret ฝั่งผู้ใช้
