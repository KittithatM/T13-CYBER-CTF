# Operation: SURANAREE ZERO v4.0 — เฉลยและแนวคิด

เอกสารนี้อ้างอิง logic ปัจจุบันใน `index.html` รุ่น v4.0 ไม่ใช่เฉลยรุ่นก่อนหน้า

## สรุปคำตอบ

| ด่าน | ค่าหลัก | Flag |
|---|---|---|
| 1: Cryptography | Packet จริง `packet_B.msg`, DH key `31656`, PIN `7394` | `FLAG{SUT_CRY_DH_S1GN4L_V3R1F13D}` |
| 2: Entity Authentication | CLUE-1 `GNSS-004`, Base32 secret `KNKVILK2IVJE6LJSGAZDOLKNIZAQ` | `FLAG{MFA_GNSS004_C0NF1RM3D}` |
| 3: Authorization | CLUE-2 `AS350B`, HS256 secret `MEDEVAC-AS350B` | `FLAG{AUTHZ_AS350B_M4ST3R}` |
| Final | ส่ง manifest ไป `secure_vault` และผ่าน policy | `FLAG{SURANAREE_ZERO_EXTRACTED_2027}` |

> TOTP เป็นรหัส 6 หลักที่เปลี่ยนทุก 30 วินาที จึงไม่มีค่าคงที่ในเอกสารนี้

---

## Stage 1 — ตรวจลายเซ็นและ Diffie-Hellman

### 1. หา public key ของ HQ จาก radio log

```text
cd ~/stage1_crypto
cat radio_intercept.log | grep HQ-CMD-ALPHA
```

เลือกบรรทัด `AUTH_OK` ที่มี `KEY-ID: HQ-CMD-ALPHA-2027` ไม่ใช้ค่าจากบรรทัด Rogue Node:

```text
HQ_PUB_B = 12931
```

อ่านพารามิเตอร์และ public key ของฝั่งผู้เล่น:

```text
cat dh_params.txt
```

ค่าที่ใช้คือ `p = 46337`, `g = 5`, `survivor_private_a = 1357` และ `survivor_public_A = 14595`.

### 2. ตรวจ packet ก่อนถอดรหัส

```text
verify --all
```

ผลที่ถูกต้องคือ:

- `packet_A.msg` — signature/hash mismatch; เป็นซองหลอก แม้ถอดได้ก็มี PIN กับดัก
- `packet_B.msg` — `[VALID - HQ VERIFIED]`; เป็นซองจาก HQ ที่เชื่อถือได้
- `packet_C.msg` — unknown sender; ห้ามเชื่อ

### 3. คำนวณ DH shared key แล้วถอดซองจริง

สูตรคือ `K = B^a mod p` โดยใช้ค่า HQ public key ที่ตรวจสอบแล้ว:

```python
pow(12931, 1357, 46337)
```

ได้ `K = 31656`. ถอดเฉพาะ packet ที่ผ่านการตรวจ:

```text
decrypt packet_B.msg --key 31656
```

ข้อความที่ได้ระบุ:

```text
EVAC_PIN=7394
STAGE1_FLAG=FLAG{SUT_CRY_DH_S1GN4L_V3R1F13D}
```

ไป Stage 2:

```text
cd ~/stage2_auth
```

### แนวคิดสำคัญ

การถอดรหัสที่สำเร็จไม่ได้แปลว่าข้อความน่าเชื่อถือ ต้องตรวจ signature ก่อนนำ PIN ไปใช้ด้วย ในเกมนี้การตรวจที่ชื่อ “SHA-256 Signature” เป็นกลไกจำลองด้วย SHA-256 ของข้อความที่มี prefix `HQ-CMD-ALPHA:` ไม่ใช่ HMAC หรือ digital signature แบบ production.

---

## Stage 2 — กู้คืน MFA URI และสร้าง TOTP

ด่านนี้ใช้ 3 ปัจจัย: PIN, location clue และ TOTP โดยต้องกู้ URI จาก fragment ก่อน

### 1. กู้ URI prefix จาก Fragment A

```text
cat mfa_frag_A.b64 | rev | b64decode
```

ผลลัพธ์:

```text
otpauth://totp/SURANAREE-ZERO:ops@sut-evac-hub?secret=
```

