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
    const remEnabled = Boolean(db.settings.enableReminder);
    document.getElementById('setting-reminder-toggle').checked = remEnabled;
    document.getElementById('setting-reminder-time').value = db.settings.reminderTime || '21:00';
    document.getElementById('reminder-detail-box').classList.toggle('disabled-box', !remEnabled);
    startReminderWatcher();

    applyThemeAndMode();
    AchievementSystem.renderHomeWidgets();
    PlannerModules.renderCountdown();
    PlannerModules.renderCalendar();
    SpreadController.renderSpread();
    PlannerModules.renderFinances();
    switchView('home');
    if (typeof window.checkAndOpenOnboarding === 'function') {
      window.checkAndOpenOnboarding();
    }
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
    // リマインドON/OFF切替
    document.getElementById('setting-reminder-toggle').addEventListener('change', (e) => {
      const db = StorageManager.getDB();
      db.settings.enableReminder = e.target.checked;
      StorageManager.save();
      document.getElementById('reminder-detail-box').classList.toggle('disabled-box', !e.target.checked);

      // ブラウザ通知の許可もリクエスト（対応ブラウザの場合）
      if (e.target.checked && 'Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission();
      }
    });

    // リマインド時刻変更
    document.getElementById('setting-reminder-time').addEventListener('change', (e) => {
      const db = StorageManager.getDB();
      db.settings.reminderTime = e.target.value || '21:00';
      StorageManager.save();
    });

    // スマホ通知用 .ics カレンダーファイル生成・ダウンロード
    document.getElementById('btn-download-ics').addEventListener('click', () => {
      const db = StorageManager.getDB();
      const timeVal = db.settings.reminderTime || '21:00';
      const [hh, mm] = timeVal.split(':');
      const todayCompact = StorageManager.getTodayStr().replace(/-/g, '');
      const appUrl = window.location.href.split('#')[0];

      const icsLines = [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//DayMine//Digital Planner Reminder//JP',
        'BEGIN:VEVENT',
        `UID:daymine-daily-reminder-${Date.now()}@daymine`,
        `DTSTAMP:${todayCompact}T000000Z`,
        `DTSTART:${todayCompact}T${hh}${mm}00`,
        `DURATION:PT15M`,
        'RRULE:FREQ=DAILY',
        'SUMMARY:DayMine 手帳タイム（今日の記録を書きましょう）',
        `DESCRIPTION:今日一日の振り返りと記録をつけましょう。\\n${appUrl}`,
        `URL:${appUrl}`,
        'BEGIN:VALARM',
        'TRIGGER:-PT0M',
        'ACTION:DISPLAY',
        'DESCRIPTION:DayMine 手帳を書く時間です',
        'END:VALARM',
        'END:VEVENT',
        'END:VCALENDAR'
      ].join('\r\n');

      const blob = new Blob([icsLines], { type: 'text/calendar;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'DayMine_DailyReminder.ics';
      a.click();
      URL.revokeObjectURL(url);
    });

    // iPhoneショートカット手順モーダル表示
    document.getElementById('btn-show-shortcut-guide').addEventListener('click', () => {
      document.getElementById('guide-app-url').textContent = window.location.href.split('#')[0];
      openModal('modal-shortcut-guide');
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
    // チュートリアルをいつでも開き直せるボタン
    document.getElementById('btn-open-onboarding')?.addEventListener('click', () => {
      openOnboarding();
    });

    // チュートリアル内のテーマ選択（リアルタイム反映）
    document.querySelectorAll('.ob-theme-swatch').forEach(btn => {
      btn.addEventListener('click', () => {
        const theme = btn.dataset.theme;
        const db = StorageManager.getDB();
        db.settings.theme = theme;
        StorageManager.save();
        document.documentElement.setAttribute('data-theme', theme);
      });
    });

    // テーマカラーとダークモードの共通反映関数
    function syncThemeButtons() {
      const db = StorageManager.getDB();
      if (!db || !db.settings) return;
      const curTheme = db.settings.theme || 'sage';
      const isDark = db.settings.mode === 'dark';

      document.documentElement.setAttribute('data-theme', curTheme);
      document.documentElement.setAttribute('data-mode', isDark ? 'dark' : 'light');

      document.querySelectorAll('.theme-swatch').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.theme === curTheme);
      });

      const mainDark = document.getElementById('setting-dark-mode');
      const obDark = document.getElementById('ob-dark-mode');
      if (mainDark) mainDark.checked = isDark;
      if (obDark) obDark.checked = isDark;
    }

    // 設定画面・チュートリアル共通のカラーボタンクリック処理
    document.querySelectorAll('.theme-swatch').forEach((btn) => {
      btn.addEventListener('click', () => {
        const db = StorageManager.getDB();
        db.settings.theme = btn.dataset.theme;
        StorageManager.save();
        syncThemeButtons();
      });
    });

    // 設定画面のダークモード切替
    document.getElementById('setting-dark-mode')?.addEventListener('change', (e) => {
      const db = StorageManager.getDB();
      db.settings.mode = e.target.checked ? 'dark' : 'light';
      StorageManager.save();
      syncThemeButtons();
    });

    // 初回表示時にもボタンの状態を合わせる
    syncThemeButtons();


    document.getElementById('ob-dark-mode')?.addEventListener('change', (e) => {
      const db = StorageManager.getDB();
      db.settings.mode = e.target.checked ? 'dark' : 'light';
      StorageManager.save();
      document.documentElement.setAttribute('data-mode', db.settings.mode);
      const mainToggle = document.getElementById('setting-dark-mode');
      if (mainToggle) mainToggle.checked = e.target.checked;
    });

    // チュートリアルのステップ進行
    // --- 初回チュートリアル（1か所にまとめて安全に動かす） ---
    let obStep = 1;

    function renderObStep() {
      const titles = {
        1: 'ようこそ、あなただけの手帳へ',
        2: '優先して取り組みたいことを選ぶ',
        3: '基本の使い方のポイント'
      };
      const labelEl = document.getElementById('ob-step-label');
      const titleEl = document.getElementById('ob-title');
      if (labelEl) labelEl.textContent = `STEP ${obStep} / 3`;
      if (titleEl) titleEl.textContent = titles[obStep];

      document.querySelectorAll('.ob-step').forEach((el) => {
        el.classList.toggle('hidden', Number(el.dataset.obStep) !== obStep);
      });
      document.getElementById('ob-btn-prev')?.classList.toggle('hidden', obStep === 1);
      const nextBtn = document.getElementById('ob-btn-next');
      if (nextBtn) nextBtn.textContent = obStep === 3 ? '手帳を開く' : '次へ';
    }

    function openOnboarding() {
      const db = StorageManager.getDB();
      if (!db || !db.settings) return;
      obStep = 1;
      const obDark = document.getElementById('ob-dark-mode');
      const obRem = document.getElementById('ob-reminder-toggle');
      const obTime = document.getElementById('ob-reminder-time');
      if (obDark) obDark.checked = db.settings.mode === 'dark';
      if (obRem) obRem.checked = Boolean(db.settings.enableReminder);
      if (obTime) obTime.value = db.settings.reminderTime || '21:00';

      const selected = new Set(db.settings.focusActions || []);
      document.querySelectorAll('.ob-focus-chip input').forEach((cb) => {
        cb.checked = selected.has(cb.value);
      });
      renderObStep();
      openModal('modal-onboarding');
    }

    function finishOnboarding() {
      const db = StorageManager.getDB();
      if (!db || !db.settings) return;
      db.settings.onboardingDone = true;
      db.settings.focusActions = Array.from(document.querySelectorAll('.ob-focus-chip input:checked')).map((cb) => cb.value);
      db.settings.enableReminder = Boolean(document.getElementById('ob-reminder-toggle')?.checked);
      db.settings.reminderTime = document.getElementById('ob-reminder-time')?.value || '21:00';
      StorageManager.save();

      const remToggle = document.getElementById('setting-reminder-toggle');
      const remTime = document.getElementById('setting-reminder-time');
      if (remToggle) remToggle.checked = db.settings.enableReminder;
      if (remTime) remTime.value = db.settings.reminderTime;
      document.getElementById('reminder-detail-box')?.classList.toggle('disabled-box', !db.settings.enableReminder);

      closeAllModals();
    }

    document.getElementById('btn-open-onboarding')?.addEventListener('click', openOnboarding);

    document.getElementById('ob-btn-next')?.addEventListener('click', () => {
      if (obStep < 3) {
        obStep += 1;
        renderObStep();
      } else {
        finishOnboarding();
      }
    });

    document.getElementById('ob-btn-prev')?.addEventListener('click', () => {
      if (obStep > 1) {
        obStep -= 1;
        renderObStep();
      }
    });

    document.getElementById('ob-btn-skip')?.addEventListener('click', () => {
      const db = StorageManager.getDB();
      if (db && db.settings) {
        db.settings.onboardingDone = true;
        StorageManager.save();
      }
      closeAllModals();
    });

    window.checkAndOpenOnboarding = () => {
      const db = StorageManager.getDB();
      if (db && db.settings && !db.settings.onboardingDone) {
        openOnboarding();
      }
    };
    
    
  }

  let reminderTimer = null;
  let lastNotifiedDate = null;

  function startReminderWatcher() {
    if (reminderTimer) clearInterval(reminderTimer);
    reminderTimer = setInterval(() => {
      const db = StorageManager.getDB();
      if (!db || !db.settings.enableReminder) return;

      const now = new Date();
      const curHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const todayStr = StorageManager.getTodayStr();

      if (curHHMM === (db.settings.reminderTime || '21:00') && lastNotifiedDate !== todayStr) {
        lastNotifiedDate = todayStr;

        if ('Notification' in window && Notification.permission === 'granted') {
          new Notification('DayMine リマインド', {
            body: '今日の記録と日記を書きましょう。'
          });
        }

        // 画面内バナーも表示
        const body = document.querySelector('.notebook-body');
        if (body && !document.getElementById('active-reminder-banner')) {
          const banner = document.createElement('div');
          banner.id = 'active-reminder-banner';
          banner.className = 'reminder-toast-banner';
          banner.innerHTML = `
            <span>設定時刻（${curHHMM}）になりました。今日の記録を書きましょう。</span>
            <div>
              <button type="button" class="btn-tiny" id="btn-banner-write">書く</button>
              <button type="button" class="btn-tiny" id="btn-banner-close">閉じる</button>
            </div>
          `;
          body.prepend(banner);
          banner.querySelector('#btn-banner-write').addEventListener('click', () => {
            banner.remove();
            SpreadController.openDate(todayStr);
            switchView('spread');
          });
          banner.querySelector('#btn-banner-close').addEventListener('click', () => banner.remove());
        }
      }
    }, 15000);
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