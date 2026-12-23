/* =========================================================
   achievements.js : 行動アイコン記録・回数/連続日数判定・達成演出
   ========================================================= */
const AchievementSystem = (() => {
  let selectedIconKey = 'book';

  // 特定の行動IDについて「合計回数」を計算
  function getTotalCount(actionId) {
    const db = StorageManager.getDB();
    let count = 0;
    Object.values(db.actionLogs).forEach((list) => {
      if (Array.isArray(list) && list.includes(actionId)) {
        count++;
      }
    });
    return count;
  }

  // 特定の行動IDについて「現在の連続日数」を計算
  function getCurrentStreak(actionId) {
    const db = StorageManager.getDB();
    const cursor = new Date();
    const todayStr = StorageManager.getTodayStr();

    // 今日未達成の場合は昨日から遡って連続日数を数える
    const todayList = db.actionLogs[todayStr] || [];
    if (!todayList.includes(actionId)) {
      cursor.setDate(cursor.getDate() - 1);
    }

    let streak = 0;
    while (true) {
      const str = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`;
      const list = db.actionLogs[str] || [];
      if (list.includes(actionId)) {
        streak++;
        cursor.setDate(cursor.getDate() - 1);
      } else {
        break;
      }
    }
    return streak;
  }

  function getProgress(ach) {
    const current = ach.type === 'streak'
      ? getCurrentStreak(ach.actionId)
      : getTotalCount(ach.actionId);
    const pct = Math.min(100, Math.round((current / ach.target) * 100));
    return { current, target: ach.target, pct };
  }

  // 指定日の行動アイコンをON/OFF切替
  function toggleActionOnDate(dateStr, actionId) {
    const db = StorageManager.getDB();
    if (!db.actionLogs[dateStr]) db.actionLogs[dateStr] = [];

    const idx = db.actionLogs[dateStr].indexOf(actionId);
    let added = false;
    if (idx === -1) {
      db.actionLogs[dateStr].push(actionId);
      added = true;
    } else {
      db.actionLogs[dateStr].splice(idx, 1);
    }

    StorageManager.save();

    if (added) {
      checkNewlyCompleted();
    }
  }

  // アチーブメント達成チェック＆お祝い演出
  function checkNewlyCompleted() {
    const db = StorageManager.getDB();
    let unlocked = null;

    db.achievements.forEach((ach) => {
      if (ach.completed) return;
      const { current } = getProgress(ach);
      if (current >= ach.target) {
        ach.completed = true;
        ach.completedDate = StorageManager.getTodayStr();
        unlocked = ach;
      }
    });

    if (unlocked) {
      StorageManager.save();
      showCelebration(unlocked);
    }
  }

  function showCelebration(ach) {
    const db = StorageManager.getDB();
    const action = db.actions.find((a) => a.id === ach.actionId);
    const iconName = action ? action.icon : 'award';

    document.getElementById('celeb-icon').innerHTML = IconLibrary.get(iconName);
    document.getElementById('celeb-title').textContent = `${ach.title} 達成！`;
    document.getElementById('celeb-message').textContent =
      ach.message || 'おめでとうございます！日々の積み重ねが形になりました。';

    AppController.openModal('modal-celebration');
  }

  // ホーム画面の行動グリッド＆進行中リスト描画
  function renderHomeWidgets() {
    const db = StorageManager.getDB();
    const todayStr = StorageManager.getTodayStr();
    const todayLogs = db.actionLogs[todayStr] || [];

    const grid = document.getElementById('home-action-grid');
    grid.innerHTML = '';

    db.actions.forEach((act) => {
      const isDone = todayLogs.includes(act.id);
      const total = getTotalCount(act.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `action-tile ${isDone ? 'done-today' : ''}`;
      btn.innerHTML = `
        ${IconLibrary.get(act.icon)}
        <span class="action-tile-label">${act.name}</span>
        <span class="action-tile-count">${isDone ? '本日完了' : `累計 ${total}回`}</span>
      `;
      btn.addEventListener('click', () => {
        toggleActionOnDate(todayStr, act.id);
        renderHomeWidgets();
        SpreadController.renderRightAchievements();
      });
      grid.appendChild(btn);
    });

    // ホーム画面の進行中アチーブメント
    const miniList = document.getElementById('home-achievement-list');
    miniList.innerHTML = '';
    const activeAchs = db.achievements.filter((a) => !a.completed).slice(0, 3);

    if (activeAchs.length === 0) {
      miniList.innerHTML = '<p class="card-subtext">挑戦中のアチーブメントはありません。「ACHIEVEMENTS」から新しい目標を作成できます。</p>';
      return;
    }

    activeAchs.forEach((ach) => {
      const { current, target, pct } = getProgress(ach);
      const unit = ach.type === 'streak' ? '日連続' : '回';
      const row = document.createElement('div');
      row.className = 'ach-progress-row';
      row.innerHTML = `
        <div class="ach-progress-top">
          <strong>${ach.title}</strong>
          <span>${current} / ${target} ${unit} (${pct}%)</span>
        </div>
        <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
      `;
      miniList.appendChild(row);
    });
  }
  // 挑戦中の目標を絞り込むときの共通条件（162行目の上に追加）
  function isAchievementVisible(ach, allAchievements) {
    if (ach.completed) return false;
    if (!ach.requires) return true;
    const prev = allAchievements.find((a) => a.id === ach.requires);
    return prev ? prev.completed : true;
  }

  // ACHIEVEMENTSタブ一覧描画
  function renderAchievementsView() {
    const db = StorageManager.getDB();
    const activeContainer = document.getElementById('ach-active-list');
    const compContainer = document.getElementById('ach-completed-list');
    activeContainer.innerHTML = '';
    compContainer.innerHTML = '';

    const active = db.achievements.filter((a) => isAchievementVisible(a, db.achievements));
    const completed = db.achievements.filter((a) => a.completed);

    if (active.length === 0) {
      activeContainer.innerHTML = '<p class="card-subtext">現在挑戦中の目標はありません。</p>';
    } else {
      active.forEach((ach) => {
        const { current, target, pct } = getProgress(ach);
        const action = db.actions.find((a) => a.id === ach.actionId);
        const unit = ach.type === 'streak' ? '日連続' : '回';
        const card = document.createElement('div');
        card.className = 'ach-item-card';
        card.innerHTML = `
          <div class="card-header-row">
            <strong>${ach.title}</strong>
            <button type="button" class="btn-ghost-sm" data-del-ach="${ach.id}">削除</button>
          </div>
          <p class="card-subtext">連動アイコン: ${action ? action.name : '未設定'} / 進捗: ${current} / ${target} ${unit}</p>
          <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
        `;
        card.querySelector('[data-del-ach]').addEventListener('click', () => {
          db.achievements = db.achievements.filter((x) => x.id !== ach.id);
          StorageManager.save();
          renderAchievementsView();
          renderHomeWidgets();
        });
        activeContainer.appendChild(card);
      });
    }

    if (completed.length === 0) {
      compContainer.innerHTML = '<p class="card-subtext">まだ達成済みの記録はありません。</p>';
    } else {
      completed.forEach((ach) => {
        const card = document.createElement('div');
        card.className = 'ach-item-card';
        card.innerHTML = `
          <div class="card-header-row">
            <strong>${ach.title}</strong>
            <span class="pill-label">達成日: ${ach.completedDate || ''}</span>
          </div>
          <p class="card-subtext">${ach.message || ''}</p>
        `;
        compContainer.appendChild(card);
      });
    }
  }

  function initModals() {
    // アイコンピッカー初期化
    const picker = document.getElementById('icon-picker-grid');
    picker.innerHTML = '';
    IconLibrary.getPickableKeys().forEach((key, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `icon-pick-btn ${idx === 0 ? 'selected' : ''}`;
      btn.innerHTML = IconLibrary.get(key);
      btn.addEventListener('click', () => {
        picker.querySelectorAll('.icon-pick-btn').forEach((b) => b.classList.remove('selected'));
        btn.classList.add('selected');
        selectedIconKey = key;
      });
      picker.appendChild(btn);
    });

    // 行動アイコン保存
    document.getElementById('btn-save-action-icon').addEventListener('click', () => {
      const nameInput = document.getElementById('new-action-name');
      const name = nameInput.value.trim();
      if (!name) {
        alert('行動の名前を入力してください。');
        return;
      }
      const db = StorageManager.getDB();
      db.actions.push({
        id: `act_${Date.now()}`,
        name,
        icon: selectedIconKey
      });
      StorageManager.save();
      nameInput.value = '';
      AppController.closeAllModals();
      renderHomeWidgets();
      SpreadController.renderRightAchievements();
    });

    // アチーブメント作成モーダルを開く
    document.getElementById('btn-new-achievement').addEventListener('click', () => {
      const db = StorageManager.getDB();
      const select = document.getElementById('ach-action-select');
      select.innerHTML = '';
      db.actions.forEach((act) => {
        const opt = document.createElement('option');
        opt.value = act.id;
        opt.textContent = act.name;
        select.appendChild(opt);
      });
      AppController.openModal('modal-achievement');
    });

    // アチーブメント保存
    document.getElementById('btn-save-achievement').addEventListener('click', () => {
      const title = document.getElementById('ach-title').value.trim();
      const actionId = document.getElementById('ach-action-select').value;
      const type = document.getElementById('ach-type').value;
      const target = parseInt(document.getElementById('ach-target').value, 10) || 1;
      const message = document.getElementById('ach-message').value.trim();

      if (!title) {
        alert('目標タイトルを入力してください。');
        return;
      }

      const db = StorageManager.getDB();
      db.achievements.push({
        id: `ach_${Date.now()}`,
        title,
        actionId,
        type,
        target,
        message: message || '目標達成おめでとうございます！',
        completed: false,
        completedDate: null
      });
      StorageManager.save();
      document.getElementById('ach-title').value = '';
      document.getElementById('ach-message').value = '';
      AppController.closeAllModals();
      renderAchievementsView();
      renderHomeWidgets();
      SpreadController.renderRightAchievements();
    });
  }

  return {
    toggleActionOnDate,
    renderHomeWidgets,
    renderAchievementsView,
    initModals
  };
})();