// ===== ResumeHub App v2 =====

let currentUser = null;
let currentFilter = 'all';
let selectedPhotoData = null;
let selectedSourceData = null;
let selectedSourceName = null;
let selectedMainCategory = 'frontend';
let selectedRole = 'member';
let selectedProfilePhoto = null;
let adminSelectedUserId = null;
let globalChatInterval = null;
let supportChatInterval = null;

const ADMIN_USERNAME = 'admin';
const ADMIN_PASSWORD = 'admin123';

// ===== INIT =====
window.addEventListener('DOMContentLoaded', () => { initApp(); });

async function initApp() {
  const modal = document.getElementById('db-modal');
  const bar = document.getElementById('modal-progress-bar');
  const status = document.getElementById('modal-status');
  const steps = [
    [20, 'ایجاد جدول کاربران...'],
    [40, 'ایجاد جدول رزومه‌ها...'],
    [60, 'ایجاد جدول لایک‌ها...'],
    [80, 'ایجاد سیستم چت...'],
    [100, 'آماده! 🎉']
  ];
  for (const [pct, msg] of steps) {
    await delay(280);
    bar.style.width = pct + '%';
    status.textContent = msg;
  }

  seedDemoData();
  await delay(400);
  modal.style.display = 'none';

  const saved = sessionStorage.getItem('rh_user');
  if (saved) {
    try {
      const u = JSON.parse(saved);
      if (u.is_admin) { enterAdmin(); return; }
      currentUser = u;
      enterDashboard();
    } catch(e) { showPage('page-landing'); }
  } else {
    showPage('page-landing');
  }
  animateLandingStats();
}

function delay(ms) { return new Promise(r => setTimeout(r, ms)); }

function seedDemoData() {
  if (db.data.users.length > 0) return;
  const demoUsers = [
    { u: 'ali_dev', d: 'علی احمدی', p: '123456', role: 'member' },
    { u: 'sara_design', d: 'سارا محمدی', p: '123456', role: 'member' },
    { u: 'reza_data', d: 'رضا کریمی', p: '123456', role: 'member' },
    { u: 'mina_mobile', d: 'مینا حسینی', p: '123456', role: 'member' }
  ];
  const demoResumes = [
    { title: 'Full Stack Developer | React & Node.js', description: 'توسعه‌دهنده تجربه‌محور با تخصص در ساخت اپلیکیشن‌های مقیاس‌پذیر.', category: 'frontend', skills: 'React, TypeScript, Node.js, MongoDB, PostgreSQL, Docker', experience: 'senior', github: 'https://github.com' },
    { title: 'UI/UX Designer & Frontend Dev', description: 'طراح رابط کاربری با شوق برای تجربه‌های بصری زیبا.', category: 'design', skills: 'Figma, Adobe XD, Vue.js, CSS Animation, Tailwind', experience: 'mid', linkedin: 'https://linkedin.com' },
    { title: 'Data Scientist | ML Engineer', description: 'متخصص یادگیری ماشین با تمرکز بر NLP و Computer Vision.', category: 'data', skills: 'Python, TensorFlow, PyTorch, Pandas, Scikit-learn, SQL', experience: 'senior', github: 'https://github.com' },
    { title: 'Mobile Developer | Flutter & React Native', description: 'توسعه‌دهنده اپ موبایل با ۴ سال تجربه cross-platform.', category: 'mobile', skills: 'Flutter, Dart, React Native, Firebase, Kotlin', experience: 'mid' }
  ];
  try {
    demoUsers.forEach((u, i) => {
      const user = db.userCreate(u.u, u.d, simpleHash(u.p), u.role);
      const rd = demoResumes[i];
      const r = db.resumeCreate({ user_id: user.id, ...rd });
      // Real views only - no fake likes
      const rv = db.data.resumes.find(x => x.id === r.id);
      if (rv) rv.views = Math.floor(Math.random() * 500 + 100);
      db.userUpdateScore(user.id);
    });
    // Add a welcome message in global chat from first user
    db.globalChatSend(1, 'سلام به همه! 👋 خوشحالم که اینجام');
    db._save();
  } catch(e) { console.log('Seed error:', e); }
}

// ===== NAVIGATION =====
function showPage(pageId) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  const page = document.getElementById(pageId);
  if (page) { page.classList.add('active'); page.classList.add('fade-in'); }
}

function switchTab(tabId, btn) {
  document.querySelectorAll('#page-dashboard .tab-content').forEach(t => t.classList.remove('active-tab-content'));
  document.querySelectorAll('#page-dashboard .nav-tab').forEach(t => t.classList.remove('active-tab'));
  document.getElementById(tabId)?.classList.add('active-tab-content');
  if (btn) btn.classList.add('active-tab');

  if (tabId === 'tab-explore') loadExploreResumes();
  if (tabId === 'tab-home') loadDashboardHome();
  if (tabId === 'tab-my-resume') loadMyResumes();
  if (tabId === 'tab-global-chat') loadGlobalChat();
  if (tabId === 'tab-profile') loadProfileTab();
}

// ===== ROLE SELECTION =====
function selectRole(role) {
  selectedRole = role;
  document.getElementById('role-member').classList.toggle('active', role === 'member');
  document.getElementById('role-visitor').classList.toggle('active', role === 'visitor');
}

