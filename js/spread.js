/* =========================================================
   spread.js : 見開き1日ページ（時間軸自動配置・Water・ToDo・日記・めくり演出）
   ========================================================= */
const SpreadController = (() => {
  let currentSpreadDate = StorageManager.getTodayStr();

  function parseDateObj(dateStr) {
    const [y, m, d] = dateStr.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function formatDateStr(dateObj) {
    return `${dateObj.getFullYear()}-${String(dateObj.getMonth() + 1).padStart(2, '0')}-${String(dateObj.getDate()).padStart(2, '0')}`;
  }

  // ページめくり演出付き日付移動
  function turnPage(offsetDays) {
    const spreadEl = document.getElementById('book-spread-container');
    spreadEl.classList.remove('turning-next', 'turning-prev');
    void spreadEl.offsetWidth; // reflow
    spreadEl.classList.add(offsetDays > 0 ? 'turning-next' : 'turning-prev');

    const d = parseDateObj(currentSpreadDate);
    d.setDate(d.getDate() + offsetDays);
    currentSpreadDate = formatDateStr(d);
    renderSpread();
  }

  function openDate(dateStr) {
    currentSpreadDate = dateStr;
    renderSpread();
  }

  function markSaved() {
    StorageManager.save();
    const ind = document.getElementById('spread-save-indicator');
    ind.textContent = '保存しました';
    setTimeout(() => {
      ind.textContent = '自動保存済み';
    }, 1200);
  }

  // 0:00〜24:00 時間軸の描画とブロック自動配置
  function renderTimeline(pageData) {
    const container = document.getElementById('daily-timeline');
    container.innerHTML = '';

    // 24時間分の背景グリッド（1時間 = 18px、計432px）
    for (let h = 0; h < 24; h++) {
      const row = document.createElement('div');
      row.className = 'timeline-hour-row';
      row.innerHTML = `
        <span class="timeline-hour-label">${h}:00</span>
        <div class="timeline-lane-guide"></div>
        <div class="timeline-lane-guide"></div>
      `;
      container.appendChild(row);
    }

    // 登録された時間ブロックを自動計算して配置
    (pageData.timeBlocks || []).forEach((tb) => {
      const [sh, sm] = tb.start.split(':').map(Number);
      const [eh, em] = tb.end.split(':').map(Number);
      const startMin = sh * 60 + sm;
      const endMin = Math.max(startMin + 30, eh * 60 + em);

      const topPx = (startMin / 60) * 18;
      const heightPx = Math.max(20, ((endMin - startMin) / 60) * 18);

      const block = document.createElement('div');
      block.className = `timeline-event-block ${tb.lane === 'actual' ? 'lane-actual' : 'lane-plan'}`;
      block.style.top = `${topPx}px`;
      block.style.height = `${heightPx}px`;
      block.title = 'クリックで削除';

      block.innerHTML = `
        <span><strong>${tb.start}</strong> ${tb.title}</span>
        ${heightPx >= 34 ? '<div class="timeline-arrow-line"></div>' : ''}
      `;

      block.addEventListener('click', () => {
        if (confirm(`「${tb.title}」を時間軸から削除しますか？`)) {
          pageData.timeBlocks = pageData.timeBlocks.filter((item) => item.id !== tb.id);
          markSaved();
          renderTimeline(pageData);
        }
      });

      container.appendChild(block);
    });
  }

  // ToDoリスト描画
  function renderDailyTodos(pageData) {
    const list = document.getElementById('daily-todo-list');
    list.innerHTML = '';

    (pageData.todos || []).forEach((todo) => {
      const item = document.createElement('div');
      item.className = `daily-todo-item ${todo.done ? 'done' : ''}`;
      item.innerHTML = `
        <input type="checkbox" ${todo.done ? 'checked' : ''}>
        <span class="flex-1">${todo.text}</span>
        <button type="button" class="btn-ghost-sm">×</button>
      `;

      item.querySelector('input').addEventListener('change', (e) => {
        todo.done = e.target.checked;
        markSaved();
        renderDailyTodos(pageData);
      });

      item.querySelector('button').addEventListener('click', () => {
        pageData.todos = pageData.todos.filter((t) => t.id !== todo.id);
        markSaved();
        renderDailyTodos(pageData);
      });

      list.appendChild(item);
    });
  }

  // Water（しずく8個タップ）描画
  function renderWaterDrops(pageData) {
    const row = document.getElementById('water-drops-row');
    row.innerHTML = '';
    const count = pageData.water || 0;
    document.getElementById('water-count-text').textContent = `${count} / 8`;

    for (let i = 1; i <= 8; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `water-drop-btn ${i <= count ? 'filled' : ''}`;
      btn.innerHTML = IconLibrary.get('drop');
      btn.addEventListener('click', () => {
        pageData.water = pageData.water === i ? i - 1 : i;
        markSaved();
        renderWaterDrops(pageData);
      });
      row.appendChild(btn);
    }
  }

  // 右上：その日の行動アイコン＆アチーブメント進捗
  function renderRightAchievements() {
    const db = StorageManager.getDB();
    const dayLogs = db.actionLogs[currentSpreadDate] || [];

    const bar = document.getElementById('spread-action-bar');
    bar.innerHTML = '';
    db.actions.forEach((act) => {
      const active = dayLogs.includes(act.id);
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `mini-action-chip ${active ? 'active' : ''}`;
      chip.innerHTML = `${IconLibrary.get(act.icon)}<span>${act.name}</span>`;
      chip.addEventListener('click', () => {
        AchievementSystem.toggleActionOnDate(currentSpreadDate, act.id);
        renderRightAchievements();
        AchievementSystem.renderHomeWidgets();
      });
      bar.appendChild(chip);
    });

    const progBox = document.getElementById('spread-achievement-progress');
    progBox.innerHTML = '';
    db.achievements.filter((a) => !a.completed).slice(0, 2).forEach((ach) => {
      const action = db.actions.find((x) => x.id === ach.actionId);
      const total = Object.values(db.actionLogs).filter((arr) => arr.includes(ach.actionId)).length;
      const pct = Math.min(100, Math.round((total / ach.target) * 100));
      const row = document.createElement('div');
      row.className = 'ach-progress-row';
      row.innerHTML = `
        <div class="ach-progress-top">
          <span>${ach.title} (${action ? action.name : ''})</span>
          <span>${pct}%</span>
        </div>
        <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
      `;
      progBox.appendChild(row);
    });
  }

  // 見開き全体を描画
  function renderSpread() {
    const pageData = StorageManager.getDailyPage(currentSpreadDate);
    const dateObj = parseDateObj(currentSpreadDate);
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    const dayOfWeek = dateObj.getDay();

    document.getElementById('spread-date-display').textContent = `${y} / ${m} / ${d}`;
    document.getElementById('diary-date-stamp').textContent = `DATE: ${m}月 ${d}日`;

    // 曜日ハイライト
    document.querySelectorAll('#spread-weekday-strip span').forEach((sp) => {
      sp.classList.toggle('today-w', Number(sp.dataset.w) === dayOfWeek);
    });

    // 各入力欄へ値を反映
    document.getElementById('daily-important-1').value = pageData.important1 || '';
    document.getElementById('daily-important-2').value = pageData.important2 || '';
    document.getElementById('daily-health').value = pageData.health || '良好';
    document.getElementById('daily-meal-note').value = pageData.mealNote || '';
    document.getElementById('daily-note-1').value = pageData.note1 || '';
    document.getElementById('daily-note-2').value = pageData.note2 || '';
    document.getElementById('daily-note-3').value = pageData.note3 || '';
    document.getElementById('daily-diary-text').value = pageData.diary || '';

    renderTimeline(pageData);
    renderDailyTodos(pageData);
    renderWaterDrops(pageData);
    renderRightAchievements();
  }

  // 目次モーダルを開く
  function openTOCModal() {
    const db = StorageManager.getDB();
    const list = document.getElementById('toc-entries-list');
    list.innerHTML = '';
    document.getElementById('toc-date-picker').value = currentSpreadDate;

    const dates = Object.keys(db.dailyPages).sort((a, b) => b.localeCompare(a));
    if (dates.length === 0) {
      list.innerHTML = '<p class="card-subtext">まだ記録されたページはありません。</p>';
    } else {
      dates.forEach((dt) => {
        const p = db.dailyPages[dt];
        const preview = (p.diary || p.important1 || '記録あり').slice(0, 34);
        const item = document.createElement('div');
        item.className = 'toc-entry';
        item.innerHTML = `<strong>${dt}</strong><span>${preview}</span>`;
        item.addEventListener('click', () => {
          openDate(dt);
          AppController.closeAllModals();
        });
        list.appendChild(item);
      });
    }

    AppController.openModal('modal-toc');
  }

  function init() {
    document.getElementById('btn-prev-day').addEventListener('click', () => turnPage(-1));
    document.getElementById('btn-next-day').addEventListener('click', () => turnPage(1));
    document.getElementById('btn-today-spread').addEventListener('click', () => {
      openDate(StorageManager.getTodayStr());
    });

    // モバイル用左右ページ切替
    document.querySelectorAll('.mobile-side-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.mobile-side-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const side = btn.dataset.side;
        document.getElementById('spread-left-page').classList.toggle('active-side', side === 'left');
        document.getElementById('spread-right-page').classList.toggle('active-side', side === 'right');
      });
    });

    // 自動保存リスナー
    const fieldMap = [
      ['daily-important-1', 'important1'],
      ['daily-important-2', 'important2'],
      ['daily-health', 'health'],
      ['daily-meal-note', 'mealNote'],
      ['daily-note-1', 'note1'],
      ['daily-note-2', 'note2'],
      ['daily-note-3', 'note3'],
      ['daily-diary-text', 'diary']
    ];
    fieldMap.forEach(([elId, key]) => {
      document.getElementById(elId).addEventListener('input', (e) => {
        const pageData = StorageManager.getDailyPage(currentSpreadDate);
        pageData[key] = e.target.value;
        markSaved();
      });
    });

    // 時間軸ブロック追加
    document.getElementById('btn-add-timeblock').addEventListener('click', () => {
      AppController.openModal('modal-timeblock');
    });
    document.getElementById('btn-save-timeblock').addEventListener('click', () => {
      const start = document.getElementById('tb-start').value;
      const end = document.getElementById('tb-end').value;
      const lane = document.getElementById('tb-lane').value;
      const title = document.getElementById('tb-title').value.trim();
      if (!title) {
        alert('内容を入力してください。');
        return;
      }
      const pageData = StorageManager.getDailyPage(currentSpreadDate);
      pageData.timeBlocks.push({ id: Date.now(), start, end, lane, title });
      document.getElementById('tb-title').value = '';
      markSaved();
      AppController.closeAllModals();
      renderTimeline(pageData);
    });

    // ToDo追加
    document.getElementById('btn-add-daily-todo').addEventListener('click', () => {
      const text = prompt('ToDo項目を入力してください：');
      if (!text || !text.trim()) return;
      const pageData = StorageManager.getDailyPage(currentSpreadDate);
      pageData.todos.push({ id: Date.now(), text: text.trim(), done: false });
      markSaved();
      renderDailyTodos(pageData);
    });

    // 目次モーダル
    document.getElementById('btn-open-toc').addEventListener('click', openTOCModal);
    document.getElementById('btn-toc-jump').addEventListener('click', () => {
      const val = document.getElementById('toc-date-picker').value;
      if (val) {
        openDate(val);
        AppController.closeAllModals();
      }
    });
  }

  return { init, renderSpread, openDate, renderRightAchievements };
})();