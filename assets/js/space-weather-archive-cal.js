(function () {
  'use strict';

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function toUtcDateKey(dateObj) {
    return `${dateObj.getUTCFullYear()}-${pad2(dateObj.getUTCMonth() + 1)}-${pad2(dateObj.getUTCDate())}`;
  }

  function renderMonthCalendar({
    container,
    year,
    monthIndex,
    selectedDate,
    onSelectDate
  }) {
    if (!container) return;
    const firstDay = new Date(Date.UTC(year, monthIndex, 1));
    const daysInMonth = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
    const startWeekday = firstDay.getUTCDay();

    const monthName = firstDay.toLocaleString('en-US', { month: 'long', timeZone: 'UTC' });
    const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

    let html = `<div class="sw-cal-header"><strong>${monthName} ${year} (UTC)</strong></div>`;
    html += '<div class="sw-cal-grid">';
    for (const wd of weekdays) {
      html += `<div class="sw-cal-wd">${wd}</div>`;
    }
    for (let i = 0; i < startWeekday; i++) {
      html += '<div class="sw-cal-empty"></div>';
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const dateKey = `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;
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
