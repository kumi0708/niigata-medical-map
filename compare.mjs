const categories = [
  ['all', 'すべての施設'], ['hospital', '病院'], ['clinic', '診療所'],
  ['dental', '歯科診療所'], ['pharmacy', '薬局'], ['maternity', '助産所'],
];
const integer = new Intl.NumberFormat('ja-JP');
const decimal = new Intl.NumberFormat('ja-JP', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const formatDate = value => value ? String(value).replace(/^([0-9]{4})-([0-9]{2})-([0-9]{2})$/, '$1/$2/$3') : '未設定';

export function municipalityRows(catalog, category = 'all') {
  const counts = new Map();
  for (const f of catalog.facilities ?? []) {
    if (category === 'all' || category === f.type) counts.set(f.city, (counts.get(f.city) ?? 0) + 1);
  }
  return (catalog.municipalities ?? []).map(m => {
    const n = Number(m.population);
    const population = Number.isFinite(n) && n > 0 ? n : null;
    const count = counts.get(m.name) ?? 0;
    return {name: m.name, population, count, rate: population ? count * 10000 / population : null};
  });
}

function el(tag, cls, str) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (str !== undefined) node.textContent = str;
  return node;
}

export function mountComparison(container, catalog, {openMunicipality} = {}) {
  const intro = el('header', 'compare-intro');
  intro.append(el('span', 'compare-kicker', '02 / MUNICIPAL SNAPSHOT'));
  intro.append(el('h2', '', '市町村を比較'));
  intro.append(el('p', 'compare-lede', '施設の数を、人口の規模も考慮して見比べます。グラフから市町村を選ぶと、その地域の施設を地図で探せます。'));

  const filters = el('div', 'compare-filters');
  const categoryLabel = el('label', 'compare-control');
  categoryLabel.append(el('span', '', '施設の種類'));
  const categoryInput = el('select', 'compare-select');
  const types = new Set((catalog.facilities ?? []).map(f => f.type));
  for (const [value, label] of categories) {
    if (value !== 'all' && !types.has(value)) continue;
    const option = el('option', '', label);
    option.value = value;
    categoryInput.append(option);
  }
  categoryLabel.append(categoryInput);
  const unitLabel = el('label', 'compare-control');
  unitLabel.append(el('span', '', '比較する指標'));
  const unitInput = el('select', 'compare-select');
  for (const [value, label] of [['rate', '人口1万人あたり'], ['count', '施設数']]) {
    const option = el('option', '', label);
    option.value = value;
    unitInput.append(option);
  }
  unitLabel.append(unitInput);
  filters.append(categoryLabel, unitLabel);

  const summary = el('div', 'compare-summary');
  summary.setAttribute('aria-live', 'polite');

  const chart = el('section', 'compare-chart');
  const chartHeading = el('h3', '', '市町村別の掲載施設');
  const unitText = el('p', 'compare-chart-note');
  const list = el('ol', 'compare-bars');
  chart.append(chartHeading, unitText, list);

  const caveat = el('aside', 'compare-caveat');
  caveat.append(el('h3', '', 'この数字で分かること・分からないこと'));
  caveat.append(el('p', '', '掲載施設の数です。人口1万人あたりの値は「掲載施設数 ÷ 人口 × 10,000」で、診療の質、受け入れ状況、交通事情、移動時間や市町村をまたぐ受診は表しません。人口が少ない自治体では1施設の増減で値が大きく変わります。'));
  caveat.append(el('p', 'compare-meta', `施設データ：${formatDate(catalog.medicalDate)} ／ 人口：${formatDate(catalog.populationDate)}`));
  container.classList.add('compare-panel');
  container.replaceChildren(intro, filters, summary, chart, caveat);

  function render() {
    const metric = unitInput.value;
    const inRate = metric === 'rate';
    const measure = row => row[metric];
    const rows = municipalityRows(catalog, categoryInput.value);
    const sorted = [...rows].sort((a, b) => (measure(b) ?? -1) - (measure(a) ?? -1) || a.name.localeCompare(b.name, 'ja'));
    const max = Math.max(1, ...sorted.map(row => measure(row) ?? 0));
    const total = rows.reduce((sum, row) => sum + row.count, 0);
    const population = rows.reduce((sum, row) => sum + (row.population ?? 0), 0);
    const overall = rows.length > 0 && rows.every(row => row.population) ? total * 10000 / population : null;
    const shibata = rows.find(row => row.name === '新発田市');
    const format = value => value === null ? '算出不可' : `${(inRate ? decimal : integer).format(value)}件`;
    const summaryRows = [
      ['新発田市', shibata ? format(measure(shibata)) : 'データなし'],
      ['県全体', format(inRate ? overall : total)],
      ['比較対象', `${integer.format(rows.length)}市町村`],
    ];
    summary.dataset.metric = metric;
    summary.replaceChildren(...summaryRows.map(([label, value]) => {
      const block = el('div', 'compare-stat');
      block.append(el('span', '', label), el('strong', '', value));
      return block;
    }));
    chart.dataset.metric = metric;
    unitText.textContent = inRate
      ? '人口1万人あたりの件数が多い順。棒の長さは表示中の最大値との比です。'
      : '掲載施設数が多い順。棒の長さは表示中の最大値との比です。';
    list.replaceChildren(...sorted.map(row => {
      const li = el('li', row.name === '新発田市' ? 'compare-picked' : '');
      const cell = el(typeof openMunicipality === 'function' ? 'button' : 'div', 'compare-row');
      if (cell.tagName === 'BUTTON') {
        cell.type = 'button';
        cell.setAttribute('aria-label', `${row.name}、${inRate ? '人口1万人あたり' : '施設数'} ${format(measure(row))}。地図で見る`);
        cell.addEventListener('click', () => openMunicipality(row.name, categoryInput.value));
      }
      const label = el('span', 'compare-city', row.name);
      const track = el('span', 'compare-track');
      track.setAttribute('aria-hidden', 'true');
      const fill = el('span', 'compare-fill');
      const value = measure(row);
      fill.style.width = `${100 * (value ?? 0) / max}%`;
      track.append(fill);
      const labelValue = el('span', 'compare-value', format(value));
      if (inRate) labelValue.title = `施設 ${integer.format(row.count)}件／人口 ${row.population === null ? '不明' : integer.format(row.population)}人`;
      cell.append(label, track, labelValue);
      li.append(cell);
      return li;
    }));
    if (!rows.length) unitText.textContent = '市町村のデータを取得できませんでした。';
  }

  categoryInput.addEventListener('change', render);
  unitInput.addEventListener('change', render);
  render();
}
