const express = require('express');
const path = require('path');
const cookieParser = require('cookie-parser');
const db = require('./db'); // Initializes SQLite schema

const app = express();
const PORT = process.env.PORT || 3000;

// Standard Middlewares
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// Serve static frontend assets
app.use(express.static(path.join(__dirname, 'public')));

// Import API Routers
const authRouter = require('./routes/auth');
const postsRouter = require('./routes/posts');
const { nestedRouter: nestedCommentsRouter, flatRouter: flatCommentsRouter } = require('./routes/comments');

// Mount API Endpoints
app.use('/api/auth', authRouter);
app.use('/api/posts', postsRouter);
app.use('/api/posts/:postId/comments', nestedCommentsRouter);
app.use('/api/comments', flatCommentsRouter);

// Fallback: Serve public/index.html for any GET request that doesn't match the API routes
// This enables clean SPA-like routing on the frontend
app.use((req, res, next) => {
  if (req.method === 'GET' && !req.path.startsWith('/api/')) {
    return res.sendFile(path.join(__dirname, 'public', 'index.html'));
  }
  next();
});

// Global Error Handler
app.use((err, req, res, next) => {
  console.error('Unhandled Server Error:', err);
  res.status(500).json({ error: 'Something went wrong on the server.' });
});

// Start Express Server
app.listen(PORT, () => {
  console.log(`================================================`);
  console.log(`  Blog Platform server started successfully!   `);
  console.log(`  Local URL: http://localhost:${PORT}          `);
  console.log(`================================================`);
});
