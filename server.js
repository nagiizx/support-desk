// server.js
const express = require('express');
const cors = require('cors');
const db = require('./database');

const app = express();
const PORT = 3002;

app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// ---- HELPER: Search knowledge base for relevant articles ----
// This reads the customer question and finds the most relevant
// articles from our knowledge base to help answer it.
function searchKnowledgeBase(question) {
  const articles = db.prepare('SELECT * FROM knowledge_base').all();
  const questionLower = question.toLowerCase();

  // Score each article by how many words match the question
  const scored = articles.map(article => {
    const words = questionLower.split(/\s+/);
    let score = 0;
    words.forEach(word => {
      if (word.length > 3) {
        if (article.title.toLowerCase().includes(word)) score += 2;
        if (article.content.toLowerCase().includes(word)) score += 1;
      }
    });
    return { ...article, score };
  });

  // Return top 2 most relevant articles
  return scored
    .filter(a => a.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 2);
}

// ---- TICKETS ----

// Get all tickets
app.get('/api/tickets', (req, res) => {
  const { status } = req.query;
  let tickets;
  if (status) {
    tickets = db.prepare('SELECT * FROM tickets WHERE status = ? ORDER BY created_at DESC').all(status);
  } else {
    tickets = db.prepare('SELECT * FROM tickets ORDER BY created_at DESC').all();
  }
  res.json(tickets);
});

// Get one ticket
app.get('/api/tickets/:id', (req, res) => {
  const ticket = db.prepare('SELECT * FROM tickets WHERE id = ?').get(req.params.id);
  if (!ticket) return res.status(404).json({ error: 'Ticket not found.' });
  res.json(ticket);
});

// Create new ticket
app.post('/api/tickets', async (req, res) => {
  const { customer_name, subject, message } = req.body;

  if (!customer_name || !subject || !message) {
    return res.status(400).json({ error: 'Please fill in all fields.' });
  }

  // Search knowledge base for relevant articles
  const relevantArticles = searchKnowledgeBase(message);

  // Build context from relevant articles
  const context = relevantArticles.length > 0
    ? relevantArticles.map(a => `${a.title}: ${a.content}`).join('\n\n')
    : 'No relevant articles found.';

  // Ask AI to suggest an answer
  let suggestedAnswer = relevantArticles.length > 0
    ? `Based on our knowledge base:\n\n${relevantArticles[0].content}`
    : 'No relevant information found in knowledge base. Please write a custom answer.';

  try {
    const prompt = `
You are a friendly customer support agent.

Customer question: "${message}"

Relevant company information:
${context}

Write a short, helpful, professional reply to the customer.
Be friendly. Use simple language.
Keep it under 100 words.
Do not make up information not in the company information above.
If you cannot answer from the information given, say: "Thank you for contacting us. A support agent will look into this and reply within 24 hours."
`;

    const response = await fetch('http://localhost:11434/api/generate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'llama3.2',
        prompt,
        stream: false
      })
    });

    const data = await response.json();
    if (data.response) suggestedAnswer = data.response;

  } catch (err) {
    console.log('Ollama not available:', err.message);
  }

  // Save ticket to database
  const result = db.prepare(`
    INSERT INTO tickets (customer_name, subject, message, suggested_answer)
    VALUES (?, ?, ?, ?)
  `).run(customer_name, subject, message, suggestedAnswer);

  res.json({
    id: result.lastInsertRowid,
    customer_name,
    subject,
    message,
    suggested_answer: suggestedAnswer,
    status: 'open'
  });
});

// Resolve a ticket
app.put('/api/tickets/:id/resolve', (req, res) => {
  const { final_answer } = req.body;
  db.prepare(`
    UPDATE tickets
    SET status = 'resolved', final_answer = ?, resolved_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `).run(final_answer, req.params.id);
  res.json({ success: true });
});

// Delete a ticket
app.delete('/api/tickets/:id', (req, res) => {
  db.prepare('DELETE FROM tickets WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

// ---- KNOWLEDGE BASE ----

// Get all articles
app.get('/api/knowledge', (req, res) => {
  const articles = db.prepare('SELECT * FROM knowledge_base ORDER BY created_at DESC').all();
  res.json(articles);
});

// Add article
app.post('/api/knowledge', (req, res) => {
  const { title, content } = req.body;
  if (!title || !content) {
    return res.status(400).json({ error: 'Title and content are required.' });
  }
  const result = db.prepare('INSERT INTO knowledge_base (title, content) VALUES (?, ?)').run(title, content);
  res.json({ id: result.lastInsertRowid, title, content });
});

// Delete article
app.delete('/api/knowledge/:id', (req, res) => {
  db.prepare('DELETE FROM knowledge_base WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

// ---- DASHBOARD STATS ----
app.get('/api/stats', (req, res) => {
  const total = db.prepare('SELECT COUNT(*) as c FROM tickets').get().c;
  const open = db.prepare("SELECT COUNT(*) as c FROM tickets WHERE status = 'open'").get().c;
  const resolved = db.prepare("SELECT COUNT(*) as c FROM tickets WHERE status = 'resolved'").get().c;
  const knowledge = db.prepare('SELECT COUNT(*) as c FROM knowledge_base').get().c;
  res.json({ total, open, resolved, knowledge });
});

app.listen(PORT, () => {
  console.log(`Support Desk running at http://localhost:${PORT}`);
});