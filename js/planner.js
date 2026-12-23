/* =========================================================
   planner.js : 月間カレンダー・予定管理・カウントダウン・お小遣い帳
   ========================================================= */
const PlannerModules = (() => {
  let currentCalDate = new Date();
  let currentFinDate = new Date();

  const MONTH_NAMES = [
    'JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE',
    'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'
  ];

  function getTypeLabel(type) {
    const map = {
      schedule: '予定',
      task: '提出・締切',
      birthday: '誕生日',
      period: '体調周期'
    };
    return map[type] || '予定';
  }

  // カウントダウン計算と描画
  function renderCountdown() {
    const db = StorageManager.getDB();
    const todayStr = StorageManager.getTodayStr();
    const titleEl = document.querySelector('#countdown-display .countdown-title');
    const daysEl = document.getElementById('cd-days');
    const dateEl = document.getElementById('cd-date');

    // 選択された予定、なければ直近の未来の予定を取得
    let target = db.schedules.find((s) => s.id === db.settings.countdownScheduleId && s.startDate >= todayStr);
    if (!target) {
      const future = db.schedules
        .filter((s) => s.startDate >= todayStr && (db.settings.enablePeriod || s.type !== 'period'))
        .sort((a, b) => a.startDate.localeCompare(b.startDate));
      target = future[0];
    }

    if (!target) {
      titleEl.textContent = '次の大切な予定';
      daysEl.textContent = '--';
      dateEl.textContent = 'カレンダーから予定を追加・選択できます';
      return;
    }

    const [ty, tm, td] = todayStr.split('-').map(Number);
    const [sy, sm, sd] = target.startDate.split('-').map(Number);
    const diffMs = new Date(sy, sm - 1, sd) - new Date(ty, tm - 1, td);
    const diffDays = Math.max(0, Math.round(diffMs / (1000 * 60 * 60 * 24)));

    titleEl.textContent = target.title;
    daysEl.textContent = diffDays;
    dateEl.textContent = `${target.startDate} (${getTypeLabel(target.type)})`;
  }

  // 月間カレンダー描画
  function renderCalendar() {
    const db = StorageManager.getDB();
    const year = currentCalDate.getFullYear();
    const month = currentCalDate.getMonth();
    const todayStr = StorageManager.getTodayStr();

    document.getElementById('cal-month-label').textContent = `${year} ${MONTH_NAMES[month]}`;

    // 右端の月別インデックスのアクティブ表示同期
    document.querySelectorAll('.month-tab').forEach((tab) => {
      tab.classList.toggle('active', Number(tab.dataset.month) === month);
    });

    const grid = document.getElementById('calendar-days-grid');
    grid.innerHTML = '';

    // 月曜始まりで最初の曜日を計算 (0:月 〜 6:日)
    const firstDayRaw = new Date(year, month, 1).getDay();
    const startOffset = (firstDayRaw + 6) % 7;
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    for (let i = 0; i < startOffset; i++) {
      const empty = document.createElement('div');
      empty.className = 'cal-cell empty';
      grid.appendChild(empty);
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      const cell = document.createElement('div');
      cell.className = `cal-cell ${dateStr === todayStr ? 'today' : ''}`;

      const hasRecord = Boolean(
        db.dailyPages[dateStr] &&
        (db.dailyPages[dateStr].diary ||
         db.dailyPages[dateStr].important1 ||
         (db.dailyPages[dateStr].timeBlocks && db.dailyPages[dateStr].timeBlocks.length > 0))
      );

      const daySchedules = db.schedules.filter((s) => {
        if (!db.settings.enablePeriod && s.type === 'period') return false;
        const end = s.endDate || s.startDate;
        return dateStr >= s.startDate && dateStr <= end;
      });

      let tagsHtml = '';
      daySchedules.slice(0, 2).forEach((s) => {
        tagsHtml += `<span class="cal-tag">${s.title}</span>`;
      });

      cell.innerHTML = `
        <div class="cal-day-num">
          <span>${day}</span>
          ${hasRecord ? '<span class="cal-tag">記録済</span>' : ''}
        </div>
        <div class="cal-dot-row">${tagsHtml}</div>
      `;

      // 日付タップでその日の見開きページへ直接移動
      cell.addEventListener('click', () => {
        SpreadController.openDate(dateStr);
        AppController.switchView('spread');
      });

      grid.appendChild(cell);
    }

    renderScheduleSidebar();
  }

  function renderScheduleSidebar() {
    const db = StorageManager.getDB();
    const list = document.getElementById('monthly-schedule-list');
    list.innerHTML = '';

    const periodFilter = document.getElementById('filter-period-wrap');
    periodFilter.classList.toggle('hidden', !db.settings.enablePeriod);

    const checkedTypes = Array.from(document.querySelectorAll('.sch-filter:checked')).map((el) => el.value);
    const todayStr = StorageManager.getTodayStr();

    const items = db.schedules
      .filter((s) => {
        if (!db.settings.enablePeriod && s.type === 'period') return false;
        if (!checkedTypes.includes(s.type)) return false;
        return (s.endDate || s.startDate) >= todayStr;
      })
      .sort((a, b) => a.startDate.localeCompare(b.startDate));

    if (items.length === 0) {
      list.innerHTML = '<p class="card-subtext">該当する予定はありません。</p>';
      return;
    }

    items.forEach((s) => {
      const card = document.createElement('div');
      card.className = 'schedule-item-card';
      const range = s.endDate && s.endDate !== s.startDate ? ` - ${s.endDate}` : '';
      card.innerHTML = `
        <div>
          <strong>[${getTypeLabel(s.type)}] ${s.title}</strong><br>
          <small class="card-subtext">${s.startDate}${range}</small>
        </div>
        <div>
          <button type="button" class="btn-tiny" data-pin="${s.id}">目標</button>
          <button type="button" class="btn-ghost-sm" data-del="${s.id}">削除</button>
        </div>
      `;

      card.querySelector('[data-pin]').addEventListener('click', () => {
        db.settings.countdownScheduleId = s.id;
        StorageManager.save();
        renderCountdown();
        alert(`「${s.title}」をホームのカウントダウンに設定しました。`);
      });

      card.querySelector('[data-del]').addEventListener('click', () => {
        db.schedules = db.schedules.filter((x) => x.id !== s.id);
        if (db.settings.countdownScheduleId === s.id) {
          db.settings.countdownScheduleId = null;
        }
        StorageManager.save();
        renderCalendar();
        renderCountdown();
      });

      list.appendChild(card);
    });
  }

  // お小遣い帳・収支管理描画
  function renderFinances() {
    const db = StorageManager.getDB();
    const year = currentFinDate.getFullYear();
    const monthIdx = currentFinDate.getMonth();
    const monthStr = `${year}-${String(monthIdx + 1).padStart(2, '0')}`;

    document.getElementById('fin-month-title').textContent = `MONTHLY BUDGET | ${year}.${String(monthIdx + 1).padStart(2, '0')}`;

    const incList = document.getElementById('fin-income-list');
    const expList = document.getElementById('fin-expense-list');
    incList.innerHTML = '';
    expList.innerHTML = '';

    const entries = db.wallet
      .filter((w) => w.date && w.date.startsWith(monthStr))
      .sort((a, b) => a.date.localeCompare(b.date));

    let totalInc = 0;
    let totalExp = 0;

    entries.forEach((w) => {
      const row = document.createElement('div');
      row.className = 'ledger-row';
      row.innerHTML = `
        <span>${w.date.slice(5)} ${w.category}</span>
        <span>
          <strong>${w.amount.toLocaleString()} 円</strong>
          <button type="button" class="btn-ghost-sm">×</button>
        </span>
      `;
      row.querySelector('button').addEventListener('click', () => {
        db.wallet = db.wallet.filter((item) => item.id !== w.id);
        StorageManager.save();
        renderFinances();
      });

      if (w.type === 'income') {
        totalInc += w.amount;
        incList.appendChild(row);
      } else {
        totalExp += w.amount;
        expList.appendChild(row);
      }
    });

    document.getElementById('fin-total-income').textContent = totalInc.toLocaleString();
    document.getElementById('fin-total-expense').textContent = totalExp.toLocaleString();
    document.getElementById('fin-balance').textContent = `${(totalInc - totalExp).toLocaleString()} 円`;

    renderYearChart(year);
  }

  function renderYearChart(year) {
    const db = StorageManager.getDB();
    const container = document.getElementById('fin-year-chart');
    container.innerHTML = '';

    const stats = Array.from({ length: 12 }, (_, i) => {
      const prefix = `${year}-${String(i + 1).padStart(2, '0')}`;
      const list = db.wallet.filter((w) => w.date && w.date.startsWith(prefix));
      const inc = list.filter((w) => w.type === 'income').reduce((s, w) => s + w.amount, 0);
      const exp = list.filter((w) => w.type === 'expense').reduce((s, w) => s + w.amount, 0);
      return { inc, exp };
    });

    const maxVal = Math.max(1, ...stats.map((s) => Math.max(s.inc, s.exp)));

    stats.forEach((s, idx) => {
      const col = document.createElement('div');
      col.className = 'chart-month-col';
      const incH = s.inc > 0 ? Math.max(4, Math.round((s.inc / maxVal) * 80)) : 0;
      const expH = s.exp > 0 ? Math.max(4, Math.round((s.exp / maxVal) * 80)) : 0;
      col.innerHTML = `
        <div class="chart-bars">
          <div class="bar-inc" style="height:${incH}px" title="${idx + 1}月 収入: ${s.inc.toLocaleString()}円"></div>
          <div class="bar-exp" style="height:${expH}px" title="${idx + 1}月 支出: ${s.exp.toLocaleString()}円"></div>
        </div>
        <span class="chart-m-label">${idx + 1}</span>
      `;
      container.appendChild(col);
    });
  }

  function setMonthFromTab(monthIdx) {
    currentCalDate.setMonth(monthIdx);
    currentFinDate.setMonth(monthIdx);
    renderCalendar();
    renderFinances();
  }

  function init() {
    // カレンダー前月・次月
    document.getElementById('cal-prev-month').addEventListener('click', () => {
      currentCalDate.setMonth(currentCalDate.getMonth() - 1);
      renderCalendar();
    });
    document.getElementById('cal-next-month').addEventListener('click', () => {
      currentCalDate.setMonth(currentCalDate.getMonth() + 1);
      renderCalendar();
    });

    // フィルター切替
    document.querySelectorAll('.sch-filter').forEach((chk) => {
      chk.addEventListener('change', renderScheduleSidebar);
    });

    // 予定追加モーダル
    document.getElementById('btn-open-schedule-modal').addEventListener('click', () => {
      const db = StorageManager.getDB();
      document.getElementById('opt-sch-period').classList.toggle('hidden', !db.settings.enablePeriod);
      const today = StorageManager.getTodayStr();
      document.getElementById('sch-start').value = today;
      document.getElementById('sch-end').value = today;
      AppController.openModal('modal-schedule');
    });

    document.getElementById('sch-type').addEventListener('change', (e) => {
      const type = e.target.value;
      document.getElementById('sch-title-wrap').classList.toggle('hidden', type === 'period');
      document.getElementById('sch-end-wrap').classList.toggle('hidden', type === 'birthday');
    });

    document.getElementById('btn-save-schedule').addEventListener('click', () => {
      const type = document.getElementById('sch-type').value;
      const titleInput = document.getElementById('sch-title').value.trim();
      const title = type === 'period' ? '体調周期' : titleInput;
      const startDate = document.getElementById('sch-start').value;
      const endDate = type === 'birthday' ? startDate : (document.getElementById('sch-end').value || startDate);

      if (!title || !startDate) {
        alert('タイトルと日付を入力してください。');
        return;
      }

      const db = StorageManager.getDB();
      db.schedules.push({ id: Date.now(), type, title, startDate, endDate });
      StorageManager.save();
      document.getElementById('sch-title').value = '';
      AppController.closeAllModals();
      renderCalendar();
      renderCountdown();
    });

    // 収支モーダル
    document.getElementById('fin-prev-month').addEventListener('click', () => {
      currentFinDate.setMonth(currentFinDate.getMonth() - 1);
      renderFinances();
    });
    document.getElementById('fin-next-month').addEventListener('click', () => {
      currentFinDate.setMonth(currentFinDate.getMonth() + 1);
      renderFinances();
    });

    document.getElementById('btn-open-wallet-modal').addEventListener('click', () => {
      document.getElementById('wal-date').value = StorageManager.getTodayStr();
      AppController.openModal('modal-wallet');
    });

    document.getElementById('btn-save-wallet').addEventListener('click', () => {
      const type = document.getElementById('wal-type').value;
      const date = document.getElementById('wal-date').value || StorageManager.getTodayStr();
      const category = document.getElementById('wal-category').value.trim() || 'その他';
      const amount = parseInt(document.getElementById('wal-amount').value, 10);

      if (isNaN(amount) || amount <= 0) {
        alert('正しい金額を入力してください。');
        return;
      }

      const db = StorageManager.getDB();
      db.wallet.push({ id: Date.now(), type, date, category, amount });
      StorageManager.save();
      document.getElementById('wal-category').value = '';
      document.getElementById('wal-amount').value = '';
      AppController.closeAllModals();
      renderFinances();
    });
  }

  return { init, renderCalendar, renderCountdown, renderFinances, setMonthFromTab };
})();