// ===== AUTH =====
function doRegister() {
  const username = document.getElementById('reg-username').value.trim();
  const displayName = document.getElementById('reg-displayname').value.trim();
  const password = document.getElementById('reg-password').value;
  const errEl = document.getElementById('register-error');
  const sucEl = document.getElementById('register-success');
  errEl.classList.add('hidden');
  sucEl.classList.add('hidden');

  if (!username || !displayName || !password) { errEl.textContent = 'همه فیلدها را پر کنید'; errEl.classList.remove('hidden'); return; }
  if (username.length < 3) { errEl.textContent = 'نام کاربری باید حداقل ۳ کاراکتر باشد'; errEl.classList.remove('hidden'); return; }
  if (!/^[a-zA-Z0-9_]+$/.test(username)) { errEl.textContent = 'نام کاربری فقط حروف انگلیسی، اعداد و _'; errEl.classList.remove('hidden'); return; }
  if (password.length < 6) { errEl.textContent = 'رمز عبور باید حداقل ۶ کاراکتر باشد'; errEl.classList.remove('hidden'); return; }

  try {
    const user = db.userCreate(username, displayName, simpleHash(password), selectedRole);
    sucEl.textContent = '✅ ثبت‌نام موفق! در حال ورود...';
    sucEl.classList.remove('hidden');
    setTimeout(() => {
      currentUser = user;
      sessionStorage.setItem('rh_user', JSON.stringify(user));
      enterDashboard();
    }, 900);
  } catch(e) { errEl.textContent = e.message; errEl.classList.remove('hidden'); }
}

function doLogin() {
  const username = document.getElementById('login-username').value.trim();
  const password = document.getElementById('login-password').value;
  const errEl = document.getElementById('login-error');
  errEl.classList.add('hidden');

  if (!username || !password) { errEl.textContent = 'نام کاربری و رمز عبور را وارد کنید'; errEl.classList.remove('hidden'); return; }

  // Admin check
  if (username === ADMIN_USERNAME && password === ADMIN_PASSWORD) {
    sessionStorage.setItem('rh_user', JSON.stringify({ is_admin: true }));
    enterAdmin();
    return;
  }

  try {
    const user = db.userLogin(username, simpleHash(password));
    currentUser = user;
    sessionStorage.setItem('rh_user', JSON.stringify(user));
    enterDashboard();
  } catch(e) { errEl.textContent = e.message; errEl.classList.remove('hidden'); }
}

function doLogout() {
  if (currentUser) db.userLogout(currentUser.id);
  currentUser = null;
  sessionStorage.removeItem('rh_user');
  clearInterval(globalChatInterval);
  clearInterval(supportChatInterval);
  globalChatInterval = null;
  supportChatInterval = null;
  hideSupportWidget();
  showPage('page-landing');
  animateLandingStats();
}

function adminLogout() {
  sessionStorage.removeItem('rh_user');
  showPage('page-landing');
  animateLandingStats();
}

function enterDashboard() {
  // Update DB with fresh user data
  const freshUser = db.userGetById(currentUser.id);
  if (freshUser) currentUser = freshUser;

  const navAvatar = document.getElementById('nav-avatar');
  const isVisitor = currentUser.role === 'visitor';

  // Update nav avatar
  if (currentUser.avatar_data) {
    navAvatar.innerHTML = `<img src="${currentUser.avatar_data}" style="width:100%;height:100%;border-radius:50%;object-fit:cover;">`;
  } else {
    navAvatar.textContent = currentUser.display_name[0];
  }
  document.getElementById('nav-username-display').textContent = currentUser.display_name;
  document.getElementById('welcome-name').textContent = currentUser.display_name;

  // Visitor: hide member-only tabs
  const myResumeTab = document.getElementById('nav-tab-my-resume');
  const addResumeTab = document.getElementById('nav-tab-add-resume');
  if (isVisitor) {
    if (myResumeTab) myResumeTab.style.display = 'none';
    if (addResumeTab) addResumeTab.style.display = 'none';
    document.getElementById('home-stats-grid')?.style.setProperty('display', 'none');
    document.getElementById('rank-card-section')?.style.setProperty('display', 'none');
    document.getElementById('welcome-sub').textContent = 'به رزومه‌های برترین متخصصان نگاه کن';
  } else {
    if (myResumeTab) myResumeTab.style.display = '';
    if (addResumeTab) addResumeTab.style.display = '';
    document.getElementById('home-stats-grid')?.style.removeProperty('display');
    document.getElementById('rank-card-section')?.style.removeProperty('display');
    document.getElementById('welcome-sub').textContent = 'پروفایلت رو کامل کن و دیده بشو';
  }

  showPage('page-dashboard');
  loadDashboardHome();
  loadExploreResumes();
  showSupportWidget();
  startSupportPolling();
}

