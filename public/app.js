// --- State Management ---
const state = {
  user: null,
  posts: [],
  activeTag: '',
  searchQuery: '',
  initialized: false
};

// --- DOM Elements ---
const elements = {
  appRoot: document.getElementById('app-root'),
  navActions: document.getElementById('nav-actions'),
  navLogo: document.getElementById('nav-logo'),
  globalSearch: document.getElementById('global-search'),
  authModal: document.getElementById('auth-modal'),
  authModalClose: document.getElementById('auth-modal-close'),
  tabLogin: document.getElementById('tab-login'),
  tabRegister: document.getElementById('tab-register'),
  loginForm: document.getElementById('login-form'),
  registerForm: document.getElementById('register-form'),
  authErrorBanner: document.getElementById('auth-error-banner'),
  toastContainer: document.getElementById('toast-container')
};

// --- Toast System ---
function showToast(message, type = 'success') {
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.innerHTML = `
    <span>${message}</span>
    <button style="background:none;border:none;color:inherit;cursor:pointer;margin-left:10px;">&times;</button>
  `;
  
  elements.toastContainer.appendChild(toast);
  
  // Close toast on click
  toast.querySelector('button').addEventListener('click', () => {
    toast.classList.add('fade-out');
    setTimeout(() => toast.remove(), 300);
  });
  
  // Auto remove
  setTimeout(() => {
    if (toast.parentNode) {
      toast.classList.add('fade-out');
      setTimeout(() => toast.remove(), 300);
    }
  }, 4000);
}

// --- API Helpers ---
async function apiRequest(url, options = {}) {
  try {
    const res = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options.headers
      }
    });
    
    const data = await res.json();
    
    if (!res.ok) {
      throw new Error(data.error || 'Something went wrong');
    }
    
    return data;
  } catch (err) {
    console.error(`API Error on ${url}:`, err);
    throw err;
  }
}

// Check if user is authenticated on boot
async function checkAuth() {
  try {
    const data = await apiRequest('/api/auth/me');
    state.user = data.user;
  } catch (err) {
    state.user = null;
  }
  updateNavbar();
}

