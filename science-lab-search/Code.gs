/**
 * 과학실 교구 위치 검색 (Google Apps Script 웹 앱)
 *
 * - 스프레드시트의 "시트(탭) 이름"을 과학실 이름으로 사용합니다.
 *   (시트 안에 '과학실' 열이 있으면 그 값을 우선 사용)
 * - 각 시트의 머리글(제목 행)에서 아래 키워드로 열을 자동으로 찾습니다.
 *   필요하면 아래 COLUMN_KEYWORDS 를 학교 양식에 맞게 고치세요.
 */

// 검색에서 제외할 시트 이름 (예: '안내', '양식')
const EXCLUDE_SHEETS = ['안내', '양식', '설정'];

// 열 이름 자동 인식 키워드 (앞쪽에 있는 단어일수록 우선)
const COLUMN_KEYWORDS = {
  name:     ['교구명', '물품명', '기자재명', '품명', '품목', '교구', '물품', '이름', '명칭'],
  location: ['칸', '보관위치', '보관 위치', '위치', '보관장소', '장소', '번호', '선반'],
  qty:      ['수량', '개수', '보유량', '보유'],
  room:     ['과학실', '실험실', '실명'],
};

/** 웹 앱 진입점 */
function doGet() {
  return HtmlService.createTemplateFromFile('Index')
    .evaluate()
    .setTitle('과학실 교구 찾기')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/** 모든 시트의 교구 목록을 읽어 하나의 배열로 돌려줍니다. */
function getAllItems() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const items = [];
  const rooms = [];

  ss.getSheets().forEach(sheet => {
    const sheetName = sheet.getName();
    if (sheet.isSheetHidden() || EXCLUDE_SHEETS.indexOf(sheetName) !== -1) return;

    const values = sheet.getDataRange().getDisplayValues();
    if (values.length < 2) return;

    const header = findHeader_(values);
    if (!header) return; // 교구명 열을 못 찾은 시트는 건너뜀

    const { rowIndex, cols } = header;
    const headerRow = values[rowIndex].map(h => String(h).trim());
    let lastLocation = '';
    let lastRoom = '';
    let added = 0;

    for (let r = rowIndex + 1; r < values.length; r++) {
      const row = values[r];
      const name = String(row[cols.name] || '').trim();

      // 병합된 칸 번호/과학실 셀은 비어 보이므로 위의 값을 이어받음
      if (cols.location !== -1 && String(row[cols.location]).trim()) lastLocation = String(row[cols.location]).trim();
      if (cols.room !== -1 && String(row[cols.room]).trim()) lastRoom = String(row[cols.room]).trim();

      if (!name) continue;

      // 나머지 열(비고, 규격 등)은 '기타 정보'로 함께 표시
      const extra = [];
      row.forEach((v, c) => {
        if (c === cols.name || c === cols.location || c === cols.qty || c === cols.room) return;
        const val = String(v).trim();
        const key = headerRow[c];
        if (val && key) extra.push(key + ': ' + val);
      });

      items.push({
        name: name,
        room: (cols.room !== -1 && lastRoom) ? lastRoom : sheetName,
        location: cols.location !== -1 ? lastLocation : '',
        qty: cols.qty !== -1 ? String(row[cols.qty]).trim() : '',
        extra: extra.join(' · '),
        sheet: sheetName,
        row: r + 1,
      });
      added++;
    }
    if (added) rooms.push(sheetName);
  });

  return {
    items: items,
    rooms: rooms,
    url: ss.getUrl(),
    updated: Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'Asia/Seoul', 'yyyy-MM-dd HH:mm'),
  };
}

/**
 * 위쪽 10행 안에서 머리글 행을 찾습니다.
 * '교구명' 열과 함께 '칸/위치' 또는 '수량' 열이 있는 행을 우선으로 하고,
 * 없으면 '교구명' 열만 있는 첫 행을 씁니다. (맨 위 제목 행 오인 방지)
 */
function findHeader_(values) {
  const limit = Math.min(10, values.length);
  let fallback = null;
  for (let r = 0; r < limit; r++) {
    const row = values[r].map(v => String(v).replace(/\s/g, ''));
    const nameCol = matchColumn_(row, COLUMN_KEYWORDS.name, []);
    if (nameCol === -1) continue;
    const used = [nameCol];
    const room = matchColumn_(row, COLUMN_KEYWORDS.room, used); if (room !== -1) used.push(room);
    const qty = matchColumn_(row, COLUMN_KEYWORDS.qty, used); if (qty !== -1) used.push(qty);
    const location = matchColumn_(row, COLUMN_KEYWORDS.location, used);
    const result = { rowIndex: r, cols: { name: nameCol, location: location, qty: qty, room: room } };
    if (location !== -1 || qty !== -1) return result;
    if (!fallback) fallback = result;
  }
  return fallback;
}

function matchColumn_(row, keywords, used) {
  for (const kw of keywords) {
    const k = kw.replace(/\s/g, '');
    // 정확히 같은 제목 우선, 그다음 포함
    let idx = row.findIndex((h, i) => used.indexOf(i) === -1 && h === k);
    if (idx === -1) idx = row.findIndex((h, i) => used.indexOf(i) === -1 && h && h.indexOf(k) !== -1);
    if (idx !== -1) return idx;
  }
  return -1;
}

/** 스프레드시트 상단 메뉴에 '교구 검색' 추가 */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('🔍 교구 검색')
    .addItem('검색창 열기', 'showSidebar')
    .addToUi();
}

function showSidebar() {
  const html = HtmlService.createTemplateFromFile('Index').evaluate().setTitle('과학실 교구 찾기');
  SpreadsheetApp.getUi().showSidebar(html);
}