// ===== DASHBOARD HOME =====
function loadDashboardHome() {
  if (!currentUser) return;
  const u = db.userGetById(currentUser.id);
  if (u) currentUser = u;

  const isVisitor = currentUser.role === 'visitor';

  if (!isVisitor) {
    const score = currentUser.score || 0;
    const rank = getRank(score);
    document.getElementById('home-rank-icon').textContent = rank.icon;
    document.getElementById('home-rank-title').textContent = rank.title;
    document.getElementById('home-score').textContent = score.toLocaleString('fa-IR');
    const stats = db.resumeGetStats(currentUser.id);
    document.getElementById('my-views').textContent = stats.views.toLocaleString('fa-IR');
    document.getElementById('my-likes').textContent = stats.likes.toLocaleString('fa-IR');
    document.getElementById('my-downloads').textContent = stats.downloads.toLocaleString('fa-IR');
    document.getElementById('my-resume-count').textContent = stats.count;
  }

  // Leaderboard (all users see)
  const lb = db.usersGetLeaderboard(8);
  const lbEl = document.getElementById('leaderboard-list');
  lbEl.innerHTML = lb.map((u, i) => {
    const rank = getRank(u.score);
    const icons = ['🥇', '🥈', '🥉'];
    const rankIcon = icons[i] || `#${i+1}`;
    const isMe = !isVisitor && u.id === currentUser.id;
    const avatarContent = u.avatar_data ? `<img src="${u.avatar_data}" style="width:100%;height:100%;border-radius:50%;object-fit:cover;">` : u.display_name[0];
    return `<div class="lb-item ${isMe ? 'lb-me' : ''}">
      <div class="lb-rank">${rankIcon}</div>
      <div class="lb-avatar">${avatarContent}</div>
      <div class="lb-info">
        <div class="lb-name">${u.display_name} ${isMe ? '<span style="color:var(--accent);font-size:0.75rem;">(شما)</span>' : ''}</div>
        <div class="lb-role">@${u.username}</div>
      </div>
      <div class="lb-score">${u.score.toLocaleString('fa-IR')}</div>
      <div class="lb-badge">${rank.icon}</div>
    </div>`;
  }).join('');

  // Online users
  const online = db.usersGetOnline();
  const auEl = document.getElementById('active-users-list');
  auEl.innerHTML = online.map(u => {
    const avatarContent = u.avatar_data ? `<img src="${u.avatar_data}" style="width:28px;height:28px;border-radius:50%;object-fit:cover;">` : `<span>${u.display_name[0]}</span>`;
    return `<div class="au-item"><div class="au-dot"></div><div class="au-avatar-sm">${avatarContent}</div><div class="au-name">${u.display_name}</div></div>`;
  }).join('') || '<p style="color:var(--text3);font-size:0.85rem;padding:8px 0;">کاربری آنلاین نیست</p>';
}

function getRank(score) {
  if (score >= 5000) return { icon: '💎', title: 'الماس' };
  if (score >= 2000) return { icon: '🏆', title: 'طلا' };
  if (score >= 800) return { icon: '🥈', title: 'نقره' };
  if (score >= 200) return { icon: '🥉', title: 'برنز' };
  if (score >= 50) return { icon: '⭐', title: 'در حال رشد' };
  return { icon: '🌱', title: 'مبتدی' };
}

// ===== EXPLORE =====
function loadExploreResumes() {
  const resumes = db.resumeGetAll(currentFilter, '');
  const grid = document.getElementById('explore-grid');
  if (grid) renderResumeGrid(resumes, grid, true);
}

function searchResumes() {
  const q = document.getElementById('search-input')?.value || '';
  const resumes = db.resumeGetAll(currentFilter, q);
  const grid = document.getElementById('explore-grid');
  if (grid) renderResumeGrid(resumes, grid, true);
}

function filterByTag(cat, btn) {
  currentFilter = cat;
  document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
  btn?.classList.add('active');
  searchResumes();
}

function renderResumeGrid(resumes, container, loggedIn) {
  if (!resumes.length) {
    container.innerHTML = `<div class="empty-state" style="grid-column:1/-1"><div class="empty-icon">🔍</div><h3>رزومه‌ای پیدا نشد</h3></div>`;
    return;
  }
  container.innerHTML = resumes.map(r => buildResumeCard(r, loggedIn, false)).join('');
}

function buildResumeCard(r, loggedIn, isOwner) {
  const liked = loggedIn && currentUser ? db.likeCheck(currentUser.id, r.id) : false;
  const expMap = { junior: 'Junior', mid: 'Mid-level', senior: 'Senior', lead: 'Tech Lead' };
  const catColors = { frontend: '#6366F1', backend: '#06B6D4', mobile: '#F59E0B', design: '#EC4899', data: '#10B981', devops: '#F97316' };
  const color = catColors[r.category] || '#6366F1';
  const skills = r.skills ? r.skills.split(',').slice(0, 4).map(s => `<span class="rc-tag">${s.trim()}</span>`).join('') : '';
  const avatarContent = r.photo_data ? `<img src="${r.photo_data}" alt="avatar">` : (r.avatar_data ? `<img src="${r.avatar_data}" alt="avatar">` : r.display_name[0]);
  const deleteBtn = isOwner ? `<div class="my-rc-actions"><button class="btn-delete-rc" onclick="deleteResume(event,${r.id})">🗑 حذف</button></div>` : '';

  return `<div class="resume-card" onclick="openResumeDetail(${r.id})">
    ${deleteBtn}
    <div class="rc-banner" style="background:linear-gradient(135deg,${color}dd,${color}88)"></div>
    <div class="rc-avatar">${avatarContent}</div>
    <div class="rc-body">
      <div class="rc-name">${r.display_name}</div>
      <div class="rc-role">${r.title || r.category}</div>
      <div class="rc-exp">${expMap[r.experience] || r.experience}</div>
      ${r.description ? `<div class="rc-desc">${r.description}</div>` : ''}
      <div class="rc-tags">${skills}</div>
      <div class="rc-footer">
        <div class="rc-stats">
          <span class="rc-stat">👁 ${(r.views||0).toLocaleString('fa-IR')}</span>
          <span class="rc-stat">❤️ ${(r.likes||0).toLocaleString('fa-IR')}</span>
          ${r.source_name ? `<span class="rc-stat">⬇️ ${(r.downloads||0).toLocaleString('fa-IR')}</span>` : ''}
        </div>
        ${loggedIn && currentUser ? `<button class="rc-like-btn ${liked ? 'liked' : ''}" onclick="toggleLike(event,${r.id},this)">
          ${liked ? '❤️' : '🤍'} ${(r.likes||0).toLocaleString('fa-IR')}
        </button>` : ''}
      </div>
    </div>
  </div>`;
}

