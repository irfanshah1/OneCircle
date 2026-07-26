# ⚡ IMMEDIATE ACTION - Read This First!

## Registration Failed? Do This NOW

### ✅ Step 1: Test Database Connection (2 minutes)

```bash
# Terminal 1: Start dev server
pnpm dev

# Terminal 2: Test connection
curl http://localhost:3000/api/health/check
```

**Should see:**
```json
{
  "status": "healthy",
  "database": {
    "connected": true
  }
}
```

If you see **"connected": false**, go to **ISSUE #1** below.

---

### ✅ Step 2: Import Database Schema (If tables don't exist)

Check if tables exist in health check output. If you see **"tables": []** or missing tables:

**Via PhpMyAdmin (Easiest):**
1. Go to: https://sql211.infinityfree.com/phpmyadmin
2. Login:
   - User: `if0_40961944`
   - Pass: `EhKAh6wwKO`
3. Click **Import**
4. Upload: `public/onecircle-schema.sql`
5. Wait for success message

---

### ✅ Step 3: Import Existing Users (Optional)

To use your existing user accounts:

```bash
node scripts/migrate-users.js
```

Shows all imported users.

---

### ✅ Step 4: Try Registering Again

1. Visit http://localhost:3000
2. Click "Sign Up"
3. Fill form with new email
4. Submit

---

## 🚨 Issues & Quick Fixes

### ISSUE #1: Database Connection Failed

**Error:** `"connected": false`

**Quick Fix:**
```bash
# Check .env.local file
cat .env.local | grep DB_
```

**Must show:**
```
DB_HOST=sql211.infinityfree.com
DB_USER=if0_40961944
DB_PASSWORD=EhKAh6wwKO
DB_NAME=if0_40961944_onecircle
DB_PORT=3306
```

If different, update `.env.local` and restart dev server.

---

### ISSUE #2: Tables Don't Exist

**Error:** `"Table 'users' doesn't exist"`

**Fix:** Import schema (Step 2 above)

---

### ISSUE #3: Email Already Exists

**Error:** `"Email already exists"`

**Solution:** 
- Use different email
- Or login with existing user

**Check existing users:**
```bash
node scripts/migrate-users.js
```

---

### ISSUE #4: Registration Form Not Working

**Checklist:**
- [ ] Dev server running? (`pnpm dev`)
- [ ] Using correct URL? (http://localhost:3000)
- [ ] All fields filled?
- [ ] Passwords match?
- [ ] Open browser console (F12) for errors?

---

## 🔐 Quick Login Credentials

After importing users:

```
Email:    irfan.shah (username) or irfanroman096@gmail.com
Password: Use password from your previous database
```

Or register a new account.

---

## 📞 Still Not Working?

Go to: **REGISTRATION_TROUBLESHOOTING.md** for complete troubleshooting guide.

---

## ✅ Verification Checklist

Before you continue development:

- [ ] `pnpm dev` starts successfully
- [ ] `curl http://localhost:3000/api/health/check` shows `connected: true`
- [ ] Can navigate to http://localhost:3000
- [ ] Can see registration form
- [ ] Can submit registration (with new email)
- [ ] Gets success message
- [ ] Can login with new account
- [ ] Can see feed

---

**Done? Then continue with:** `START_HERE.md`
