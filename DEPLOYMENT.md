# OneCircle - Deployment Guide

Complete guide to deploy OneCircle social media platform to InfinityFree and other hosting providers.

## 🚀 Deployment to InfinityFree

### Step 1: Prepare Your Application

1. **Build the project locally first**
   ```bash
   pnpm run build
   ```

2. **Test production build**
   ```bash
   pnpm start
   ```

### Step 2: Database Setup on InfinityFree

1. **Access MySQL Admin**
   - Log in to your InfinityFree account
   - Go to Dashboard → MySQL Databases
   - You should see your database: `if0_40961944_onecircle`

2. **Import SQL Schema**
   - Click "Manage" next to your database
   - Look for "phpMyAdmin" and click it
   - In phpMyAdmin:
     - Select your database from the left sidebar
     - Click "Import" tab
     - Choose the `onecircle-schema.sql` file
     - Click "Go"
   - All tables will be created

### Step 3: Deploy Application

#### Option A: Using Git (Recommended)

1. **Initialize Git Repository**
   ```bash
   cd /path/to/onecircle
   git init
   git add .
   git commit -m "Initial OneCircle commit"
   ```

2. **Push to GitHub/GitLab/Bitbucket**
   ```bash
   git remote add origin https://github.com/yourusername/onecircle.git
   git push -u origin main
   ```

3. **Deploy with Vercel (Recommended)**
   - Go to vercel.com
   - Click "New Project"
   - Import your GitHub repository
   - Add Environment Variables:
     - MYSQL_HOST: `sql211.infinityfree.com`
     - MYSQL_USER: `if0_40961944`
     - MYSQL_PASSWORD: `EhKAh6wwKO`
     - MYSQL_DATABASE: `if0_40961944_onecircle`
     - JWT_SECRET: `your-secure-random-string`
   - Click "Deploy"

#### Option B: Manual FTP Upload

1. **Build for Production**
   ```bash
   pnpm run build
   ```

2. **Connect via FTP**
   - Open FTP client (FileZilla, WinSCP, etc.)
   - Server: `ftp.infinityfree.com`
   - Username: Your InfinityFree username
   - Password: Your FTP password
   - Port: 21

3. **Upload Files**
   - Navigate to `/htdocs` or `/public_html`
   - Upload the entire project folder
   - Make sure `.env.local` is included with correct credentials

4. **Install Dependencies**
   - SSH into your server (if available)
   - ```bash
     cd /path/to/onecircle
     npm install
     npm run build
     npm start
     ```

### Step 4: Environment Variables

Create `.env.local` file in root with:

```env
# Database
MYSQL_HOST=sql211.infinityfree.com
MYSQL_USER=if0_40961944
MYSQL_PASSWORD=EhKAh6wwKO
MYSQL_DATABASE=if0_40961944_onecircle
MYSQL_PORT=3306

# Application
NEXT_PUBLIC_API_URL=https://yourdomain.com
NODE_ENV=production
JWT_SECRET=your-super-secure-random-jwt-secret-key-here

# File Upload
NEXT_PUBLIC_UPLOAD_URL=/uploads
MAX_FILE_SIZE=52428800
```

### Step 5: Configure Domain

1. **Update DNS Records**
   - Point your domain to InfinityFree nameservers or server IP
   - Wait for DNS propagation (up to 48 hours)

2. **Update NEXT_PUBLIC_API_URL**
   - Change from `http://localhost:3000` to your domain
   - Update in `.env.local` and redeploy

## 🚀 Alternative Deployment Options

### Deploy to Vercel (Easiest)

1. Visit vercel.com
2. Sign up or log in
3. Click "New Project"
4. Connect your GitHub/GitLab repository
5. Add environment variables (see above)
6. Click Deploy
7. Domain automatically provided

### Deploy to Railway.app

1. Sign up at railway.app
2. Click "Create a new project"
3. Select "GitHub" and connect your repo
4. Add MySQL connection:
   - Go to Services
   - Add MySQL
5. Set environment variables
6. Deploy

### Deploy to Heroku

```bash
# Login
heroku login

# Create app
heroku create onecircle

# Add MySQL addon
heroku addons:create cleardb:ignite

# Set environment variables
heroku config:set MYSQL_HOST=sql211.infinityfree.com
heroku config:set MYSQL_USER=if0_40961944
# ... other env vars

# Deploy
git push heroku main
```

## 🔒 Security Checklist

Before deploying to production:

- [ ] Change `JWT_SECRET` to a strong random string
  ```bash
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  ```

- [ ] Set `NODE_ENV=production`

- [ ] Update `NEXT_PUBLIC_API_URL` to your domain

- [ ] Enable HTTPS/SSL:
  - InfinityFree provides free SSL by default
  - Use Let's Encrypt for other hosts

- [ ] Update CORS settings in API routes

- [ ] Remove debug console.logs

- [ ] Enable rate limiting (consider using Upstash)

- [ ] Set up database backups

- [ ] Monitor application logs

- [ ] Use environment variables for all secrets

## 📊 Performance Optimization

1. **Database Indexing**
   - Indexes are included in the schema
   - Monitor slow queries

2. **Caching**
   - Enable Redis caching (optional)
   - Cache user profiles, posts feed

3. **CDN**
   - Serve static assets from CDN
   - Use Cloudflare for free CDN

4. **Image Optimization**
   - Compress images before upload
   - Use next/image component

## 🐛 Troubleshooting

### Connection Refused
```
Error: connect ECONNREFUSED 127.0.0.1:3306
```
- Check MySQL credentials
- Verify database host/port
- Ensure database is running

### Environment Variables Not Loading
```
Error: MYSQL_HOST is undefined
```
- Check `.env.local` file exists
- Restart development server
- In production, verify variables in hosting dashboard

### Port Already in Use
```bash
# Kill process using port 3000
lsof -i :3000
kill -9 <PID>
```

### Database Import Fails
- Clear existing tables first
- Check file encoding (should be UTF-8)
- Try importing one table at a time
- Verify MySQL version compatibility

## 📈 Monitoring

### Set Up Logging
```bash
npm install winston
```

### Monitor Database
- Regular backups
- Monitor query performance
- Check disk space usage

### Application Monitoring
- Use Sentry for error tracking
- Monitor response times
- Track user analytics

## 🔄 Continuous Deployment

### GitHub Actions

Create `.github/workflows/deploy.yml`:

```yaml
name: Deploy to Production

on:
  push:
    branches: [main]

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v2
      - uses: actions/setup-node@v2
        with:
          node-version: '18'
      - run: npm install
      - run: npm run build
      - name: Deploy
        run: |
          # Your deployment script here
```

## 📞 Support

For deployment issues:

1. Check logs: `npm run dev` for local testing
2. Review environment variables
3. Verify database connectivity
4. Check hosting provider documentation
5. Review Next.js deployment guide

## 🎯 Post-Deployment

1. **Create Admin User**
   ```sql
   INSERT INTO users (first_name, last_name, email, password_hash, is_verified)
   VALUES ('Admin', 'User', 'admin@onecircle.com', 'hashed-password', true);
   ```

2. **Monitor Performance**
   - Check response times
   - Monitor error rates
   - Review user activity

3. **Regular Maintenance**
   - Update dependencies monthly
   - Security patches immediately
   - Database maintenance weekly

4. **Feature Development**
   - Continue adding features
   - Monitor user feedback
   - Iterate based on usage patterns