// ===== MY RESUMES =====
function loadMyResumes() {
  if (!currentUser) return;
  const resumes = db.resumeGetByUser(currentUser.id);
  const grid = document.getElementById('my-resumes-grid');
  const empty = document.getElementById('no-resume-msg');
  if (!resumes.length) { grid.innerHTML = ''; empty.classList.remove('hidden'); return; }
  empty.classList.add('hidden');
  const enriched = resumes.map(r => ({ ...r, display_name: currentUser.display_name, username: currentUser.username, avatar_data: currentUser.avatar_data }));
  grid.innerHTML = enriched.map(r => buildResumeCard(r, true, true)).join('');
}

function deleteResume(e, id) {
  e.stopPropagation();
  if (!confirm('آیا مطمئنی؟ این رزومه حذف خواهد شد.')) return;
  try {
    db.resumeDelete(id, currentUser.id);
    showToast('رزومه حذف شد ✅');
    loadMyResumes();
    loadDashboardHome();
  } catch(e) { showToast('خطا: ' + e.message, true); }
}

// ===== ADD RESUME =====
function setSkillCat(cat, btn) {
  selectedMainCategory = cat;
  document.querySelectorAll('.skill-cat').forEach(b => b.classList.remove('active'));
  btn?.classList.add('active');
  document.getElementById('main-category-display').textContent = cat;
}

function handlePhotoUpload(e) {
  const file = e.target.files[0];
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) { showToast('حجم عکس باید کمتر از ۵ مگابایت باشد', true); return; }
  const reader = new FileReader();
  reader.onload = (ev) => {
    selectedPhotoData = ev.target.result;
    const prev = document.getElementById('photo-preview');
    prev.innerHTML = `<img src="${selectedPhotoData}" style="width:60px;height:60px;border-radius:50%;object-fit:cover;"><span class="file-preview-name">عکس انتخاب شده</span><button class="btn-remove-file" onclick="removePhoto()">✕</button>`;
    prev.classList.remove('hidden');
    document.getElementById('photo-upload-area').style.opacity = '0.5';
  };
  reader.readAsDataURL(file);
}

function removePhoto() {
  selectedPhotoData = null;
  document.getElementById('photo-preview').classList.add('hidden');
  document.getElementById('photo-upload-area').style.opacity = '1';
  document.getElementById('photo-input').value = '';
}

function handleSourceUpload(e) {
  const file = e.target.files[0];
  if (!file) return;
  if (file.size > 50 * 1024 * 1024) { showToast('حجم سورس باید کمتر از ۵۰ مگابایت باشد', true); return; }
  const reader = new FileReader();
  reader.onload = (ev) => {
    selectedSourceData = ev.target.result;
    selectedSourceName = file.name;
    const prev = document.getElementById('source-preview');
    const sizeKB = Math.round(file.size / 1024);
    prev.innerHTML = `<span style="font-size:1.5rem">💾</span><span class="file-preview-name">${file.name}</span><span class="file-preview-size">${sizeKB} KB</span><button class="btn-remove-file" onclick="removeSource()">✕</button>`;
    prev.classList.remove('hidden');
    document.getElementById('source-upload-area').style.opacity = '0.5';
  };
  reader.readAsDataURL(file);
}

function removeSource() {
  selectedSourceData = null;
  selectedSourceName = null;
  document.getElementById('source-preview').classList.add('hidden');
  document.getElementById('source-upload-area').style.opacity = '1';
  document.getElementById('source-input').value = '';
}

function submitResume() {
  if (!currentUser) { showToast('ابتدا وارد شوید', true); return; }
  if (currentUser.role === 'visitor') { showToast('بازدیدکننده‌ها نمی‌توانند رزومه اضافه کنند', true); return; }
  const errEl = document.getElementById('add-resume-error');
  const sucEl = document.getElementById('add-resume-success');
  errEl.classList.add('hidden'); sucEl.classList.add('hidden');
  const title = document.getElementById('res-title').value.trim();
  const description = document.getElementById('res-description').value.trim();
  const skills = document.getElementById('res-skills').value.trim();
  const experience = document.getElementById('res-experience').value;
  const github = document.getElementById('res-github').value.trim();
  const linkedin = document.getElementById('res-linkedin').value.trim();
  const website = document.getElementById('res-website').value.trim();
  try {
    db.resumeCreate({ user_id: currentUser.id, title, description, category: selectedMainCategory, skills, experience, github, linkedin, website, photo_data: selectedPhotoData, source_name: selectedSourceName, source_data: selectedSourceData });
    sucEl.textContent = '🎉 رزومه با موفقیت منتشر شد!';
    sucEl.classList.remove('hidden');
    document.getElementById('res-title').value = '';
    document.getElementById('res-description').value = '';
    document.getElementById('res-skills').value = '';
    document.getElementById('res-github').value = '';
    document.getElementById('res-linkedin').value = '';
    document.getElementById('res-website').value = '';
    removePhoto(); removeSource();
    showToast('رزومه منتشر شد! 🚀');
    loadDashboardHome(); loadExploreResumes();
    setTimeout(() => { switchTab('tab-my-resume', null); }, 1500);
  } catch(e) { errEl.textContent = 'خطا: ' + e.message; errEl.classList.remove('hidden'); }
}

