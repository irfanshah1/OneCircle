#!/usr/bin/env node

/**
 * OneCircle - Setup Verification Script
 * Checks if everything is properly configured
 */

const fs = require('fs');
const path = require('path');

const colors = {
  reset: '\x1b[0m',
  green: '\x1b[32m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  blue: '\x1b[34m',
};

function log(message, color = 'reset') {
  console.log(`${colors[color]}${message}${colors.reset}`);
}

function check(name, condition, successMsg, errorMsg) {
  if (condition) {
    log(`✓ ${name}: ${successMsg}`, 'green');
    return true;
  } else {
    log(`✗ ${name}: ${errorMsg}`, 'red');
    return false;
  }
}

let passed = 0;
let failed = 0;

log('\n=== OneCircle Setup Verification ===\n', 'blue');

// 1. Check Node.js version
const nodeVersion = process.version;
const nodeOk = parseInt(nodeVersion.split('.')[0].substring(1)) >= 16;
if (check('Node.js', nodeOk, `v${nodeVersion}`, `Requires v16+, found ${nodeVersion}`)) {
  passed++;
} else {
  failed++;
}

// 2. Check package.json
const packageJsonExists = fs.existsSync(path.join(__dirname, 'package.json'));
if (check('package.json', packageJsonExists, 'Found', 'Missing - run pnpm init')) {
  passed++;
} else {
  failed++;
}

// 3. Check .env.local
const envExists = fs.existsSync(path.join(__dirname, '.env.local'));
if (check('.env.local', envExists, 'Found', 'Missing - copy from .env.example')) {
  passed++;
  
  // Check env variables
  if (envExists) {
    const env = fs.readFileSync(path.join(__dirname, '.env.local'), 'utf8');
    
    const requiredVars = [
      'MYSQL_HOST',
      'MYSQL_USER',
      'MYSQL_PASSWORD',
      'MYSQL_DATABASE',
      'JWT_SECRET',
    ];
    
    requiredVars.forEach((varName) => {
      const exists = env.includes(`${varName}=`);
      if (check(`  ├─ ${varName}`, exists, 'Set', 'Not set')) {
        passed++;
      } else {
        failed++;
      }
    });
  }
} else {
  failed++;
}

// 4. Check required directories
const dirs = ['components', 'app', 'lib', 'hooks', 'public'];
dirs.forEach((dir) => {
  const exists = fs.existsSync(path.join(__dirname, dir));
  if (check(`Directory: ${dir}`, exists, 'Found', 'Missing')) {
    passed++;
  } else {
    failed++;
  }
});

// 5. Check key files
const keyFiles = [
  'app/page.tsx',
  'app/layout.tsx',
  'lib/auth.ts',
  'lib/db.ts',
  'components/LoginForm.tsx',
  'public/onecircle-schema.sql',
];

keyFiles.forEach((file) => {
  const exists = fs.existsSync(path.join(__dirname, file));
  if (check(`File: ${file}`, exists, 'Found', 'Missing')) {
    passed++;
  } else {
    failed++;
  }
});

// 6. Check if node_modules exists
const nodeModulesExists = fs.existsSync(path.join(__dirname, 'node_modules'));
if (check('Dependencies', nodeModulesExists, 'Installed', 'Run: pnpm install')) {
  passed++;
} else {
  failed++;
}

// 7. Check database configuration
log('\n=== Database Configuration ===\n', 'blue');

const dbConfig = {
  host: 'sql211.infinityfree.com',
  user: 'if0_40961944',
  database: 'if0_40961944_onecircle',
  port: '3306',
};

Object.entries(dbConfig).forEach(([key, value]) => {
  log(`  ${key}: ${value}`, 'yellow');
});

// Summary
log('\n=== Verification Summary ===\n', 'blue');
const total = passed + failed;
const percentage = Math.round((passed / total) * 100);

log(`Passed: ${passed}/${total} (${percentage}%)`, passed === total ? 'green' : 'yellow');

if (failed > 0) {
  log(`\n⚠ Fix ${failed} issues before proceeding.\n`, 'yellow');
  process.exit(1);
} else {
  log('\n✓ Everything looks good! Ready to start development.\n', 'green');
  log('Next steps:', 'blue');
  log('  1. pnpm install (if not done)');
  log('  2. Import SQL schema to database');
  log('  3. pnpm dev');
  log('  4. Open http://localhost:3000\n');
  process.exit(0);
}