### 2. กู้ secret ครึ่งแรกจาก Fragment B

หา ROT13 string ใน log:

```text
cat mfa_frag_B.log | grep FRAG_B_ROT13
```

ถอด ROT13 (แทน `<ROT13_VALUE>` ด้วยค่าจากบรรทัด log):

```text
echo <ROT13_VALUE> | rot13
```

ผลลัพธ์ที่ถูกต้องคือ:

```text
KNKVILK2IVJE6L
```

### 3. กู้ secret ครึ่งหลังจากไฟล์ซ่อน Fragment C

```text
ls -la
cat .mfa_frag_C.bak | xor-hex --key 7394
```

ผลลัพธ์:

```text
JSGAZDOLKNIZAQ
```

ต่อครึ่งแรกและครึ่งหลังเข้าด้วยกัน:

```text
KNKVILK2IVJE6LJSGAZDOLKNIZAQ
```

ตรวจสอบกับ policy:

```text
echo KNKVILK2IVJE6LJSGAZDOLKNIZAQ | sha256sum
```

ค่า SHA-256 ต้องขึ้นต้นด้วย `dedc310e` ตาม `SECRET_SHA256_PREFIX` ใน `mfa_policy.conf`.

### 4. ประกอบ URI และสร้าง QR

ใช้พารามิเตอร์ issuer, algorithm, digits และ period จาก `mfa_policy.conf`:

```text
render-qr "otpauth://totp/SURANAREE-ZERO:ops@sut-evac-hub?secret=KNKVILK2IVJE6LJSGAZDOLKNIZAQ&issuer=SUT-CTF-2027&algorithm=SHA1&digits=6&period=30"
```

สแกน QR ด้วย Google Authenticator, Authy หรือแอป TOTP ที่รองรับ จากนั้นใช้รหัส 6 หลักปัจจุบัน

### 5. ยืนยันตัวตน

เบาะแสสถานที่จุดที่ 1:

```text
show-clue 1
```

รหัสคือ `GNSS-004`. ใช้ PIN จาก Stage 1 และ TOTP สด:

```text
auth --pin 7394 --clue GNSS-004 --otp <LIVE_6_DIGIT_TOTP>
```

หรือพิมพ์ `auth` แล้วตอบ prompt ตามลำดับ PIN, CLUE-1 และ TOTP. อย่าลองสุ่มรหัส: กรอกผิดติดกัน 3 ครั้งจะล็อกคำสั่ง `auth` 20 วินาที.

เมื่อผ่านจะได้:

```text
FLAG{MFA_GNSS004_C0NF1RM3D}
```

---

## Stage 3 — JWT, Authorization และ Bell-LaPadula

### 1. ตรวจ policy และเบาะแส

```text
cd ~/stage3_authz
ls -la
cat policy.rules
cat .emergency_override.conf
show-clue 2
```

CLUE-2 คือ `AS350B`. จาก secret template ในไฟล์ซ่อน:

```text
JWT_SECRET = MEDEVAC-AS350B
```

`submit-cert` ต้องทำเพื่อให้ `certVerified` เป็นจริง:

```text
submit-cert bio_scan.cert
```

### 2. ลงนาม JWT ใหม่ด้วย HS256

ดูโทเคนตั้งต้น:

```text
cat session.jwt
```

นำ JWT ไปแก้และ sign ด้วย HS256 ที่ jwt.io (หรือใช้ DEMO GUIDE สำหรับการสาธิต) โดยใช้ secret `MEDEVAC-AS350B`. ให้คงค่า token และ zone ที่ได้จาก session เดิมไว้ และกำหนด claims อย่างน้อยดังนี้:

```json
{
  "sub": "ops@sut-evac-hub",
  "role": "FLIGHT_OPS",
  "mls": "SECRET",
  "bio_status": "NEGATIVE",
  "aircraft": "AS350B",
  "zone": "HELIPAD_ZONE",
  "evac_token": "EVAC-S2-994A"
}
```

Header ต้องระบุ `alg: HS256`; `alg: none` ถูกปฏิเสธ. ส่ง JWT ที่ sign แล้วกลับเข้าเกม:

```text
set-token <SIGNED_HS256_JWT>
authz-check
```

