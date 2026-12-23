PRAGMA foreign_keys=ON;
PRAGMA journal_mode=WAL;
PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS lesson_locations(
 gid INTEGER PRIMARY KEY REFERENCES groups(id) ON DELETE CASCADE,
 lat REAL NOT NULL, lng REAL NOT NULL);
CREATE TABLE IF NOT EXISTS journal_groups(
 id TEXT PRIMARY KEY,teacher TEXT NOT NULL REFERENCES teachers ON DELETE CASCADE,
 title TEXT NOT NULL, starts TEXT NOT NULL, ends TEXT NOT NULL, weekdays TEXT NOT NULL,
 clock TEXT NOT NULL, fee INTEGER NOT NULL, note TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS journal_owner ON journal_groups(teacher);
CREATE TABLE IF NOT EXISTS journal_pupils(
 id TEXT PRIMARY KEY, gid TEXT NOT NULL REFERENCES journal_groups ON DELETE CASCADE,
 name TEXT NOT NULL, joined TEXT NOT NULL, note TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS journal_members ON journal_pupils(gid);
CREATE TABLE IF NOT EXISTS journal_payments(
 pupil TEXT NOT NULL REFERENCES journal_pupils ON DELETE CASCADE, month TEXT NOT NULL,
 due INTEGER NOT NULL, paid INTEGER NOT NULL, memo TEXT NOT NULL, PRIMARY KEY(pupil,month));
CREATE TABLE IF NOT EXISTS teacher_sectors(teacher TEXT NOT NULL REFERENCES teachers ON DELETE CASCADE, sector TEXT NOT NULL, PRIMARY KEY(teacher,sector));
CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY, role TEXT NOT NULL, name TEXT NOT NULL, contact TEXT NOT NULL, code TEXT UNIQUE NOT NULL, referrer TEXT REFERENCES accounts);
CREATE TABLE IF NOT EXISTS auth(token TEXT PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts, expires INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS students(id INTEGER PRIMARY KEY, family TEXT NOT NULL REFERENCES accounts, name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS teachers(id TEXT PRIMARY KEY REFERENCES accounts, name TEXT NOT NULL, intro TEXT NOT NULL, method TEXT NOT NULL, experience INTEGER NOT NULL, credential TEXT NOT NULL, document TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS groups(id INTEGER PRIMARY KEY, teacher TEXT NOT NULL REFERENCES teachers, title TEXT NOT NULL, grade INTEGER NOT NULL, subject TEXT NOT NULL, goal TEXT NOT NULL, language TEXT NOT NULL, level TEXT NOT NULL, format TEXT NOT NULL, kind TEXT NOT NULL, area TEXT NOT NULL, meeting TEXT NOT NULL, price INTEGER NOT NULL, lessons INTEGER NOT NULL, duration INTEGER NOT NULL, days TEXT NOT NULL, time TEXT NOT NULL, capacity INTEGER NOT NULL, occupied INTEGER NOT NULL, trial INTEGER NOT NULL, checked INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'active');
CREATE TABLE IF NOT EXISTS sessions(id INTEGER PRIMARY KEY, gid INTEGER NOT NULL REFERENCES groups, at INTEGER NOT NULL, cancelled INTEGER NOT NULL DEFAULT 0, UNIQUE(gid,at));
CREATE TABLE IF NOT EXISTS bookings(id INTEGER PRIMARY KEY, student INTEGER NOT NULL REFERENCES students, gid INTEGER NOT NULL REFERENCES groups, sid INTEGER NOT NULL REFERENCES sessions, previousSid INTEGER REFERENCES sessions, requestKey TEXT NOT NULL, status TEXT NOT NULL, expires INTEGER NOT NULL, agreedAt INTEGER NOT NULL, price INTEGER NOT NULL, duration INTEGER NOT NULL, lessons INTEGER NOT NULL, trial INTEGER NOT NULL, meeting TEXT NOT NULL, attendance TEXT NOT NULL DEFAULT 'unknown', enrollment TEXT NOT NULL DEFAULT 'undecided', payment TEXT NOT NULL DEFAULT 'none', reason TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL, UNIQUE(student,requestKey));
CREATE TABLE IF NOT EXISTS acquisition(student INTEGER NOT NULL REFERENCES students,teacher TEXT NOT NULL REFERENCES teachers, booking INTEGER REFERENCES bookings, imported INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(student,teacher));
CREATE TABLE IF NOT EXISTS fees(id INTEGER PRIMARY KEY, booking INTEGER NOT NULL UNIQUE REFERENCES bookings, teacher TEXT NOT NULL REFERENCES teachers, amount INTEGER NOT NULL, collected INTEGER NOT NULL DEFAULT 0, refund INTEGER NOT NULL DEFAULT 0, due INTEGER NOT NULL, created INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS issues(id INTEGER PRIMARY KEY,gid INTEGER REFERENCES groups,booking INTEGER REFERENCES bookings,author TEXT REFERENCES accounts, note TEXT NOT NULL,status TEXT NOT NULL DEFAULT 'open', resolution TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY,actor TEXT,event TEXT NOT NULL,reference TEXT NOT NULL,at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS second_trials(booking INTEGER PRIMARY KEY REFERENCES bookings, sid INTEGER NOT NULL REFERENCES sessions, at INTEGER NOT NULL, attendance TEXT NOT NULL DEFAULT 'unknown');
CREATE TABLE IF NOT EXISTS documents(teacher TEXT NOT NULL REFERENCES teachers, kind TEXT NOT NULL, filename TEXT NOT NULL, mime TEXT NOT NULL, bytes BLOB NOT NULL, PRIMARY KEY(teacher,kind));
CREATE TABLE IF NOT EXISTS logins(account TEXT PRIMARY KEY REFERENCES accounts, email TEXT NOT NULL UNIQUE,kind TEXT NOT NULL,salt TEXT NOT NULL,hash TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS learner_profiles(student INTEGER PRIMARY KEY REFERENCES students, grade INTEGER NOT NULL, subject TEXT NOT NULL, area TEXT NOT NULL, goal TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS portfolio(id TEXT PRIMARY KEY,teacher TEXT NOT NULL REFERENCES teachers,kind TEXT NOT NULL,title TEXT NOT NULL,body TEXT NOT NULL DEFAULT '',url TEXT NOT NULL DEFAULT '',gid INTEGER REFERENCES groups,created INTEGER NOT NULL,mime TEXT NOT NULL DEFAULT '',bytes BLOB);
CREATE INDEX IF NOT EXISTS portfolio_teacher ON portfolio(teacher, created);
CREATE TABLE IF NOT EXISTS external_users(uid TEXT PRIMARY KEY,account TEXT NOT NULL UNIQUE REFERENCES accounts);
CREATE TABLE IF NOT EXISTS pending_firebase_profiles(uid TEXT PRIMARY KEY, name TEXT NOT NULL, kind TEXT NOT NULL, referral TEXT NOT NULL, termsVersion TEXT);
CREATE TABLE IF NOT EXISTS restrictions(account TEXT PRIMARY KEY REFERENCES accounts, reason TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS point_entries(id INTEGER PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts, delta INTEGER NOT NULL, reason TEXT NOT NULL, ref TEXT NOT NULL UNIQUE, at INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS point_account ON point_entries(account,id);
CREATE TABLE IF NOT EXISTS shop(id INTEGER PRIMARY KEY, kind TEXT NOT NULL, title TEXT NOT NULL, cost INTEGER NOT NULL, active INTEGER NOT NULL DEFAULT 1, link TEXT NOT NULL DEFAULT '', price INTEGER NOT NULL DEFAULT 0, variant TEXT NOT NULL DEFAULT '');
CREATE TABLE IF NOT EXISTS rewards(id INTEGER PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts, sku INTEGER NOT NULL REFERENCES shop, title TEXT NOT NULL, cost INTEGER NOT NULL, code TEXT NOT NULL DEFAULT '', at INTEGER NOT NULL, req TEXT NOT NULL, UNIQUE(account,req));
CREATE TABLE IF NOT EXISTS vouchers(id INTEGER PRIMARY KEY, sku INTEGER NOT NULL REFERENCES shop, code TEXT NOT NULL UNIQUE, redeemed INTEGER UNIQUE REFERENCES rewards);
CREATE TABLE IF NOT EXISTS styles(teacher TEXT PRIMARY KEY REFERENCES teachers, theme TEXT NOT NULL DEFAULT 'ink', vipUntil INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS topups(id INTEGER PRIMARY KEY, account TEXT NOT NULL REFERENCES accounts, sku INTEGER NOT NULL REFERENCES shop, points INTEGER NOT NULL, price INTEGER NOT NULL, evidence TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', at INTEGER NOT NULL, UNIQUE(account,evidence));
CREATE UNIQUE INDEX IF NOT EXISTS settled_receipt ON topups(evidence) WHERE status='approved';
CREATE TABLE IF NOT EXISTS conversations(id INTEGER PRIMARY KEY, learner TEXT NOT NULL REFERENCES accounts, teacher TEXT NOT NULL REFERENCES teachers, status TEXT NOT NULL DEFAULT 'pending', at INTEGER NOT NULL, UNIQUE(learner,teacher));
CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY, thread INTEGER NOT NULL REFERENCES conversations, sender TEXT NOT NULL REFERENCES accounts, body TEXT NOT NULL, at INTEGER NOT NULL, req TEXT NOT NULL, UNIQUE(sender,req));
CREATE INDEX IF NOT EXISTS thread_messages ON messages(thread,id);
CREATE TABLE IF NOT EXISTS community_settings(id INTEGER PRIMARY KEY CHECK(id=1), referralPoints INTEGER NOT NULL);
INSERT OR IGNORE INTO community_settings VALUES(1,25);
INSERT OR IGNORE INTO shop(id,kind,title,cost,variant) VALUES(1,'theme','Kobalt studiyası',50,'cobalt'),(2,'theme','Mis emalatxanası',50,'copper'),(3,'vip','1 aylıq VIP yerləşdirmə',250,'30'),(4,'exam','DİM sınaq imtahanı',100,''),(5,'exam','Güvən sınaq imtahanı',100,'');
CREATE TABLE IF NOT EXISTS interest_context(thread INTEGER PRIMARY KEY REFERENCES conversations,gid INTEGER NOT NULL REFERENCES groups);
CREATE TABLE IF NOT EXISTS study_plans(account TEXT PRIMARY KEY REFERENCES accounts ON DELETE CASCADE, subject TEXT NOT NULL, completed INTEGER NOT NULL CHECK (completed BETWEEN 0 AND 127));
CREATE TABLE IF NOT EXISTS bonus_goals(account TEXT PRIMARY KEY REFERENCES accounts ON DELETE CASCADE, sku INTEGER NOT NULL REFERENCES shop);
INSERT INTO shop(kind,title,cost,variant) SELECT 'theme','Şam meşəsi',50,'pine' WHERE NOT EXISTS(SELECT 1 FROM shop WHERE kind='theme' AND variant='pine');
INSERT INTO shop(kind,title,cost,variant) SELECT 'theme','Bənövşə',50,'violet' WHERE NOT EXISTS(SELECT 1 FROM shop WHERE kind='theme' AND variant='violet');
UPDATE shop SET title='1 aylıq VIP yerləşdirmə',cost=250,variant='30' WHERE id=3 AND kind='vip' AND variant='7';
PRAGMA user_version=7;


CREATE TABLE IF NOT EXISTS teacher_checks(
 teacher TEXT PRIMARY KEY REFERENCES teachers ON DELETE CASCADE,
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','changes')),
 workplace TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '',
 version INTEGER NOT NULL DEFAULT 1, updated INTEGER NOT NULL, ai TEXT
);
-- Keep existing published accounts visible on upgrade. Never overwrite a review.
INSERT OR IGNORE INTO teacher_checks(teacher,status,updated)
SELECT t.id,'approved',CAST(unixepoch('subsec')*1000 AS INTEGER)
FROM teachers t JOIN logins l ON t.id=l.account WHERE l.kind='teacher';
CREATE INDEX IF NOT EXISTS teacher_queue ON teacher_checks(status,updated);
CREATE TABLE IF NOT EXISTS activity_sessions(
 account TEXT NOT NULL REFERENCES accounts ON DELETE CASCADE, tab TEXT NOT NULL,
 started INTEGER NOT NULL, last INTEGER NOT NULL, ended INTEGER, page TEXT NOT NULL,
 PRIMARY KEY(account,tab)
);
CREATE INDEX IF NOT EXISTS activity_last ON activity_sessions(last DESC);
CREATE INDEX IF NOT EXISTS events_by_actor ON events(actor,id DESC);
CREATE INDEX IF NOT EXISTS login_by_actor ON events(actor,at) WHERE event='login';
CREATE TABLE IF NOT EXISTS ai_connection(id INTEGER PRIMARY KEY CHECK(id=1), iv BLOB NOT NULL, tag BLOB NOT NULL, value BLOB NOT NULL);

CREATE TABLE IF NOT EXISTS directory_subjects(teacher TEXT PRIMARY KEY REFERENCES teachers(id) ON DELETE CASCADE,subject TEXT NOT NULL);
