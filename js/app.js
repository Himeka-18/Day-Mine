/* =========================================================
   app.js : 全体の初期化・認証制御・タブ切替・設定管理
   ========================================================= */
const AppController = (() => {
  function applyThemeAndMode() {
    const db = StorageManager.getDB();
    if (!db) return;
    const html = document.documentElement;
    html.setAttribute('data-theme', db.settings.theme || 'sage');
    html.setAttribute('data-mode', db.settings.mode || 'light');

    document.querySelectorAll('.swatch-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.theme === db.settings.theme);
    });
  }

  function openModal(modalId) {
    const overlay = document.getElementById('modal-overlay');
    overlay.classList.remove('hidden');
    overlay.querySelectorAll('.modal-card').forEach((card) => {
      card.classList.toggle('hidden', card.id !== modalId);
    });
  }

  function closeAllModals() {
    const overlay = document.getElementById('modal-overlay');
    overlay.classList.add('hidden');
    overlay.querySelectorAll('.modal-card').forEach((card) => card.classList.add('hidden'));
  }

  function switchView(viewName) {
    document.querySelectorAll('.index-tab').forEach((tab) => {
      tab.classList.toggle('active', tab.dataset.view === viewName);
    });
    document.querySelectorAll('.planner-view').forEach((sec) => {
      sec.classList.toggle('active', sec.id === `view-${viewName}`);
    });

    if (viewName === 'home') {
      AchievementSystem.renderHomeWidgets();
      PlannerModules.renderCountdown();
    } else if (viewName === 'monthly') {
      PlannerModules.renderCalendar();
    } else if (viewName === 'spread') {
      SpreadController.renderSpread();
    } else if (viewName === 'achievements') {
      AchievementSystem.renderAchievementsView();
    } else if (viewName === 'finances') {
      PlannerModules.renderFinances();
    }
  }

  function enterPlanner() {
    const db = StorageManager.getDB();
    document.getElementById('auth-screen').classList.add('hidden');
    document.getElementById('app-shell').classList.remove('hidden');

    document.getElementById('header-user-badge').textContent = db.profile.name;
    document.getElementById('home-greeting').textContent = `${db.profile.name}'s Planner`;
    document.getElementById('home-streak-days').textContent = `${StorageManager.getContinuousDays()} 日目`;
    document.getElementById('setting-period-toggle').checked = Boolean(db.settings.enablePeriod);

    applyThemeAndMode();
    AchievementSystem.renderHomeWidgets();
    PlannerModules.renderCountdown();
    PlannerModules.renderCalendar();
    SpreadController.renderSpread();
    PlannerModules.renderFinances();
    switchView('home');
  }

  function initAuthEvents() {
    // タブ切替（ログイン / 新規手帳作成）
    document.querySelectorAll('.auth-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.auth-tab-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const mode = btn.dataset.authTab;
        document.getElementById('form-login').classList.toggle('hidden', mode !== 'login');
        document.getElementById('form-register').classList.toggle('hidden', mode !== 'register');
      });
    });

    document.getElementById('form-login').addEventListener('submit', (e) => {
      e.preventDefault();
      const id = document.getElementById('login-id').value.trim();
      const pass = document.getElementById('login-pass').value;
      const res = StorageManager.login(id, pass);
      if (!res.ok) {
        alert(res.error);
        return;
      }
      enterPlanner();
    });

    document.getElementById('form-register').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = document.getElementById('reg-name').value.trim();
      const id = document.getElementById('reg-id').value.trim();
      const pass = document.getElementById('reg-pass').value;
      const res = StorageManager.register(name, id, pass);
      if (!res.ok) {
        alert(res.error);
        return;
      }
      enterPlanner();
    });

    document.getElementById('btn-demo-login').addEventListener('click', () => {
      StorageManager.loginDemo();
      enterPlanner();
    });

    document.getElementById('btn-logout').addEventListener('click', () => {
      StorageManager.logout();
      document.getElementById('app-shell').classList.add('hidden');
      document.getElementById('auth-screen').classList.remove('hidden');
    });
  }

  function initNavigationAndModals() {
    // 上部インデックスタブ
    document.querySelectorAll('.index-tab').forEach((tab) => {
      tab.addEventListener('click', () => switchView(tab.dataset.view));
    });

    // カード内のリンクジャンプ
    document.querySelectorAll('[data-jump-view]').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.jumpView));
    });

    // 右端の月別インデックス（JAN〜DEC）
    document.querySelectorAll('.month-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        const m = Number(tab.dataset.month);
        PlannerModules.setMonthFromTab(m);
        switchView('monthly');
      });
    });

    // 行動アイコン追加ボタン（複数箇所から共通モーダルを開く）
    ['btn-open-action-modal', 'btn-spread-add-action', 'btn-manage-actions'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('click', () => openModal('modal-action-icon'));
      }
    });

    // カウントダウン設定ショートカット
    document.getElementById('btn-set-countdown').addEventListener('click', () => {
      switchView('monthly');
    });

    // モーダル閉じる系
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', closeAllModals);
    });
    document.getElementById('btn-close-celebration').addEventListener('click', () => {
      closeAllModals();
      AchievementSystem.renderAchievementsView();
      AchievementSystem.renderHomeWidgets();
      SpreadController.renderRightAchievements();
    });

    // 設定画面：テーマカラー・ライト/ダーク・オプション
    document.querySelectorAll('.swatch-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const db = StorageManager.getDB();
        db.settings.theme = btn.dataset.theme;
        StorageManager.save();
        applyThemeAndMode();
      });
    });

    document.querySelectorAll('.mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const db = StorageManager.getDB();
        db.settings.mode = btn.dataset.mode;
        StorageManager.save();
        applyThemeAndMode();
      });
    });

    document.getElementById('setting-period-toggle').addEventListener('change', (e) => {
      const db = StorageManager.getDB();
      db.settings.enablePeriod = e.target.checked;
      StorageManager.save();
      PlannerModules.renderCalendar();
    });

    // JSONバックアップ
    document.getElementById('btn-export-json').addEventListener('click', () => {
      StorageManager.exportJSON();
    });
    document.getElementById('input-import-json').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      StorageManager.importJSON(file, () => {
        enterPlanner();
        alert('バックアップデータを復元しました。');
      });
    });
  }

  function bootstrap() {
    // 共通エンブレムアイコン挿入
    document.getElementById('auth-emblem').innerHTML = IconLibrary.get('notebook');
    document.getElementById('brand-icon').innerHTML = IconLibrary.get('notebook');

    initAuthEvents();
    initNavigationAndModals();
    AchievementSystem.initModals();
    SpreadController.init();
    PlannerModules.init();

    if (StorageManager.restoreSession()) {
      enterPlanner();
    }
  }

  return { bootstrap, switchView, openModal, closeAllModals };
})();

document.addEventListener('DOMContentLoaded', () => {
  AppController.bootstrap();
});