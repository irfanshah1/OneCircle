# Vercel Environment Variables Setup

Your build failed because environment variables are not available during build time on Vercel.

## Add These Environment Variables to Vercel:

1. Go to: https://vercel.com/dashboard
2. Select your project "onecircle-mu"
3. Click "Settings" → "Environment Variables"
4. Add these variables:

```
DB_HOST = mysql-204ee8ae-irfanroman096-e99c.l.aivencloud.com
DB_USER = avnadmin
DB_PASSWORD = AVNS_GCg1_cM6RIl2io7CAjW
DB_NAME = defaultdb
DB_PORT = 25135
JWT_SECRET = onecircle_super_secret_jwt_key_2026_change_this_in_production
NEXT_PUBLIC_API_URL = https://onecircle-mu.vercel.app/
```

5. Click "Save"
6. Redeploy from "Deployments" tab

## Important:
- Make sure Production environment is selected when adding variables
- All variables must be added before deployment
- After adding, click "Redeploy" to rebuild with new variables