// ===== RESUME DETAIL =====
function openResumeDetail(id) {
  const r = db.resumeGetById(id);
  if (!r) { showToast('رزومه پیدا نشد', true); return; }
  if (!currentUser || currentUser.id !== r.user_id) {
    db.resumeIncrementView(id); r.views = (r.views || 0) + 1;
  }
  const liked = currentUser ? db.likeCheck(currentUser.id, id) : false;
  const expMap = { junior: 'Junior (0-2 سال)', mid: 'Mid-level (2-5 سال)', senior: 'Senior (5+ سال)', lead: 'Tech Lead / Architect' };
  const catColors = { frontend: '#6366F1', backend: '#06B6D4', mobile: '#F59E0B', design: '#EC4899', data: '#10B981', devops: '#F97316' };
  const color = catColors[r.category] || '#6366F1';
  const skills = r.skills ? r.skills.split(',').map(s => `<span class="detail-tag">${s.trim()}</span>`).join('') : '';
  const avatarContent = r.photo_data ? `<img src="${r.photo_data}" alt="avatar">` : (r.avatar_data ? `<img src="${r.avatar_data}" alt="avatar">` : r.display_name[0]);
  let links = '';
  if (r.github) links += `<a href="${r.github}" target="_blank" class="detail-link">🐙 GitHub</a>`;
  if (r.linkedin) links += `<a href="${r.linkedin}" target="_blank" class="detail-link">💼 LinkedIn</a>`;
  if (r.website) links += `<a href="${r.website}" target="_blank" class="detail-link">🌐 وب‌سایت</a>`;
  const downloadBtn = r.source_name ? `<button class="btn-download" onclick="downloadSource(${id},'${r.source_name}')">⬇️ دانلود سورس (${r.source_name})</button>` : '';
  const likeBtn = currentUser ? `<button class="btn-like-detail ${liked ? 'liked' : ''}" id="detail-like-btn" onclick="toggleLikeDetail(${id})">
    <span id="detail-like-icon">${liked ? '❤️' : '🤍'}</span>
    <span id="detail-like-count">${(r.likes||0).toLocaleString('fa-IR')}</span> لایک
  </button>` : '';
  const dateStr = new Date(r.created_at).toLocaleDateString('fa-IR');

  document.getElementById('resume-detail-content').innerHTML = `
    <div class="detail-banner" style="background:linear-gradient(135deg,${color}cc,${color}66)"></div>
    <div class="detail-avatar">${avatarContent}</div>
    <div class="detail-body">
      <div class="detail-name">${r.display_name}</div>
      <div class="detail-role">${r.title || r.category}</div>
      <div class="detail-exp-badge">${expMap[r.experience] || r.experience}</div>
      <div class="detail-actions">
        <div class="detail-stat">👁 <strong>${(r.views||0).toLocaleString('fa-IR')}</strong> بازدید</div>
        <div class="detail-stat">❤️ <strong id="detail-likes-show">${(r.likes||0).toLocaleString('fa-IR')}</strong> لایک</div>
        ${r.source_name ? `<div class="detail-stat">⬇️ <strong>${(r.downloads||0).toLocaleString('fa-IR')}</strong> دانلود</div>` : ''}
        <div class="detail-stat" style="margin-right:auto;color:var(--text3)">📅 ${dateStr}</div>
      </div>
      ${r.description ? `<div class="detail-desc">${r.description}</div>` : ''}
      ${skills ? `<div class="detail-section"><h4>🛠 مهارت‌ها</h4><div class="detail-tags">${skills}</div></div>` : ''}
      ${links ? `<div class="detail-section"><h4>🔗 لینک‌ها</h4><div class="detail-links">${links}</div></div>` : ''}
      <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap;margin-top:24px;">
        ${likeBtn}${downloadBtn}
      </div>
    </div>`;

  document.getElementById('detail-back-btn').onclick = () => {
    showPage('page-dashboard');
    document.querySelectorAll('#page-dashboard .tab-content').forEach(t => t.classList.remove('active-tab-content'));
    document.getElementById('tab-explore')?.classList.add('active-tab-content');
  };
  showPage('page-resume-detail');
}

function toggleLike(e, id, btn) {
  e.stopPropagation();
  if (!currentUser) { showToast('برای لایک کردن وارد شوید', true); return; }
  try {
    const res = db.likeToggle(currentUser.id, id);
    btn.classList.toggle('liked', res.liked);
    btn.innerHTML = `${res.liked ? '❤️' : '🤍'} ${res.count.toLocaleString('fa-IR')}`;
    loadDashboardHome();
  } catch(e) { showToast(e.message, true); }
}

function toggleLikeDetail(id) {
  if (!currentUser) { showToast('برای لایک کردن وارد شوید', true); return; }
  try {
    const res = db.likeToggle(currentUser.id, id);
    const btn = document.getElementById('detail-like-btn');
    const icon = document.getElementById('detail-like-icon');
    const cnt = document.getElementById('detail-like-count');
    const show = document.getElementById('detail-likes-show');
    if (btn) btn.classList.toggle('liked', res.liked);
    if (icon) icon.textContent = res.liked ? '❤️' : '🤍';
    if (cnt) cnt.textContent = res.count.toLocaleString('fa-IR');
    if (show) show.textContent = res.count.toLocaleString('fa-IR');
    showToast(res.liked ? 'لایک شد ❤️' : 'لایک برداشته شد');
    loadDashboardHome(); loadExploreResumes();
  } catch(e) { showToast(e.message, true); }
}