// --- Custom Markdown Parser ---
function escapeHTML(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function renderMarkdown(md) {
  if (!md) return '';
  let html = escapeHTML(md);

  // 1. Code blocks protection
  const codeBlocks = [];
  html = html.replace(/```([\s\S]*?)```/g, (match, code) => {
    codeBlocks.push(code.trim());
    return `__CODE_BLOCK_${codeBlocks.length - 1}__`;
  });

  // 2. Inline code protection
  const inlineCodes = [];
  html = html.replace(/`([^`]+)`/g, (match, code) => {
    inlineCodes.push(code);
    return `__INLINE_CODE_${inlineCodes.length - 1}__`;
  });

  // 3. Headers
  html = html.replace(/^### (.*$)/gim, '<h3>$1</h3>');
  html = html.replace(/^## (.*$)/gim, '<h2>$1</h2>');
  html = html.replace(/^# (.*$)/gim, '<h1>$1</h1>');

  // 4. Blockquotes
  html = html.replace(/^\s*&gt;\s+(.*$)/gim, '<blockquote>$1</blockquote>');

  // 5. Bold & Italic
  html = html.replace(/\*\*([\s\S]*?)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\*([\s\S]*?)\*/g, '<em>$1</em>');

  // 6. Lists
  html = html.replace(/^\s*-\s+(.*$)/gim, '<li>$1</li>');
  html = html.replace(/^\s*\*\s+(.*$)/gim, '<li>$1</li>');

  // 7. Links
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');

  // 8. Restore Inline Code
  html = html.replace(/__INLINE_CODE_(\d+)__/g, (match, index) => {
    return `<code>${inlineCodes[index]}</code>`;
  });

  // 9. Restore Code Blocks
  html = html.replace(/__CODE_BLOCK_(\d+)__/g, (match, index) => {
    return `<pre><code>${codeBlocks[index]}</code></pre>`;
  });

  // 10. Paragraphs & List nesting
  const lines = html.split(/\n/);
  let finalHtml = '';
  let inList = false;

  for (let line of lines) {
    line = line.trim();
    if (line.startsWith('<li>')) {
      if (!inList) {
        finalHtml += '<ul>';
        inList = true;
      }
      finalHtml += line;
    } else {
      if (inList) {
        finalHtml += '</ul>';
        inList = false;
      }
      if (line.match(/^<(h\d|pre|blockquote|a|ul|ol|li)/)) {
        finalHtml += line;
      } else if (line.length > 0) {
        finalHtml += `<p>${line}</p>`;
      }
    }
  }
  if (inList) finalHtml += '</ul>';

  return finalHtml;
}

// --- UI Renderer ---

// Update Navbar based on Auth state
function updateNavbar() {
  if (state.user) {
    elements.navActions.innerHTML = `
      <div class="nav-user">
        <span class="nav-username">⚡ ${escapeHTML(state.user.username)}</span>
        <button class="btn btn-primary btn-sm" id="btn-create-post">Create Post</button>
        <button class="btn btn-secondary btn-sm" id="btn-logout">Logout</button>
      </div>
    `;
    
    // Bind actions
    document.getElementById('btn-create-post').addEventListener('click', () => {
      window.location.hash = '#/create';
    });
    document.getElementById('btn-logout').addEventListener('click', handleLogout);
  } else {
    elements.navActions.innerHTML = `
      <button class="btn btn-secondary btn-sm" id="btn-open-login">Sign In</button>
      <button class="btn btn-primary btn-sm" id="btn-open-register">Register</button>
    `;
    
    // Bind actions
    document.getElementById('btn-open-login').addEventListener('click', () => openAuthModal(true));
    document.getElementById('btn-open-register').addEventListener('click', () => openAuthModal(false));
  }
}

// Render loading spinner
function renderLoading() {
  elements.appRoot.innerHTML = `
    <div class="loading-container">
      <div class="spinner"></div>
      <p>Fetching data from the DevVerse...</p>
    </div>
  `;
}

// View: Post Feed (Dashboard)
async function renderFeed() {
  // Sync search bar visibility in navbar
  elements.globalSearch.parentElement.style.display = 'block';
  elements.globalSearch.value = state.searchQuery;

  renderLoading();

  try {
    let url = '/api/posts';
    const params = [];
    if (state.searchQuery) params.push(`search=${encodeURIComponent(state.searchQuery)}`);
    if (state.activeTag) params.push(`tag=${encodeURIComponent(state.activeTag)}`);
    if (params.length > 0) url += `?${params.join('&')}`;

    const posts = await apiRequest(url);
    state.posts = posts;

    // Collect all tags for filters
    const allTags = new Set();
    posts.forEach(post => {
      if (post.tags) {
        post.tags.split(',').forEach(tag => allTags.add(tag.trim()));
      }
    });

    let tagsHTML = `<span class="tag-pill ${!state.activeTag ? 'active' : ''}" data-tag="">All Posts</span>`;
    allTags.forEach(tag => {
      tagsHTML += `<span class="tag-pill ${state.activeTag === tag ? 'active' : ''}" data-tag="${escapeHTML(tag)}">#${escapeHTML(tag)}</span>`;
    });

    let postsHTML = '';
    if (posts.length === 0) {
      postsHTML = `
        <div class="empty-state">
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>
          <h3>No articles found</h3>
          <p>We couldn't find any articles matching your search. Be the first to share your thoughts!</p>
        </div>
      `;
    } else {
      postsHTML = `
        <div class="posts-grid">
          ${posts.map(post => {
            const dateStr = new Date(post.created_at).toLocaleDateString(undefined, {
              month: 'short',
              day: 'numeric',
              year: 'numeric'
            });
            const excerpt = post.content.substring(0, 150) + (post.content.length > 150 ? '...' : '');
            
            const postTagsHTML = post.tags 
              ? post.tags.split(',').map(tag => `<span class="tag-pill tag-post-card">#${escapeHTML(tag.trim())}</span>`).join(' ')
              : '';

            return `
              <article class="post-card">
                <div>
                  <div class="post-card-tags">${postTagsHTML}</div>
                  <h3 class="post-card-title">${escapeHTML(post.title)}</h3>
                  <p class="post-card-excerpt">${escapeHTML(excerpt)}</p>
                </div>
                <div>
                  <div class="post-card-footer">
                    <div class="post-card-meta">
                      <span class="post-card-author">By ${escapeHTML(post.author)}</span>
                      <span>${dateStr}</span>
                    </div>
                    <a href="#/posts/${post.id}" class="post-card-comments-count">
                      <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>
                      <span>${post.comment_count || 0}</span>
                    </a>
                  </div>
                  <a href="#/posts/${post.id}" class="btn btn-secondary btn-block btn-sm" style="margin-top: 15px;">Read Article</a>
                </div>
              </article>
            `;
          }).join('')}
        </div>
      `;
    }

    elements.appRoot.innerHTML = `
      <div class="feed-header">
        <div class="feed-title">
          <h1>Explore the <span class="gradient-text">DevVerse</span></h1>
          <p>Knowledge, insights, and ideas shared by developers for developers.</p>
        </div>
      </div>
      
      <div class="mobile-search-wrapper" style="margin-bottom: 1.5rem;">
        <div class="nav-search-bar mobile-search">
          <svg class="search-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
          <input type="text" id="mobile-search-input" placeholder="Search articles...">
        </div>
      </div>

      <div class="tags-bar" id="tags-bar">
        ${tagsHTML}
      </div>

      ${postsHTML}
    `;

    // Bind Search Input inside view for Mobile
    const mobileSearch = document.getElementById('mobile-search-input');
    if (mobileSearch) {
      mobileSearch.value = state.searchQuery;
      mobileSearch.addEventListener('input', (e) => {
        state.searchQuery = e.target.value;
        elements.globalSearch.value = e.target.value;
        debounceRenderFeed();
      });
    }

    // Bind Tag clicks
    document.getElementById('tags-bar').addEventListener('click', (e) => {
      if (e.target.classList.contains('tag-pill') && !e.target.classList.contains('tag-post-card')) {
        state.activeTag = e.target.getAttribute('data-tag');
        renderFeed();
      }
    });

  } catch (err) {
    elements.appRoot.innerHTML = `
      <div class="empty-state">
        <h3 style="color:#f87171;">Failed to load posts</h3>
        <p>${escapeHTML(err.message)}</p>
        <button class="btn btn-primary" onclick="renderFeed()" style="margin-top:20px;">Retry</button>
      </div>
    `;
  }
}

// Debounce helper for searching
let searchTimeout;
function debounceRenderFeed() {
  clearTimeout(searchTimeout);
  searchTimeout = setTimeout(() => {
    renderFeed();
  }, 300);
}

// View: Post Details & Comments
async function renderPost(postId) {
  elements.globalSearch.parentElement.style.display = 'none'; // Hide search bar
  renderLoading();

  try {
    const post = await apiRequest(`/api/posts/${postId}`);
    const comments = await apiRequest(`/api/posts/${postId}/comments`);

    const dateStr = new Date(post.created_at).toLocaleDateString(undefined, {
      month: 'long',
      day: 'numeric',
      year: 'numeric'
    });

    const isAuthor = state.user && state.user.id === post.user_id;
    const authorActionsHTML = isAuthor 
      ? `
        <div class="post-detail-actions">
          <button class="btn btn-secondary btn-sm" id="btn-edit-post">Edit Post</button>
          <button class="btn btn-danger btn-sm" id="btn-delete-post">Delete Post</button>
        </div>
      `
      : '';

    const postTagsHTML = post.tags 
      ? post.tags.split(',').map(tag => `<span class="tag-pill tag-post-card">#${escapeHTML(tag.trim())}</span>`).join(' ')
      : '';

    // Comment Form HTML
    const commentFormHTML = state.user
      ? `
        <form id="comment-form" class="comment-form">
          <div class="comment-form-group">
            <textarea id="comment-text" required placeholder="Join the discussion... Type your comment here."></textarea>
            <div>
              <button type="submit" class="btn btn-primary btn-sm">Post Comment</button>
            </div>
          </div>
        </form>
      `
      : `
        <div class="comment-unauthorized">
          <p>You must be signed in to join the discussion.</p>
          <button class="btn btn-outline btn-sm" style="margin-top:10px;" id="btn-comment-signin">Sign In</button>
        </div>
      `;

    // Comments List HTML
    const commentsListHTML = comments.length === 0
      ? '<p class="text-muted" id="no-comments-msg">No comments yet. Share your thoughts!</p>'
      : `
        <div class="comments-list" id="comments-list">
          ${comments.map(comment => {
            const commentDate = new Date(comment.created_at).toLocaleDateString(undefined, {
              month: 'short',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit'
            });

            // Comment can be deleted by comment author OR the post owner
            const canDeleteComment = state.user && (state.user.id === comment.user_id || state.user.id === post.user_id);
            const deleteBtnHTML = canDeleteComment
              ? `<button class="btn btn-danger btn-sm comment-delete-btn" data-comment-id="${comment.id}" style="padding: 2px 8px; font-size: 0.75rem;">Delete</button>`
              : '';

            return `
              <div class="comment-card" id="comment-${comment.id}">
                <div class="comment-header">
                  <div class="comment-author-info">
                    <span class="comment-author">@${escapeHTML(comment.author)}</span>
                    <span class="comment-date">${commentDate}</span>
                  </div>
                  ${deleteBtnHTML}
                </div>
                <p class="comment-body">${escapeHTML(comment.content)}</p>
              </div>
            `;
          }).join('')}
        </div>
      `;

    elements.appRoot.innerHTML = `
      <div style="margin-bottom: 20px;">
        <a href="#/" class="btn btn-secondary btn-sm">
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg>
          Back to Feed
        </a>
      </div>

      <article class="post-detail-wrapper">
        <header class="post-detail-header">
          <div style="margin-bottom: 10px;">${postTagsHTML}</div>
          <h1 style="font-size:2.5rem; line-height:1.2;">${escapeHTML(post.title)}</h1>
          
          <div class="post-detail-meta">
            <span>
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg>
              Written by <strong>${escapeHTML(post.author)}</strong>
            </span>
            <span>
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect><line x1="16" y1="2" x2="16" y2="6"></line><line x1="8" y1="2" x2="8" y2="6"></line><line x1="3" y1="10" x2="21" y2="10"></line></svg>
              ${dateStr}
            </span>
          </div>

          ${authorActionsHTML}
        </header>

        <section class="post-detail-content">
          ${renderMarkdown(post.content)}
        </section>

        <section class="comments-section">
          <h3>Discussion (${comments.length})</h3>
          
          ${commentFormHTML}
          
          <div style="margin-top:20px;">
            ${commentsListHTML}
          </div>
        </section>
      </article>
    `;

    // Bind Edit/Delete buttons
    if (isAuthor) {
      document.getElementById('btn-edit-post').addEventListener('click', () => {
        window.location.hash = `#/edit/${postId}`;
      });
      document.getElementById('btn-delete-post').addEventListener('click', () => handleDeletePost(postId));
    }

    // Bind Comment Signin button
    const commentSignin = document.getElementById('btn-comment-signin');
    if (commentSignin) {
      commentSignin.addEventListener('click', () => openAuthModal(true));
    }

    // Bind Comment submit
    const commentForm = document.getElementById('comment-form');
    if (commentForm) {
      commentForm.addEventListener('submit', (e) => handleCreateComment(e, postId));
    }

    // Bind Delete comment buttons
    const commentsContainer = document.getElementById('comments-list');
    if (commentsContainer) {
      commentsContainer.addEventListener('click', handleDeleteComment);
    }

  } catch (err) {
    elements.appRoot.innerHTML = `
      <div class="empty-state">
        <h3 style="color:#f87171;">Failed to load article</h3>
        <p>${escapeHTML(err.message)}</p>
        <a href="#/" class="btn btn-primary" style="margin-top:20px;">Return to Feed</a>
      </div>
    `;
  }
}