การอ่าน `evac_manifest.secret` จะผ่านเมื่อ JWT ถูกต้อง, role เป็น `FLIGHT_OPS`/`COMMANDER` และ `mls` เป็น `SECRET`/`TOP_SECRET`:

```text
cat evac_manifest.secret
```

### 3. ส่งออก manifest ไปยังระดับชั้นที่ถูกต้อง

เนื้อหา manifest จัดชั้นเป็น `SECRET` จึงต้องส่งไปยัง `secure_vault` ซึ่งเป็นปลายทางระดับเดียวกัน:

```text
export-manifest secure_vault
```

ห้ามส่งไป `public_drop` เพราะเป็นการเขียนข้อมูลระดับ SECRET ลงพื้นที่ UNCLASSIFIED (Bell-LaPadula *-Property / No Write Down).

ตรวจเงื่อนไขทั้ง 8 ข้อให้เป็น `PASS`:

```text
authz-check
```

เงื่อนไขที่ตรวจ ได้แก่:

1. JWT signature เป็น HS256 และถูกต้อง
2. RBAC role เป็น `FLIGHT_OPS` หรือ `COMMANDER`
3. MLS clearance เป็น `SECRET` หรือ `TOP_SECRET`
4. ส่งใบรับรองด้วย `submit-cert bio_scan.cert`
5. `bio_status` เป็น `NEGATIVE`
6. `aircraft` ตรงกับ CLUE-2 คือ `AS350B`
7. `zone` เป็น `HELIPAD_ZONE`, token เป็น `EVAC-S2-994A` และเวลายังเหลือ
8. ส่ง manifest ไป `secure_vault` สำเร็จ

ขออพยพ:

```text
request-extract
```

ผลสำเร็จจะให้:

```text
Stage 3: FLAG{AUTHZ_AS350B_M4ST3R}
Final:  FLAG{SURANAREE_ZERO_EXTRACTED_2027}
```

---

## ลำดับคำสั่งฉบับย่อ

`<LIVE_6_DIGIT_TOTP>` และ `<SIGNED_HS256_JWT>` เป็นค่าที่ต้องสร้างในขณะเล่น:

```text
cd ~/stage1_crypto
cat radio_intercept.log | grep HQ-CMD-ALPHA
verify --all
decrypt packet_B.msg --key 31656
cd ~/stage2_auth
cat mfa_frag_A.b64 | rev | b64decode
cat mfa_frag_B.log | grep FRAG_B_ROT13
echo <ROT13_VALUE> | rot13
ls -la
cat .mfa_frag_C.bak | xor-hex --key 7394
echo KNKVILK2IVJE6LJSGAZDOLKNIZAQ | sha256sum
render-qr "otpauth://totp/SURANAREE-ZERO:ops@sut-evac-hub?secret=KNKVILK2IVJE6LJSGAZDOLKNIZAQ&issuer=SUT-CTF-2027&algorithm=SHA1&digits=6&period=30"
show-clue 1
auth --pin 7394 --clue GNSS-004 --otp <LIVE_6_DIGIT_TOTP>
cd ~/stage3_authz
ls -la
show-clue 2
submit-cert bio_scan.cert
set-token <SIGNED_HS256_JWT>
cat evac_manifest.secret
export-manifest secure_vault
authz-check
request-extract
```

## ข้อสังเกตเพื่อการเรียนรู้

- Stage 1 แสดงให้เห็นว่า confidentiality (ถอดรหัสได้) ไม่เท่ากับ authenticity (ผู้ส่งเชื่อถือได้)
- Stage 2 ใช้ RFC 4648 Base32 และ RFC 6238 TOTP พร้อม rate limit; secret ที่ประกอบได้คือ `KNKVILK2IVJE6LJSGAZDOLKNIZAQ`
- Stage 3 ใช้ HS256 JWT และ policy หลายชั้น พร้อม Bell-LaPadula: No Read Up และ No Write Down
- ค่านี้เป็นกลไกจำลองที่ฝังอยู่ใน client-side HTML เพื่อการเรียนรู้เท่านั้น ไม่ควรใช้เป็นระบบยืนยันตัวตนหรือ authorization จริง เพราะผู้เล่นสามารถตรวจดู source และ secrets ได้