function downloadSource(resumeId, filename) {
  const r = db.resumeGetById(resumeId);
  if (!r || !r.source_data) { showToast('سورس در دسترس نیست', true); return; }
  db.downloadRecord(currentUser?.id || null, resumeId);
  const a = document.createElement('a');
  a.href = r.source_data; a.download = filename; a.click();
  showToast('دانلود شروع شد ⬇️');
}

// ===== LANDING RESUMES =====
function showLandingResumes() {
  const section = document.getElementById('landing-resumes-section');
  section.classList.toggle('hidden');
  if (!section.classList.contains('hidden')) {
    const resumes = db.resumeGetAll('all', '');
    const grid = document.getElementById('landing-resumes-grid');
    renderResumeGrid(resumes.slice(0, 6), grid, false);
  }
}

// ===== GLOBAL CHAT =====
function loadGlobalChat() {
  renderGlobalChat();
  // Update online count
  const online = db.usersGetOnline();
  document.getElementById('global-chat-online').textContent = `${online.length} نفر آنلاین`;
  // Auto-refresh every 3 seconds
  clearInterval(globalChatInterval);
  globalChatInterval = setInterval(() => {
    renderGlobalChat();
    const online = db.usersGetOnline();
    const el = document.getElementById('global-chat-online');
    if (el) el.textContent = `${online.length} نفر آنلاین`;
  }, 3000);
}

function renderGlobalChat() {
  const msgs = db.globalChatGetRecent(50);
  const container = document.getElementById('global-chat-messages');
  if (!container) return;
  const wasAtBottom = container.scrollTop + container.clientHeight >= container.scrollHeight - 20;
  container.innerHTML = msgs.map(m => {
    const isMe = currentUser && m.user_id === currentUser.id;
    const time = new Date(m.created_at).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' });
    const avatarContent = m.avatar_data ? `<img src="${m.avatar_data}" style="width:100%;height:100%;border-radius:50%;object-fit:cover;">` : m.display_name[0];
    return `<div class="chat-msg ${isMe ? 'chat-msg-me' : 'chat-msg-other'}">
      ${!isMe ? `<div class="chat-msg-avatar">${avatarContent}</div>` : ''}
      <div class="chat-msg-bubble">
        ${!isMe ? `<div class="chat-msg-name">${m.display_name}</div>` : ''}
        <div class="chat-msg-text">${escapeHtml(m.content)}</div>
        <div class="chat-msg-time">${time}</div>
      </div>
    </div>`;
  }).join('');
  if (wasAtBottom) container.scrollTop = container.scrollHeight;
}

function sendGlobalChat() {
  const input = document.getElementById('global-chat-input');
  const content = input.value.trim();
  if (!content || !currentUser) return;
  if (currentUser.role === 'visitor' && currentUser.role === 'visitor') {
    // Visitors can still chat
  }
  try {
    db.globalChatSend(currentUser.id, content);
    input.value = '';
    renderGlobalChat();
    const container = document.getElementById('global-chat-messages');
    if (container) container.scrollTop = container.scrollHeight;
  } catch(e) { showToast(e.message, true); }
}

// ===== PROFILE =====
function loadProfileTab() {
  if (!currentUser) return;
  const u = db.userGetById(currentUser.id);
  if (u) currentUser = u;
  document.getElementById('profile-displayname').value = currentUser.display_name;
  document.getElementById('profile-bio').value = currentUser.bio || '';
  document.getElementById('profile-username-show').textContent = '@' + currentUser.username;
  const roleMap = { member: '💼 متخصص / فریلنسر', visitor: '👀 بازدیدکننده / کارفرما' };
  document.getElementById('profile-role-show').textContent = roleMap[currentUser.role] || currentUser.role;
  document.getElementById('profile-joined-show').textContent = new Date(currentUser.created_at).toLocaleDateString('fa-IR');
  const avatarDisplay = document.getElementById('profile-avatar-display');
  if (currentUser.avatar_data) {
    avatarDisplay.innerHTML = `<img src="${currentUser.avatar_data}" style="width:100%;height:100%;border-radius:50%;object-fit:cover;">`;
  } else {
    avatarDisplay.textContent = currentUser.display_name[0];
  }
  selectedProfilePhoto = null;
}

function handleProfilePhoto(e) {
  const file = e.target.files[0];
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) { showToast('حجم عکس باید کمتر از ۵ مگابایت باشد', true); return; }
  const reader = new FileReader();
  reader.onload = (ev) => {
    selectedProfilePhoto = ev.target.result;
    const avatarDisplay = document.getElementById('profile-avatar-display');
    avatarDisplay.innerHTML = `<img src="${selectedProfilePhoto}" style="width:100%;height:100%;border-radius:50%;object-fit:cover;">`;
  };
  reader.readAsDataURL(file);
}

