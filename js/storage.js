/* =========================================================
   storage.js : アカウント管理・localStorage永続化・バックアップ
   ========================================================= */
const StorageManager = (() => {
  const USERS_KEY = 'daymine_v2_users';
  const SESSION_KEY = 'daymine_v2_session';

  let currentUserId = null;
  let db = null;

  function getTodayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function createDefaultDB(displayName) {
    return {
      profile: {
        name: displayName || 'User',
        createdAt: getTodayStr(),
        loginDates: [getTodayStr()]
      },
      settings: {
        theme: 'sage',
        mode: 'light',
        enablePeriod: false,
        countdownScheduleId: null,
        enableReminder: false,
        reminderTime: '21:00',
        onboardingDone: false,
        focusActions: [] // 優先して取り組みたいことのピックアップ
      },
      actions: [
        { id: 'act_study', name: '勉強', icon: 'book' },
        { id: 'act_read', name: '読書', icon: 'bookmark' },
        { id: 'act_exercise', name: '運動', icon: 'activity' },
        { id: 'act_early', name: '早起き', icon: 'sun' },
        { id: 'act_cook', name: '自炊', icon: 'coffee' },
        { id: 'act_focus', name: '集中作業', icon: 'pen' }
      ],
      // 日付ごとの行動ログ: { "2026-12-01": ["act_study", "act_early"] }
      actionLogs: {},
      achievements: [
        { id: 'ach-first', title: 'はじめての記録', description: '行動ログを1回つける', type: 'count', actionId: 'study', target: 1, completed: false },
        { id: 'ach-wake-3', title: '早起き 3日連続', description: '早起きを3日続けて記録', type: 'streak', actionId: 'early_wake', target: 3, completed: false },
        { id: 'ach-wake-7', title: '早起き 7日連続', description: '早起きを7日続けて記録', type: 'streak', actionId: 'early_wake', target: 7, requires: 'ach-wake-3', completed: false },
        { id: 'ach-cook-3', title: '自炊チャレンジ', description: '自炊を3回記録', type: 'count', actionId: 'cooking', target: 3, completed: false },
        { id: 'ach-cook-10', title: 'しっかり自炊習慣', description: '自炊を10回記録', type: 'count', actionId: 'cooking', target: 10, requires: 'ach-cook-3', completed: false },
        { id: 'ach-study-1', title: '学びのスタート', description: '勉強を1回記録', type: 'count', actionId: 'study', target: 1, completed: false },
        { id: 'ach-study-5', title: 'コツコツ勉強家', description: '勉強を5回記録', type: 'count', actionId: 'study', target: 5, requires: 'ach-study-1', completed: false },
        { id: 'ach-study-15', title: '勉強マスター', description: '勉強を15回記録', type: 'count', actionId: 'study', target: 15, requires: 'ach-study-5', completed: false },
        { id: 'ach-focus-3', title: '集中モード', description: '集中作業を3回記録', type: 'count', actionId: 'focus', target: 3, completed: false },
        { id: 'ach-focus-10', title: '深い集中力', description: '集中作業を10回記録', type: 'count', actionId: 'focus', target: 10, requires: 'ach-focus-3', completed: false },
        { id: 'ach-ex-1', title: 'からだを動かした', description: '運動を1回記録', type: 'count', actionId: 'exercise', target: 1, completed: false },
        { id: 'ach-ex-5', title: '運動を習慣化', description: '運動を5回記録', type: 'count', actionId: 'exercise', target: 5, requires: 'ach-ex-1', completed: false },
        { id: 'ach-read-1', title: '本を開いた日', description: '読書を1回記録', type: 'count', actionId: 'reading', target: 1, completed: false },
        { id: 'ach-read-5', title: '読書の習慣', description: '読書を5回記録', type: 'count', actionId: 'reading', target: 5, requires: 'ach-read-1', completed: false }
      ],
      // 日付ごとの見開きデータ: { "2026-12-01": { timeBlocks, important1, important2, todos, health, mealNote, water, note1, note2, note3, diary } }
      dailyPages: {},
      schedules: [],
      wallet: []
    };
  }

  function getUsersMap() {
    try {
      return JSON.parse(localStorage.getItem(USERS_KEY)) || {};
    } catch {
      return {};
    }
  }

  function saveUsersMap(map) {
    localStorage.setItem(USERS_KEY, JSON.stringify(map));
  }

  function dataKey(userId) {
    return `daymine_v2_data_${userId}`;
  }

  function loadUserData(userId, displayName) {
    currentUserId = userId;
    const raw = localStorage.getItem(dataKey(userId));
    if (raw) {
      try {
        db = JSON.parse(raw);
      } catch {
        db = createDefaultDB(displayName);
      }
    } else {
      db = createDefaultDB(displayName);
    }

    // 連続ログイン日数の記録
    const today = getTodayStr();
    if (!Array.isArray(db.profile.loginDates)) db.profile.loginDates = [];
    if (!db.profile.loginDates.includes(today)) {
      db.profile.loginDates.push(today);
    }
    save();
    return db;
  }

  function save() {
    if (!currentUserId || !db) return;
    localStorage.setItem(dataKey(currentUserId), JSON.stringify(db));
  }

  function register(name, id, pass) {
    const users = getUsersMap();
    if (users[id]) {
      return { ok: false, error: 'このユーザーIDはすでに使われています。' };
    }
    users[id] = { name, pass };
    saveUsersMap(users);
    localStorage.setItem(SESSION_KEY, id);
    loadUserData(id, name);
    return { ok: true };
  }

  function login(id, pass) {
    const users = getUsersMap();
    const user = users[id];
    if (!user || user.pass !== pass) {
      return { ok: false, error: 'ユーザーIDまたはパスコードが正しくありません。' };
    }
    localStorage.setItem(SESSION_KEY, id);
    loadUserData(id, user.name);
    return { ok: true };
  }

  function loginDemo() {
    const demoId = 'demo_guest';
    const users = getUsersMap();
    if (!users[demoId]) {
      users[demoId] = { name: 'Guest Planner', pass: 'demo' };
      saveUsersMap(users);
    }
    localStorage.setItem(SESSION_KEY, demoId);
    loadUserData(demoId, 'Guest Planner');
    return { ok: true };
  }

  function restoreSession() {
    const savedId = localStorage.getItem(SESSION_KEY);
    if (!savedId) return false;
    const users = getUsersMap();
    if (!users[savedId]) return false;
    loadUserData(savedId, users[savedId].name);
    return true;
  }

  function logout() {
    localStorage.removeItem(SESSION_KEY);
    currentUserId = null;
    db = null;
  }

  function getDB() {
    return db;
  }

  function getDailyPage(dateStr) {
    if (!db.dailyPages[dateStr]) {
      db.dailyPages[dateStr] = {
        timeBlocks: [],
        important1: '',
        important2: '',
        todos: [],
        health: '良好',
        mealNote: '',
        water: 0,
        note1: '',
        note2: '',
        note3: '',
        diary: ''
      };
    }
    return db.dailyPages[dateStr];
  }

  function getContinuousDays() {
    if (!db || !db.profile.loginDates) return 1;
    const set = new Set(db.profile.loginDates);
    let count = 0;
    const cursor = new Date();
    while (true) {
      const str = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`;
      if (set.has(str)) {
        count++;
        cursor.setDate(cursor.getDate() - 1);
      } else {
        break;
      }
    }
    return Math.max(1, count);
  }

  function exportJSON() {
    if (!db) return;
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `DayMine_Backup_${getTodayStr()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function importJSON(file, callback) {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const parsed = JSON.parse(e.target.result);
        if (!parsed.profile || !parsed.dailyPages) {
          alert('有効なバックアップファイルではありません。');
          return;
        }
        db = parsed;
        save();
        callback();
      } catch {
        alert('ファイルの読み込みに失敗しました。');
      }
    };
    reader.readAsText(file);
  }

  return {
    getTodayStr,
    register,
    login,
    loginDemo,
    restoreSession,
    logout,
    getDB,
    save,
    getDailyPage,
    getContinuousDays,
    exportJSON,
    importJSON
  };
})();