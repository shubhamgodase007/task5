const express = require('express');
const router = express.Router();
const db = require('../db');
const { authenticateToken } = require('../middleware/auth');

// Get All Posts (with optional search and tag filters)
router.get('/', async (req, res) => {
  const { search, tag } = req.query;

  let sql = `
    SELECT posts.id, posts.user_id, posts.title, posts.content, posts.tags, posts.created_at, posts.updated_at, 
           users.username as author, COUNT(comments.id) as comment_count
    FROM posts
    JOIN users ON posts.user_id = users.id
    LEFT JOIN comments ON posts.id = comments.post_id
  `;
  
  const conditions = [];
  const params = [];

  if (search) {
    conditions.push('(posts.title LIKE ? OR posts.content LIKE ?)');
    const searchTerm = `%${search}%`;
    params.push(searchTerm, searchTerm);
  }

  if (tag) {
    conditions.push('posts.tags LIKE ?');
    params.push(`%${tag}%`);
  }

  if (conditions.length > 0) {
    sql += ' WHERE ' + conditions.join(' AND ');
  }

  sql += ' GROUP BY posts.id ORDER BY posts.created_at DESC';

  try {
    const posts = await db.all(sql, params);
    return res.status(200).json(posts);
  } catch (err) {
    console.error('Fetch Posts Error:', err);
    return res.status(500).json({ error: 'Internal server error.' });
  }
});

// Get Single Post
router.get('/:id', async (req, res) => {
  const postId = req.params.id;

  try {
    const post = await db.get(
      `SELECT posts.*, users.username as author 
       FROM posts 
       JOIN users ON posts.user_id = users.id 
       WHERE posts.id = ?`,
      [postId]
    );

    if (!post) {
      return res.status(404).json({ error: 'Post not found.' });
    }

    return res.status(200).json(post);
  } catch (err) {
    console.error('Fetch Single Post Error:', err);
    return res.status(500).json({ error: 'Internal server error.' });
  }
});

// Create Post (Auth Required)
router.post('/', authenticateToken, async (req, res) => {
  const { title, content, tags } = req.body;

  if (!title || !content) {
    return res.status(400).json({ error: 'Title and content are required.' });
  }

  // Clean tags input: trim and format as comma-separated
  let formattedTags = '';
  if (tags) {
    formattedTags = tags
      .split(',')
      .map(t => t.trim())
      .filter(t => t.length > 0)
      .join(',');
  }

  try {
    const result = await db.run(
      'INSERT INTO posts (user_id, title, content, tags) VALUES (?, ?, ?, ?)',
      [req.user.id, title.trim(), content.trim(), formattedTags]
    );

    const newPost = await db.get('SELECT * FROM posts WHERE id = ?', [result.id]);
    return res.status(201).json(newPost);
  } catch (err) {
    console.error('Create Post Error:', err);
    return res.status(500).json({ error: 'Internal server error.' });
  }
});

// Update Post (Auth Required, Owner Only)
router.put('/:id', authenticateToken, async (req, res) => {
  const postId = req.params.id;
  const { title, content, tags } = req.body;

  if (!title || !content) {
    return res.status(400).json({ error: 'Title and content are required.' });
  }

  try {
    // Check if post exists and verify ownership
    const post = await db.get('SELECT * FROM posts WHERE id = ?', [postId]);

    if (!post) {
      return res.status(404).json({ error: 'Post not found.' });
    }

    if (post.user_id !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden. You do not own this post.' });
    }

    let formattedTags = '';
    if (tags) {
      formattedTags = tags
        .split(',')
        .map(t => t.trim())
        .filter(t => t.length > 0)
        .join(',');
    }

    await db.run(
      'UPDATE posts SET title = ?, content = ?, tags = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
      [title.trim(), content.trim(), formattedTags, postId]
    );

    const updatedPost = await db.get('SELECT * FROM posts WHERE id = ?', [postId]);
    return res.status(200).json(updatedPost);
  } catch (err) {
    console.error('Update Post Error:', err);
    return res.status(500).json({ error: 'Internal server error.' });
  }
});

// Delete Post (Auth Required, Owner Only)
router.delete('/:id', authenticateToken, async (req, res) => {
  const postId = req.params.id;

  try {
    // Check if post exists and verify ownership
    const post = await db.get('SELECT * FROM posts WHERE id = ?', [postId]);

    if (!post) {
      return res.status(404).json({ error: 'Post not found.' });
    }

    if (post.user_id !== req.user.id) {
      return res.status(403).json({ error: 'Forbidden. You do not own this post.' });
    }

    await db.run('DELETE FROM posts WHERE id = ?', [postId]);
    return res.status(200).json({ message: 'Post deleted successfully.' });
  } catch (err) {
    console.error('Delete Post Error:', err);
    return res.status(500).json({ error: 'Internal server error.' });
  }
});

module.exports = router;