function saveProfile() {
  if (!currentUser) return;
  const displayName = document.getElementById('profile-displayname').value.trim();
  const bio = document.getElementById('profile-bio').value.trim();
  if (!displayName) { showToast('نام نمایشی نمی‌تواند خالی باشد', true); return; }
  try {
    const updated = db.userUpdateProfile(currentUser.id, { display_name: displayName, bio, avatar_data: selectedProfilePhoto !== null ? selectedProfilePhoto : currentUser.avatar_data });
    currentUser = updated;
    sessionStorage.setItem('rh_user', JSON.stringify(currentUser));
    // Update nav
    const navAvatar = document.getElementById('nav-avatar');
    if (currentUser.avatar_data) {
      navAvatar.innerHTML = `<img src="${currentUser.avatar_data}" style="width:100%;height:100%;border-radius:50%;object-fit:cover;">`;
    } else {
      navAvatar.textContent = currentUser.display_name[0];
    }
    document.getElementById('nav-username-display').textContent = currentUser.display_name;
    document.getElementById('welcome-name').textContent = currentUser.display_name;
    showToast('پروفایل ذخیره شد ✅');
    loadDashboardHome();
  } catch(e) { showToast(e.message, true); }
}

// ===== SUPPORT WIDGET =====
function showSupportWidget() {
  const widget = document.getElementById('support-widget');
  if (widget) widget.classList.remove('hidden');
}

function hideSupportWidget() {
  const widget = document.getElementById('support-widget');
  if (widget) widget.classList.add('hidden');
  const chatBox = document.getElementById('support-chat-box');
  if (chatBox) chatBox.classList.add('hidden');
}

function toggleSupportChat() {
  const chatBox = document.getElementById('support-chat-box');
  chatBox.classList.toggle('hidden');
  if (!chatBox.classList.contains('hidden')) {
    loadSupportMessages();
    db.messagesMarkReadByUser(currentUser.id);
    updateSupportBadge();
  }
}

function loadSupportMessages() {
  const msgs = db.messagesGetByUser(currentUser.id);
  const container = document.getElementById('support-messages');
  if (!container) return;
  if (!msgs.length) {
    container.innerHTML = `<div class="support-welcome"><div style="font-size:2rem">👋</div><p>سلام! چطور می‌تونم کمکت کنم؟</p></div>`;
    return;
  }
  container.innerHTML = msgs.map(m => {
    const isAdmin = m.is_admin_reply;
    const time = new Date(m.created_at).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' });
    return `<div class="support-msg ${isAdmin ? 'support-msg-admin' : 'support-msg-user'}">
      ${isAdmin ? '<div class="support-admin-avatar">🎧</div>' : ''}
      <div class="support-msg-bubble">
        ${isAdmin ? '<div class="support-msg-sender">پشتیبانی</div>' : ''}
        <div class="support-msg-text">${escapeHtml(m.content)}</div>
        <div class="support-msg-time">${time}</div>
      </div>
    </div>`;
  }).join('');
  container.scrollTop = container.scrollHeight;
}

function sendSupportMsg() {
  if (!currentUser) return;
  const input = document.getElementById('support-input');
  const content = input.value.trim();
  if (!content) return;
  db.messageSend(currentUser.id, content);
  input.value = '';
  loadSupportMessages();
}

function startSupportPolling() {
  clearInterval(supportChatInterval);
  supportChatInterval = setInterval(() => {
    if (!currentUser) return;
    const unread = db.unreadSupportCount(currentUser.id);
    updateSupportBadge(unread);
    const chatBox = document.getElementById('support-chat-box');
    if (!chatBox.classList.contains('hidden')) {
      loadSupportMessages();
      db.messagesMarkReadByUser(currentUser.id);
    }
  }, 2000);
}

function updateSupportBadge(count) {
  if (count === undefined) count = db.unreadSupportCount(currentUser?.id);
  const badge = document.getElementById('support-badge');
  if (!badge) return;
  if (count > 0) { badge.textContent = count; badge.classList.remove('hidden'); }
  else { badge.classList.add('hidden'); }
}

// ===== ADMIN =====
function enterAdmin() {
  showPage('page-admin');
  adminLoadSupport();
  adminLoadUsers();
}

function adminSwitchTab(tabId, btn) {
  document.querySelectorAll('#page-admin .tab-content').forEach(t => t.classList.remove('active-tab-content'));
  document.querySelectorAll('#page-admin .nav-tab').forEach(t => t.classList.remove('active-tab'));
  document.getElementById(tabId)?.classList.add('active-tab-content');
  if (btn) btn.classList.add('active-tab');
  if (tabId === 'admin-tab-support') adminLoadSupport();
  if (tabId === 'admin-tab-users') adminLoadUsers();
}

function adminLoadSupport() {
  const conversations = db.messagesGetAllConversations();
  const listEl = document.getElementById('admin-chat-list');
  if (!listEl) return;
  if (!conversations.length) {
    listEl.innerHTML = '<div style="padding:24px;color:var(--text3);text-align:center;">هیچ مکالمه‌ای نیست</div>';
    return;
  }
  listEl.innerHTML = conversations.map(c => {
    const time = c.last_time ? new Date(c.last_time).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' }) : '';
    return `<div class="admin-conv-item ${adminSelectedUserId === c.user_id ? 'active' : ''}" onclick="adminOpenConversation(${c.user_id})">
      <div class="admin-conv-avatar">${c.display_name[0]}</div>
      <div class="admin-conv-info">
        <div class="admin-conv-name">${c.display_name} <span class="online-dot-sm ${c.is_online ? '' : 'offline'}"></span></div>
        <div class="admin-conv-last">${escapeHtml(c.last_message.slice(0, 40))}</div>
      </div>
      <div class="admin-conv-meta">
        <div class="admin-conv-time">${time}</div>
        ${c.unread_count > 0 ? `<div class="admin-unread-badge">${c.unread_count}</div>` : ''}
      </div>
    </div>`;
  }).join('');

  // Auto-refresh
  clearTimeout(window._adminSupportTimer);
  window._adminSupportTimer = setTimeout(adminLoadSupport, 3000);
}

