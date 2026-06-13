// ===== ResumeHub Database Layer v2 =====
// Features: user roles (member/visitor), real likes, chat, support, profile

const DB_VERSION = 2;

class Database {
  constructor() {
    this.STORE_KEY = 'resumehub_db_v2';
    this.data = this._load();
  }

  _load() {
    try {
      const raw = localStorage.getItem(this.STORE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed.version === DB_VERSION) return parsed;
      }
    } catch(e) {}
    return this._initSchema();
  }

  _initSchema() {
    return {
      version: DB_VERSION,
      users: [],
      resumes: [],
      likes: [],        // { id, user_id, resume_id, created_at } - real user likes only
      downloads: [],
      messages: [],     // { id, from_user_id, to_admin, content, created_at, read }
      global_chat: [],  // { id, user_id, display_name, avatar_letter, content, created_at }
      _seq: { users: 0, resumes: 0, likes: 0, downloads: 0, messages: 0, global_chat: 0 }
    };
  }

  _save() {
    try {
      localStorage.setItem(this.STORE_KEY, JSON.stringify(this.data));
    } catch(e) {
      console.warn('Storage full, clearing source blobs');
      this.data.resumes.forEach(r => { r.source_data = null; });
      try { localStorage.setItem(this.STORE_KEY, JSON.stringify(this.data)); } catch(e2) {}
    }
  }

  _nextId(table) {
    this.data._seq[table] = (this.data._seq[table] || 0) + 1;
    return this.data._seq[table];
  }

  _now() { return new Date().toISOString(); }

  // ===== USERS =====

  userCreate(username, displayName, passwordHash, role = 'member') {
    if (this.data.users.find(u => u.username.toLowerCase() === username.toLowerCase())) {
      throw new Error('این نام کاربری قبلاً استفاده شده');
    }
    const user = {
      id: this._nextId('users'),
      username: username.toLowerCase().trim(),
      display_name: displayName.trim(),
      password_hash: passwordHash,
      role: role,           // 'member', 'visitor', 'admin'
      score: 0,
      bio: '',
      avatar_data: null,    // base64 profile photo
      created_at: this._now(),
      last_seen: this._now(),
      is_online: false
    };
    this.data.users.push(user);
    this._save();
    return { ...user };
  }

  userLogin(username, passwordHash) {
    const user = this.data.users.find(
      u => u.username === username.toLowerCase().trim() && u.password_hash === passwordHash
    );
    if (!user) throw new Error('نام کاربری یا رمز عبور اشتباه است');
    user.last_seen = this._now();
    user.is_online = true;
    this._save();
    return { ...user };
  }

  userLogout(userId) {
    const user = this.data.users.find(u => u.id === userId);
    if (user) {
      user.is_online = false;
      user.last_seen = this._now();
      this._save();
    }
  }

  userGetById(id) {
    const u = this.data.users.find(u => u.id === id);
    return u ? { ...u } : null;
  }

  userUpdateProfile(userId, { display_name, bio, avatar_data }) {
    const u = this.data.users.find(u => u.id === userId);
    if (!u) throw new Error('کاربر پیدا نشد');
    if (display_name) u.display_name = display_name.trim();
    if (bio !== undefined) u.bio = bio;
    if (avatar_data !== undefined) u.avatar_data = avatar_data;
    this._save();
    return { ...u };
  }

  userUpdateScore(userId) {
    const u = this.data.users.find(u => u.id === userId);
    if (!u) return;
    const myResumes = this.data.resumes.filter(r => r.user_id === userId);
    let score = 0;
    myResumes.forEach(r => {
      // Only count real likes (from likes table)
      const realLikes = this.data.likes.filter(l => l.resume_id === r.id).length;
      score += (r.views || 0) * 1;
      score += realLikes * 5;
      score += (r.downloads || 0) * 10;
    });
    u.score = score;
    this._save();
    return score;
  }

  usersGetLeaderboard(limit = 10) {
    return [...this.data.users]
      .filter(u => u.role !== 'admin')
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map(u => ({ id: u.id, username: u.username, display_name: u.display_name, score: u.score, role: u.role, is_online: u.is_online, avatar_data: u.avatar_data }));
  }

  usersGetOnline() {
    const tenMin = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    return this.data.users
      .filter(u => u.is_online && u.last_seen > tenMin && u.role !== 'admin')
      .map(u => ({ id: u.id, username: u.username, display_name: u.display_name, avatar_data: u.avatar_data, last_seen: u.last_seen }));
  }

  usersGetAll() {
    return this.data.users
      .filter(u => u.role !== 'admin')
      .map(u => ({ id: u.id, username: u.username, display_name: u.display_name, role: u.role, score: u.score, is_online: u.is_online, last_seen: u.last_seen, created_at: u.created_at }));
  }

  // ===== RESUMES =====

  resumeCreate(data) {
    const resume = {
      id: this._nextId('resumes'),
      user_id: data.user_id,
      title: data.title || '',
      description: data.description || '',
      category: data.category || 'frontend',
      skills: data.skills || '',
      experience: data.experience || 'junior',
      github: data.github || '',
      linkedin: data.linkedin || '',
      website: data.website || '',
      photo_data: data.photo_data || null,
      source_name: data.source_name || null,
      source_data: data.source_data || null,
      views: 0,
      likes: 0,
      downloads: 0,
      created_at: this._now()
    };
    this.data.resumes.push(resume);
    this._save();
    this.userUpdateScore(data.user_id);
    return { ...resume };
  }

  resumeGetAll(category = 'all', search = '') {
    let list = [...this.data.resumes];
    if (category && category !== 'all') {
      list = list.filter(r => r.category === category);
    }
    if (search) {
      const q = search.toLowerCase();
      list = list.filter(r =>
        (r.title || '').toLowerCase().includes(q) ||
        (r.description || '').toLowerCase().includes(q) ||
        (r.skills || '').toLowerCase().includes(q)
      );
    }
    return list
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .map(r => {
        const user = this.data.users.find(u => u.id === r.user_id);
        // Real like count from likes table
        const realLikes = this.data.likes.filter(l => l.resume_id === r.id).length;
        return {
          ...r,
          source_data: undefined,
          likes: realLikes,
          display_name: user?.display_name || 'ناشناس',
          username: user?.username || '',
          avatar_data: user?.avatar_data || null
        };
      });
  }

  resumeGetByUser(userId) {
    return this.data.resumes
      .filter(r => r.user_id === userId)
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .map(r => {
        const realLikes = this.data.likes.filter(l => l.resume_id === r.id).length;
        return { ...r, source_data: undefined, likes: realLikes };
      });
  }

  resumeGetById(id) {
    const r = this.data.resumes.find(r => r.id === id);
    if (!r) return null;
    const user = this.data.users.find(u => u.id === r.user_id);
    const realLikes = this.data.likes.filter(l => l.resume_id === r.id).length;
    return {
      ...r,
      likes: realLikes,
      display_name: user?.display_name || 'ناشناس',
      username: user?.username || '',
      avatar_data: user?.avatar_data || null
    };
  }

  resumeIncrementView(id) {
    const r = this.data.resumes.find(r => r.id === id);
    if (!r) return;
    r.views = (r.views || 0) + 1;
    this._save();
    this.userUpdateScore(r.user_id);
  }

  resumeDelete(id, userId) {
    const idx = this.data.resumes.findIndex(r => r.id === id && r.user_id === userId);
    if (idx === -1) throw new Error('رزومه پیدا نشد');
    this.data.resumes.splice(idx, 1);
    this.data.likes = this.data.likes.filter(l => l.resume_id !== id);
    this._save();
    this.userUpdateScore(userId);
  }

  resumeGetStats(userId) {
    const myResumes = this.data.resumes.filter(r => r.user_id === userId);
    const totalRealLikes = myResumes.reduce((s, r) => {
      return s + this.data.likes.filter(l => l.resume_id === r.id).length;
    }, 0);
    return {
      count: myResumes.length,
      views: myResumes.reduce((s, r) => s + (r.views || 0), 0),
      likes: totalRealLikes,
      downloads: myResumes.reduce((s, r) => s + (r.downloads || 0), 0)
    };
  }

  // ===== LIKES (real only) =====

  likeToggle(userId, resumeId) {
    const existing = this.data.likes.find(l => l.user_id === userId && l.resume_id === resumeId);
    const resume = this.data.resumes.find(r => r.id === resumeId);
    if (!resume) throw new Error('رزومه پیدا نشد');

    if (existing) {
      this.data.likes = this.data.likes.filter(l => !(l.user_id === userId && l.resume_id === resumeId));
    } else {
      this.data.likes.push({ id: this._nextId('likes'), user_id: userId, resume_id: resumeId, created_at: this._now() });
    }
    this._save();
    this.userUpdateScore(resume.user_id);
    const count = this.data.likes.filter(l => l.resume_id === resumeId).length;
    return { liked: !existing, count };
  }

  likeCheck(userId, resumeId) {
    return !!this.data.likes.find(l => l.user_id === userId && l.resume_id === resumeId);
  }

  // ===== DOWNLOADS =====

  downloadRecord(userId, resumeId) {
    const resume = this.data.resumes.find(r => r.id === resumeId);
    if (!resume || !resume.source_data) return;
    this.data.downloads.push({ id: this._nextId('downloads'), user_id: userId, resume_id: resumeId, created_at: this._now() });
    resume.downloads = (resume.downloads || 0) + 1;
    this._save();
    this.userUpdateScore(resume.user_id);
    return { downloads: resume.downloads };
  }

  // ===== SUPPORT MESSAGES =====

  messageSend(fromUserId, content) {
    const msg = {
      id: this._nextId('messages'),
      from_user_id: fromUserId,
      content: content.trim(),
      is_admin_reply: false,
      created_at: this._now(),
      read_by_admin: false,
      read_by_user: true
    };
    this.data.messages.push(msg);
    this._save();
    return { ...msg };
  }

  messageAdminReply(toUserId, content) {
    const msg = {
      id: this._nextId('messages'),
      from_user_id: toUserId,  // conversation belongs to this user
      content: content.trim(),
      is_admin_reply: true,
      created_at: this._now(),
      read_by_admin: true,
      read_by_user: false
    };
    this.data.messages.push(msg);
    this._save();
    return { ...msg };
  }

  messagesGetByUser(userId) {
    return this.data.messages
      .filter(m => m.from_user_id === userId)
      .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  }

  messagesMarkReadByUser(userId) {
    this.data.messages
      .filter(m => m.from_user_id === userId && m.is_admin_reply)
      .forEach(m => m.read_by_user = true);
    this._save();
  }

  messagesMarkReadByAdmin(userId) {
    this.data.messages
      .filter(m => m.from_user_id === userId && !m.is_admin_reply)
      .forEach(m => m.read_by_admin = true);
    this._save();
  }

  messagesGetAllConversations() {
    const userIds = [...new Set(this.data.messages.map(m => m.from_user_id))];
    return userIds.map(uid => {
      const user = this.data.users.find(u => u.id === uid);
      const msgs = this.data.messages.filter(m => m.from_user_id === uid);
      const unread = msgs.filter(m => !m.is_admin_reply && !m.read_by_admin).length;
      const last = msgs.sort((a,b) => new Date(b.created_at) - new Date(a.created_at))[0];
      return {
        user_id: uid,
        display_name: user?.display_name || 'ناشناس',
        username: user?.username || '',
        is_online: user?.is_online || false,
        unread_count: unread,
        last_message: last?.content || '',
        last_time: last?.created_at || ''
      };
    }).sort((a,b) => new Date(b.last_time) - new Date(a.last_time));
  }

  unreadSupportCount(userId) {
    return this.data.messages.filter(m => m.from_user_id === userId && m.is_admin_reply && !m.read_by_user).length;
  }

  // ===== GLOBAL CHAT =====

  globalChatSend(userId, content) {
    const user = this.data.users.find(u => u.id === userId);
    if (!user) throw new Error('کاربر پیدا نشد');
    const msg = {
      id: this._nextId('global_chat'),
      user_id: userId,
      display_name: user.display_name,
      avatar_data: user.avatar_data || null,
      content: content.trim(),
      created_at: this._now()
    };
    this.data.global_chat.push(msg);
    // Keep only last 200 messages
    if (this.data.global_chat.length > 200) {
      this.data.global_chat = this.data.global_chat.slice(-200);
    }
    this._save();
    return { ...msg };
  }

  globalChatGetRecent(limit = 50) {
    return [...this.data.global_chat]
      .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
      .slice(-limit);
  }

  // ===== STATS =====

  globalStats() {
    return {
      users: this.data.users.filter(u => u.role !== 'admin').length,
      resumes: this.data.resumes.length,
      likes: this.data.likes.length,
      downloads: this.data.downloads.length
    };
  }
}

function simpleHash(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash;
  }
  return 'h' + Math.abs(hash).toString(36) + str.length.toString(36);
}

window.db = new Database();
window.simpleHash = simpleHash;
