const express = require('express');
const nestedRouter = express.Router({ mergeParams: true });
const flatRouter = express.Router();
const db = require('../db');
const { authenticateToken } = require('../middleware/auth');

// --- Nested Routes (mounted on /api/posts/:postId/comments) ---

// Get comments for a specific post
nestedRouter.get('/', async (req, res) => {
  const postId = req.params.postId;

  try {
    const post = await db.get('SELECT id FROM posts WHERE id = ?', [postId]);
    if (!post) {
      return res.status(404).json({ error: 'Post not found.' });
    }

    const comments = await db.all(
      `SELECT comments.*, users.username as author 
       FROM comments 
       JOIN users ON comments.user_id = users.id 
       WHERE comments.post_id = ? 
       ORDER BY comments.created_at ASC`,
      [postId]
    );

    return res.status(200).json(comments);
  } catch (err) {
    console.error('Fetch Comments Error:', err);
    return res.status(500).json({ error: 'Internal server error.' });
  }
});

// Add a comment to a specific post (Auth Required)
nestedRouter.post('/', authenticateToken, async (req, res) => {
  const postId = req.params.postId;
  const { content } = req.body;

  if (!content || !content.trim()) {
    return res.status(400).json({ error: 'Comment content is required.' });
  }

  try {
    const post = await db.get('SELECT id FROM posts WHERE id = ?', [postId]);
    if (!post) {
      return res.status(404).json({ error: 'Post not found.' });
    }

    const result = await db.run(
      'INSERT INTO comments (post_id, user_id, content) VALUES (?, ?, ?)',
      [postId, req.user.id, content.trim()]
    );

    const newComment = await db.get(
      `SELECT comments.*, users.username as author 
       FROM comments 
       JOIN users ON comments.user_id = users.id 
       WHERE comments.id = ?`,
      [result.id]
    );

    return res.status(201).json(newComment);
  } catch (err) {
    console.error('Create Comment Error:', err);
    return res.status(500).json({ error: 'Internal server error.' });
  }
});


// --- Flat Routes (mounted on /api/comments) ---

// Delete a comment (Auth Required)
flatRouter.delete('/:id', authenticateToken, async (req, res) => {
  const commentId = req.params.id;

  try {
    // Get comment details and parent post owner id
    const comment = await db.get(
      `SELECT comments.*, posts.user_id as post_owner_id 
       FROM comments 
       JOIN posts ON comments.post_id = posts.id 
       WHERE comments.id = ?`,
      [commentId]
    );

    if (!comment) {
      return res.status(404).json({ error: 'Comment not found.' });
    }

    // A comment can be deleted by either the comment owner OR the post owner
    if (comment.user_id !== req.user.id && comment.post_owner_id !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden. You do not have permission to delete this comment.' });
    }

    await db.run('DELETE FROM comments WHERE id = ?', [commentId]);
    return res.status(200).json({ message: 'Comment deleted successfully.' });
  } catch (err) {
    console.error('Delete Comment Error:', err);
    return res.status(500).json({ error: 'Internal server error.' });
  }
});

module.exports = {
  nestedRouter,
  flatRouter
};