function adminOpenConversation(userId) {
  adminSelectedUserId = userId;
  db.messagesMarkReadByAdmin(userId);
  adminLoadSupport();
  const msgs = db.messagesGetByUser(userId);
  const user = db.userGetById(userId);
  const panel = document.getElementById('admin-chat-panel');
  panel.innerHTML = `
    <div class="admin-chat-header-bar">
      <div class="admin-chat-user-info">
        <div class="admin-conv-avatar">${user?.display_name[0] || '?'}</div>
        <div>
          <div class="admin-conv-name">${user?.display_name || 'ناشناس'}</div>
          <div style="font-size:0.75rem;color:var(--text3)">@${user?.username || ''}</div>
        </div>
      </div>
    </div>
    <div class="admin-messages-area" id="admin-messages-area">
      ${msgs.map(m => {
        const isAdmin = m.is_admin_reply;
        const time = new Date(m.created_at).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' });
        return `<div class="support-msg ${isAdmin ? 'support-msg-admin' : 'support-msg-user'}">
          <div class="support-msg-bubble">
            <div class="support-msg-sender" style="font-size:0.7rem;margin-bottom:4px;">${isAdmin ? '🎧 پشتیبانی' : `👤 ${user?.display_name}`}</div>
            <div class="support-msg-text">${escapeHtml(m.content)}</div>
            <div class="support-msg-time">${time}</div>
          </div>
        </div>`;
      }).join('') || '<div style="text-align:center;color:var(--text3);padding:24px">هنوز پیامی نیست</div>'}
    </div>
    <div class="support-input-row" style="padding:16px;border-top:1px solid var(--border);">
      <input type="text" id="admin-reply-input" class="form-input chat-input" placeholder="پاسخ بنویسید..." onkeydown="if(event.key==='Enter') adminSendReply()">
      <button class="btn-primary chat-send-btn" onclick="adminSendReply()">ارسال ↑</button>
    </div>`;
  const area = document.getElementById('admin-messages-area');
  if (area) area.scrollTop = area.scrollHeight;
}

function adminSendReply() {
  if (!adminSelectedUserId) return;
  const input = document.getElementById('admin-reply-input');
  const content = input.value.trim();
  if (!content) return;
  db.messageAdminReply(adminSelectedUserId, content);
  input.value = '';
  adminOpenConversation(adminSelectedUserId);
}

function adminLoadUsers() {
  const users = db.usersGetAll();
  const stats = db.globalStats();
  const online = db.usersGetOnline();
  document.getElementById('admin-total-users').textContent = users.length;
  document.getElementById('admin-online-users').textContent = online.length;
  document.getElementById('admin-total-resumes').textContent = stats.resumes;
  document.getElementById('admin-total-likes').textContent = stats.likes;

  const listEl = document.getElementById('admin-users-list');
  const roleMap = { member: '💼 متخصص', visitor: '👀 بازدیدکننده' };
  listEl.innerHTML = users.map(u => {
    const joined = new Date(u.created_at).toLocaleDateString('fa-IR');
    const lastSeen = new Date(u.last_seen).toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit' });
    return `<div class="admin-user-row">
      <div class="admin-user-avatar">${u.display_name[0]}</div>
      <div class="admin-user-info">
        <div class="admin-user-name">${u.display_name} <span class="online-dot-sm ${u.is_online ? '' : 'offline'}"></span></div>
        <div class="admin-user-meta">@${u.username} · ${roleMap[u.role] || u.role} · عضویت: ${joined}</div>
      </div>
      <div class="admin-user-right">
        <div class="admin-user-score">${u.score.toLocaleString('fa-IR')} امتیاز</div>
        <div style="font-size:0.72rem;color:var(--text3)">آخر: ${lastSeen}</div>
      </div>
    </div>`;
  }).join('') || '<div style="text-align:center;padding:32px;color:var(--text3)">کاربری ثبت‌نام نکرده</div>';
}

// ===== LANDING STATS =====
function animateLandingStats() {
  const stats = db.globalStats();
  animateCounter('stat-users', stats.users, 120);
  animateCounter('stat-resumes', stats.resumes, 120);
  animateCounter('stat-likes', stats.likes, 120);
}

function animateCounter(id, target, duration) {
  const el = document.getElementById(id);
  if (!el) return;
  const startTime = performance.now();
  function update(now) {
    const elapsed = now - startTime;
    const progress = Math.min(elapsed / duration, 1);
    const eased = 1 - Math.pow(1 - progress, 3);
    el.textContent = Math.round(target * eased).toLocaleString('fa-IR');
    if (progress < 1) requestAnimationFrame(update);
  }
  requestAnimationFrame(update);
}

// ===== UTILS =====
function showToast(msg, isError = false) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.style.borderColor = isError ? 'rgba(239,68,68,0.4)' : 'var(--border)';
  toast.style.color = isError ? '#EF4444' : 'var(--text)';
  toast.classList.remove('hidden');
  setTimeout(() => toast.classList.add('hidden'), 3000);
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.appendChild(document.createTextNode(text));
  return div.innerHTML;
}

// Style for leaderboard me
const style = document.createElement('style');
style.textContent = `.lb-me { border-color: var(--accent) !important; background: rgba(99,102,241,0.06) !important; }`;
document.head.appendChild(style);