// View: Create / Edit Blog Post Editor
async function renderEditor(postId = null) {
  elements.globalSearch.parentElement.style.display = 'none'; // Hide search bar

  let post = { title: '', content: '', tags: '' };
  const isEdit = !!postId;

  if (isEdit) {
    renderLoading();
    try {
      post = await apiRequest(`/api/posts/${postId}`);
      // Verify ownership
      if (!state.user || state.user.id !== post.user_id) {
        showToast('You are not authorized to edit this post.', 'error');
        window.location.hash = '#/';
        return;
      }
    } catch (err) {
      showToast(err.message, 'error');
      window.location.hash = '#/';
      return;
    }
  } else {
    // If creating, user must be logged in
    if (!state.user) {
      showToast('You must sign in to create a post.', 'error');
      window.location.hash = '#/';
      openAuthModal(true);
      return;
    }
  }

  elements.appRoot.innerHTML = `
    <div class="editor-wrapper">
      <h2 style="font-size:2rem; margin-bottom:1.5rem;">${isEdit ? 'Edit Post' : 'Create New Article'}</h2>
      
      <form id="editor-form" class="editor-form">
        <div class="form-group">
          <label for="editor-title">Title</label>
          <input type="text" id="editor-title" required placeholder="Give your article a catchy title" value="${escapeHTML(post.title)}">
        </div>

        <div class="form-group">
          <label for="editor-tags">Tags (Comma-separated)</label>
          <input type="text" id="editor-tags" placeholder="javascript, webdev, tutorial" value="${escapeHTML(post.tags)}">
        </div>

        <div class="editor-split">
          <div class="editor-textarea-wrapper">
            <label for="editor-content" style="font-size:0.95rem; font-weight:500; margin-bottom:8px;">Content (Markdown supported)</label>
            <textarea id="editor-content" required placeholder="Write your post here using Markdown...\n\nUse # for headers\nUse **bold** for emphasis\nUse \`code\` for inline code snippets\nUse \`\`\`\ncode blocks\n\`\`\` for segments of code.">${escapeHTML(post.content)}</textarea>
          </div>

          <div class="editor-preview-wrapper">
            <div class="preview-header">Live Markdown Preview</div>
            <div class="preview-content post-detail-content" id="editor-preview">
              ${renderMarkdown(post.content)}
            </div>
          </div>
        </div>

        <div class="editor-actions">
          <button type="button" class="btn btn-secondary" id="btn-editor-cancel">Cancel</button>
          <button type="submit" class="btn btn-primary">${isEdit ? 'Save Changes' : 'Publish Article'}</button>
        </div>
      </form>
    </div>
  `;

  const titleInput = document.getElementById('editor-title');
  const tagsInput = document.getElementById('editor-tags');
  const contentInput = document.getElementById('editor-content');
  const previewDiv = document.getElementById('editor-preview');

  // Bind live preview rendering
  contentInput.addEventListener('input', () => {
    previewDiv.innerHTML = renderMarkdown(contentInput.value);
  });

  // Bind cancel action
  document.getElementById('btn-editor-cancel').addEventListener('click', () => {
    if (isEdit) {
      window.location.hash = `#/posts/${postId}`;
    } else {
      window.location.hash = '#/';
    }
  });

  // Bind submit action
  document.getElementById('editor-form').addEventListener('submit', async (e) => {
    e.preventDefault();

    const payload = {
      title: titleInput.value,
      tags: tagsInput.value,
      content: contentInput.value
    };

    try {
      let savedPost;
      if (isEdit) {
        savedPost = await apiRequest(`/api/posts/${postId}`, {
          method: 'PUT',
          body: JSON.stringify(payload)
        });
        showToast('Article updated successfully!', 'success');
      } else {
        savedPost = await apiRequest('/api/posts', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        showToast('Article published successfully!', 'success');
      }
      window.location.hash = `#/posts/${savedPost.id}`;
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
}

// --- Action Handlers ---

// Handle Logout
async function handleLogout() {
  try {
    await apiRequest('/api/auth/logout', { method: 'POST' });
    state.user = null;
    updateNavbar();
    showToast('Signed out successfully.');
    
    // Redirect if user is on edit/create pages
    const currentHash = window.location.hash;
    if (currentHash === '#/create' || currentHash.startsWith('#/edit')) {
      window.location.hash = '#/';
    } else {
      // Refresh current page
      router();
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// Handle Delete Post
async function handleDeletePost(postId) {
  if (!confirm('Are you absolutely sure you want to delete this article? This action cannot be undone.')) {
    return;
  }

  try {
    await apiRequest(`/api/posts/${postId}`, { method: 'DELETE' });
    showToast('Article deleted successfully.');
    window.location.hash = '#/';
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// Handle Create Comment
async function handleCreateComment(e, postId) {
  e.preventDefault();
  const commentTextarea = document.getElementById('comment-text');
  const content = commentTextarea.value;

  try {
    const newComment = await apiRequest(`/api/posts/${postId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ content })
    });

    commentTextarea.value = '';
    showToast('Comment posted successfully!');
    
    // Refresh post details to display comments
    renderPost(postId);
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// Handle Delete Comment
async function handleDeleteComment(e) {
  if (!e.target.classList.contains('comment-delete-btn')) return;

  const commentId = e.target.getAttribute('data-comment-id');
  if (!confirm('Delete this comment?')) return;

  try {
    await apiRequest(`/api/comments/${commentId}`, { method: 'DELETE' });
    showToast('Comment deleted successfully.');
    
    // Smooth remove from UI or reload
    const commentElement = document.getElementById(`comment-${commentId}`);
    if (commentElement) {
      commentElement.style.opacity = '0';
      commentElement.style.transform = 'translateY(10px)';
      commentElement.style.transition = 'all 0.3s ease';
      setTimeout(() => {
        // Re-render post details to update comment count & list properly
        const postId = window.location.hash.split('/').pop();
        renderPost(postId);
      }, 300);
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// --- Auth Modal Controllers ---

function openAuthModal(isLogin = true) {
  elements.authErrorBanner.classList.add('hidden');
  elements.authModal.classList.remove('hidden');
  switchAuthTab(isLogin);
}

function closeAuthModal() {
  elements.authModal.classList.add('hidden');
  elements.loginForm.reset();
  elements.registerForm.reset();
}

function switchAuthTab(isLogin) {
  elements.authErrorBanner.classList.add('hidden');
  if (isLogin) {
    elements.tabLogin.classList.add('active');
    elements.tabRegister.classList.remove('active');
    elements.loginForm.classList.remove('hidden');
    elements.registerForm.classList.add('hidden');
  } else {
    elements.tabLogin.classList.remove('active');
    elements.tabRegister.classList.add('active');
    elements.loginForm.classList.add('hidden');
    elements.registerForm.classList.remove('hidden');
  }
}

// Submit Handlers
elements.loginForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('login-email').value;
  const password = document.getElementById('login-password').value;

  try {
    const data = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
    
    state.user = data.user;
    updateNavbar();
    closeAuthModal();
    showToast(`Welcome back, ${data.user.username}!`);
    router(); // Re-trigger view loading
  } catch (err) {
    elements.authErrorBanner.textContent = err.message;
    elements.authErrorBanner.classList.remove('hidden');
  }
});

elements.registerForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const username = document.getElementById('register-username').value;
  const email = document.getElementById('register-email').value;
  const password = document.getElementById('register-password').value;

  try {
    const data = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username, email, password })
    });

    showToast(data.message, 'success');
    // Auto-switch to login tab and populate fields
    switchAuthTab(true);
    document.getElementById('login-email').value = email;
  } catch (err) {
    elements.authErrorBanner.textContent = err.message;
    elements.authErrorBanner.classList.remove('hidden');
  }
});

// Modal Overlay Close logic
elements.authModalClose.addEventListener('click', closeAuthModal);
elements.authModal.addEventListener('click', (e) => {
  if (e.target === elements.authModal) closeAuthModal();
});
elements.tabLogin.addEventListener('click', () => switchAuthTab(true));
elements.tabRegister.addEventListener('click', () => switchAuthTab(false));

// --- SPA Router ---
function router() {
  const hash = window.location.hash || '#/';
  
  // Clean scroll position
  window.scrollTo(0, 0);

  // Router matching logic
  if (hash === '#/') {
    renderFeed();
  } else if (hash === '#/create') {
    renderEditor();
  } else if (hash.startsWith('#/edit/')) {
    const postId = hash.split('/').pop();
    renderEditor(postId);
  } else if (hash.startsWith('#/posts/')) {
    const postId = hash.split('/').pop();
    renderPost(postId);
  } else {
    // 404 handler redirects to Feed
    window.location.hash = '#/';
  }
}

// --- App Initialization ---
document.addEventListener('DOMContentLoaded', async () => {
  // Bind Header Logo Click
  elements.navLogo.addEventListener('click', () => {
    state.activeTag = '';
    state.searchQuery = '';
    window.location.hash = '#/';
    // If already on Feed, re-render feed
    if (window.location.hash === '#/') {
      renderFeed();
    }
  });

  // Bind Global search input in Navbar
  elements.globalSearch.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    
    // Sync with mobile search input if it exists
    const mobileSearch = document.getElementById('mobile-search-input');
    if (mobileSearch) {
      mobileSearch.value = e.target.value;
    }
    
    // We only filter if we are on the feed page. If we are on details page, we don't automatically redirect
    const hash = window.location.hash || '#/';
    if (hash !== '#/') {
      window.location.hash = '#/';
    }
    debounceRenderFeed();
  });

  // Check login state and run router
  await checkAuth();
  window.addEventListener('hashchange', router);
  router();
});
