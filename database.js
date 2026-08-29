// database.js
const Database = require('better-sqlite3');
const db = new Database('support.db');

db.exec(`
  CREATE TABLE IF NOT EXISTS tickets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    customer_name TEXT NOT NULL,
    subject TEXT NOT NULL,
    message TEXT NOT NULL,
    status TEXT DEFAULT 'open',
    suggested_answer TEXT,
    final_answer TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    resolved_at DATETIME
  );

  CREATE TABLE IF NOT EXISTS knowledge_base (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

// Add sample knowledge base articles if empty
const count = db.prepare('SELECT COUNT(*) as c FROM knowledge_base').get();
if (count.c === 0) {
  const insert = db.prepare('INSERT INTO knowledge_base (title, content) VALUES (?, ?)');
  insert.run('Password Reset', 'To reset your password, go to the login page and click "Forgot Password". Enter your email address and we will send you a reset link within 5 minutes. Check your spam folder if you do not see it.');
  insert.run('Billing and Invoices', 'Invoices are sent automatically on the 1st of every month to your registered email. You can also download past invoices from your account dashboard under Settings > Billing. We accept Visa, Mastercard, and PayPal.');
  insert.run('Cancel Subscription', 'To cancel your subscription, go to Settings > Subscription and click Cancel Plan. Your access continues until the end of your billing period. We do not offer refunds for partial months.');
  insert.run('Account Setup', 'After signing up, verify your email address by clicking the link we sent you. Then complete your profile under Settings > Profile. You can invite team members from Settings > Team.');
  insert.run('Technical Support', 'If you are experiencing technical issues, first try clearing your browser cache and cookies. If the problem continues, try a different browser. For persistent issues, contact us with your browser name, version, and a screenshot of the error.');
}

module.exports = db;