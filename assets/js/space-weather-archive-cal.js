(function () {
  'use strict';

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function toUtcDateKey(dateObj) {
    return `${dateObj.getUTCFullYear()}-${pad2(dateObj.getUTCMonth() + 1)}-${pad2(dateObj.getUTCDate())}`;
  }

  function clampYearMonth(year, monthIndex) {
    let y = year;
    let m = monthIndex;
    while (m < 0) {
      m += 12;
      y -= 1;
    }
    while (m > 11) {
      m -= 12;
      y += 1;
    }
    if (y < 2025) return { year: 2025, monthIndex: 0 };
    if (y > 2028) return { year: 2028, monthIndex: 11 };
    return { year: y, monthIndex: m };
  }

  function renderMonthCalendar({
    container,
    year,
    monthIndex,
    selectedDate,
    onSelectDate,
    onChangeMonth
  }) {
    if (!container) return;
    const clamped = clampYearMonth(year, monthIndex);
    const activeYear = clamped.year;
    const activeMonth = clamped.monthIndex;

    const firstDay = new Date(Date.UTC(activeYear, activeMonth, 1));
    const daysInMonth = new Date(Date.UTC(activeYear, activeMonth + 1, 0)).getUTCDate();
    const startWeekday = firstDay.getUTCDay();

    const monthName = firstDay.toLocaleString('en-US', { month: 'long', timeZone: 'UTC' });
    const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    const canPrev = !(activeYear === 2025 && activeMonth === 0);
    const canNext = !(activeYear === 2028 && activeMonth === 11);

    let html = `<div class="sw-cal-nav">
      <button type="button" class="sw-cal-prev" ${canPrev ? '' : 'disabled'}>Prev Month</button>
      <strong>${monthName} ${activeYear} (UTC)</strong>
      <button type="button" class="sw-cal-next" ${canNext ? '' : 'disabled'}>Next Month</button>
    </div>`;
    html += '<div class="sw-cal-grid">';
    for (const wd of weekdays) {
      html += `<div class="sw-cal-wd">${wd}</div>`;
    }
    for (let i = 0; i < startWeekday; i++) {
      html += '<div class="sw-cal-empty"></div>';
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const dateKey = `${activeYear}-${pad2(activeMonth + 1)}-${pad2(day)}`;
      const isSelected = dateKey === selectedDate;
      const hasReport = Boolean(
        window.StardustSpaceWeatherReports &&
        typeof window.StardustSpaceWeatherReports.getReportForDate === 'function' &&
        window.StardustSpaceWeatherReports.getReportForDate(dateKey)
      );
      html += `<button type="button" class="sw-cal-day${isSelected ? ' is-selected' : ''}${hasReport ? ' has-report' : ''}" data-date="${dateKey}">${day}${hasReport ? ' •' : ''}</button>`;
    }
    html += '</div>';
    container.innerHTML = html;

    const prevBtn = container.querySelector('.sw-cal-prev');
    if (prevBtn && typeof onChangeMonth === 'function') {
      prevBtn.addEventListener('click', () => onChangeMonth(activeYear, activeMonth - 1));
    }
    const nextBtn = container.querySelector('.sw-cal-next');
    if (nextBtn && typeof onChangeMonth === 'function') {
      nextBtn.addEventListener('click', () => onChangeMonth(activeYear, activeMonth + 1));
    }

    container.querySelectorAll('.sw-cal-day').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (typeof onSelectDate === 'function') {
          onSelectDate(btn.getAttribute('data-date'));
        }
      });
    });
  }

  window.StardustSpaceWeatherArchive = {
    toUtcDateKey,
    renderMonthCalendar
  };
})();
