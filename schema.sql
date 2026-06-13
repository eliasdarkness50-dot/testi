-- =============================================
--  ResumeHub - Complete SQL Schema
--  Compatible with: PostgreSQL / MySQL / SQLite
-- =============================================

-- Drop tables if they exist (for clean migration)
DROP TABLE IF EXISTS downloads;
DROP TABLE IF EXISTS likes;
DROP TABLE IF EXISTS resumes;
DROP TABLE IF EXISTS users;

-- =============================================
--  TABLE: users
-- =============================================
CREATE TABLE users (
    id            INTEGER      PRIMARY KEY AUTOINCREMENT,
    username      TEXT         NOT NULL UNIQUE,
    display_name  TEXT         NOT NULL,
    password_hash TEXT         NOT NULL,
    score         INTEGER      NOT NULL DEFAULT 0,
    created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    last_seen     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_users_username ON users(username);
CREATE INDEX idx_users_score    ON users(score DESC);

-- =============================================
--  TABLE: resumes
-- =============================================
CREATE TABLE resumes (
    id           INTEGER   PRIMARY KEY AUTOINCREMENT,
    user_id      INTEGER   NOT NULL,
    title        TEXT,
    description  TEXT,
    category     TEXT      NOT NULL DEFAULT 'frontend'
                           CHECK(category IN ('frontend','backend','mobile','design','data','devops')),
    skills       TEXT,
    experience   TEXT      NOT NULL DEFAULT 'junior'
                           CHECK(experience IN ('junior','mid','senior','lead')),
    github       TEXT,
    linkedin     TEXT,
    website      TEXT,
    photo_data   TEXT,                          -- base64 encoded image
    source_name  TEXT,                          -- uploaded source file name
    source_data  TEXT,                          -- base64 encoded source file
    views        INTEGER   NOT NULL DEFAULT 0,
    likes        INTEGER   NOT NULL DEFAULT 0,
    downloads    INTEGER   NOT NULL DEFAULT 0,
    created_at   DATETIME  NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_resumes_user_id   ON resumes(user_id);
CREATE INDEX idx_resumes_category  ON resumes(category);
CREATE INDEX idx_resumes_created   ON resumes(created_at DESC);

-- =============================================
--  TABLE: likes
-- =============================================
CREATE TABLE likes (
    id         INTEGER   PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER   NOT NULL,
    resume_id  INTEGER   NOT NULL,
    created_at DATETIME  NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, resume_id),
    FOREIGN KEY (user_id)   REFERENCES users(id)   ON DELETE CASCADE,
    FOREIGN KEY (resume_id) REFERENCES resumes(id) ON DELETE CASCADE
);

CREATE INDEX idx_likes_resume_id ON likes(resume_id);
CREATE INDEX idx_likes_user_id   ON likes(user_id);

-- =============================================
--  TABLE: downloads
-- =============================================
CREATE TABLE downloads (
    id         INTEGER   PRIMARY KEY AUTOINCREMENT,
    user_id    INTEGER,                          -- NULL = guest download
    resume_id  INTEGER   NOT NULL,
    created_at DATETIME  NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id)   REFERENCES users(id)   ON DELETE SET NULL,
    FOREIGN KEY (resume_id) REFERENCES resumes(id) ON DELETE CASCADE
);

CREATE INDEX idx_downloads_resume_id ON downloads(resume_id);

-- =============================================
--  VIEWS (optional but useful)
-- =============================================

-- Leaderboard view
CREATE VIEW leaderboard AS
SELECT
    u.id,
    u.username,
    u.display_name,
    u.score,
    COUNT(DISTINCT r.id)  AS resume_count,
    COALESCE(SUM(r.views), 0)     AS total_views,
    COALESCE(SUM(r.likes), 0)     AS total_likes,
    COALESCE(SUM(r.downloads), 0) AS total_downloads
FROM users u
LEFT JOIN resumes r ON r.user_id = u.id
GROUP BY u.id
ORDER BY u.score DESC;

-- Resume listing view (without heavy blob columns)
CREATE VIEW resume_list AS
SELECT
    r.id,
    r.user_id,
    u.username,
    u.display_name,
    r.title,
    r.description,
    r.category,
    r.skills,
    r.experience,
    r.github,
    r.linkedin,
    r.website,
    CASE WHEN r.photo_data IS NOT NULL THEN 1 ELSE 0 END AS has_photo,
    CASE WHEN r.source_data IS NOT NULL THEN 1 ELSE 0 END AS has_source,
    r.source_name,
    r.views,
    r.likes,
    r.downloads,
    r.created_at
FROM resumes r
JOIN users u ON u.id = r.user_id
ORDER BY r.created_at DESC;

-- =============================================
--  USEFUL QUERIES
-- =============================================

-- Get all resumes with like status for a specific user (:user_id)
-- SELECT
--     rl.*,
--     CASE WHEN l.id IS NOT NULL THEN 1 ELSE 0 END AS is_liked
-- FROM resume_list rl
-- LEFT JOIN likes l ON l.resume_id = rl.id AND l.user_id = :user_id;

-- Recalculate score for a user (:user_id)
-- UPDATE users
-- SET score = (
--     SELECT COALESCE(SUM(r.views * 1 + r.likes * 5 + r.downloads * 10), 0)
--     FROM resumes r WHERE r.user_id = :user_id
-- )
-- WHERE id = :user_id;

-- Get resume detail with stats
-- SELECT r.*, u.username, u.display_name
-- FROM resumes r
-- JOIN users u ON u.id = r.user_id
-- WHERE r.id = :resume_id;

-- =============================================
--  DEMO SEED DATA
-- =============================================

INSERT INTO users (username, display_name, password_hash, score) VALUES
    ('ali_dev',      'علی احمدی',   'demo_hash_1', 1850),
    ('sara_design',  'سارا محمدی',  'demo_hash_2', 940),
    ('reza_data',    'رضا کریمی',   'demo_hash_3', 2310),
    ('mina_mobile',  'مینا حسینی',  'demo_hash_4', 620);

INSERT INTO resumes (user_id, title, description, category, skills, experience, github, views, likes, downloads) VALUES
    (1, 'Full Stack Developer | React & Node.js',
        'توسعه‌دهنده تجربه‌محور با تخصص در ساخت اپلیکیشن‌های مقیاس‌پذیر.',
        'frontend', 'React,TypeScript,Node.js,MongoDB,PostgreSQL,Docker', 'senior',
        'https://github.com/ali_dev', 1240, 87, 23),

    (2, 'UI/UX Designer & Frontend Dev',
        'طراح و توسعه‌دهنده رابط کاربری با شوق برای تجربه‌های بصری زیبا.',
        'design', 'Figma,Adobe XD,Vue.js,CSS Animation,Tailwind', 'mid',
        '', 680, 54, 11),

    (3, 'Data Scientist | ML Engineer',
        'متخصص یادگیری ماشین با تمرکز بر NLP و Computer Vision.',
        'data', 'Python,TensorFlow,PyTorch,Pandas,Scikit-learn,SQL', 'senior',
        'https://github.com/reza_data', 1890, 142, 67),

    (4, 'Mobile Developer | Flutter & React Native',
        'توسعه‌دهنده اپ موبایل با ۴ سال تجربه cross-platform.',
        'mobile', 'Flutter,Dart,React Native,Firebase,Kotlin', 'mid',
        '', 430, 38, 9);
