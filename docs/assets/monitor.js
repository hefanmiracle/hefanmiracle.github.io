(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const zh = document.documentElement.lang.startsWith('zh');
  const t = (en, cn) => zh ? cn : en;
  const {cities, index, areaAliases} = JSON.parse($('monitor-data').textContent);
  const compact = matchMedia('(max-width: 54rem)');
  const first = 2020;
  const areaLast = first + cities[0].areas.length - 1;
  const years = index.map((_, i) => first + i);
  const names = t(['Lower', 'Mid-low', 'Middle', 'Mid-high', 'Higher'], ['较低', '中低', '居中', '中高', '较高']);
  const name = c => zh ? c.name : c.en;
  const province = c => zh ? c.province : c.provinceEn;
  const cityList = [...cities].sort((a, b) => name(a).localeCompare(name(b), document.documentElement.lang));
  // Confirmed platform directory coverage only. This does not move or merge records.
  const crossBorder = {
    '210100': ['望花区'], '230100': ['肇东市'], '320100': ['句容'],
    '440100': ['南海', '顺德'], '440600': ['白云', '番禺'], '510100': ['天府新区']
  };
  const param = new URLSearchParams(location.search);
  let city = cities.find(c => c.id === param.get('city')) || cities.find(c => c.name === '昆明');
  let fixed = param.get('scale') !== 'peer';
  const available = y => years.includes(y);
  let year = available(+param.get('year')) ? +param.get('year') : areaLast;
  let other = available(+param.get('compare')) && +param.get('compare') !== year ? +param.get('compare') : null;
  let onRight = !!other && param.get('focus') === 'compare';
  const selectedYear = () => onRight ? other : year;
  const level = (c, y) => c[fixed ? 'fixed' : 'peer'][y - first];
  const band = (c, y) => names[level(c, y) - 1];
  const period = String;
  const el = (tag, cls, text) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  };
  const button = (text, fn, cls) => {
    const node = el('button', cls, text);
    node.type = 'button';
    node.addEventListener('click', fn);
    return node;
  };
  const press = (node, on) => node.setAttribute('aria-pressed', on);
  const dot = n => el('i', 'swatch b' + n);
  const toggleFocus = (node, id) => {
    if (node) $(id)?.focus({preventScroll: true});
  };

  function updateLinks() {
    const query = new URLSearchParams({city: city.id, year});
    if (!fixed) query.set('scale', 'peer');
    if (other) query.set('compare', other);
    if (onRight) query.set('focus', 'compare');
    const url = new URL(location.href);
    url.search = query;
    if (url.protocol !== 'file:') history.replaceState(null, '', url);
    document.querySelector('.langs a').search = query;
  }

  // A shared control acts on the active panel. A panel's own controls can change focus.
  function selectYear(y, second = onRight) {
    if (!available(y)) return;
    const previous = selectedYear();
    onRight = second;
    if (second) {
      if (y === year) year = other;
      other = y;
    } else {
      if (y === other) other = year;
      year = y;
    }
    if (y !== previous) $('area-search').value = '';
    render();
  }

  function renderTrend() {
    const chart = $('years');
    const low = Math.floor((Math.min(...index) - 6) / 5) * 5;
    const high = Math.ceil((Math.max(...index) + 4) / 5) * 5;
    const height = v => 100 * (high - v) / (high - low);
    const grid = [];
    for (let v = Math.ceil(low / 10) * 10; v <= high; v += 10) {
      const line = el('span', v === 100 ? 'tick reference' : 'tick', v);
      line.style.top = height(v) + '%';
      line.setAttribute('aria-hidden', 'true');
      grid.push(line);
    }
    const svg = tag => document.createElementNS('http://www.w3.org/2000/svg', tag);
    const plot = svg('svg');
    plot.setAttribute('aria-hidden', 'true');
    plot.setAttribute('viewBox', '0 0 1000 100');
    plot.setAttribute('preserveAspectRatio', 'none');
    const path = svg('polyline');
    path.setAttribute('points', index.map((v, i) => [(i + 0.5) * 1000 / index.length, height(v)].join(',')).join(' '));
    plot.append(path);
    const items = years.map((y, i) => {
      const node = button(null, () => {
        selectYear(y);
        $('year-' + y).focus({preventScroll: true});
      });
      node.id = 'year-' + y;
      press(node, y === selectedYear());
      node.style.setProperty('--pos', height(index[i]) / 100);
      const value = el('span', 'reading', index[i].toFixed(1));
      if (index[i] < index[i-1] && index[i] < index[i+1]) value.classList.add('valley');
      node.append(el('span', 'date', y), value);
      return node;
    });
    chart.replaceChildren(...grid, plot, ...items);
  }

  // Keep every point at the same location across years and both scales.
  const anchors = {
    北京: 'above', 上海: 'right', 广州: 'above', 成都: 'left', 昆明: 'left', 哈尔滨: 'left',
    兰州: 'left', 海口: 'left', 青岛: 'right'
  };
  // Give imprecise touches near a cluster the same choices as the city picker.
  function enableTouchPicking(canvas, y, second) {
    let touch = false;
    canvas.addEventListener('pointerdown', event => { touch = event.pointerType === 'touch'; });
    canvas.addEventListener('click', event => {
      if (!touch || !event.detail) return;
      const rect = canvas.getBoundingClientRect();
      const distance = c => Math.hypot(event.clientX - rect.left - c.x * rect.width / 1040,
                                       event.clientY - rect.top - c.y * rect.height / 800);
      const nearby = cities.filter(c => distance(c) <= 22).sort((a, b) => distance(a) - distance(b));
      if (!nearby.length) return;
      event.stopPropagation();
      if (nearby.length === 1) {
        selectCity(nearby[0], second);
        return;
      }
      $('nearby-title').textContent = t('Nearby cities', '附近城市') + ' · ' + y;
      $('nearby-options').replaceChildren(...nearby.map(c => cityOption(c, y, () => {
        $('nearby').close();
        selectCity(c, second);
      })));
      $('nearby').showModal();
      $('nearby-options').scrollTop = 0;
    }, true);
  }
  $('close-nearby').onclick = () => $('nearby').close();

  function drawMap(y, second) {
    const panel = el('div', 'map-panel');
    const row = el('div', 'map-caption');
    const select = el('select');
    select.id = second ? 'other-year' : 'main-year';
    const title = second ? t('Comparison year', '对照年份') : t('First year', '查看年份');
    select.setAttribute('aria-label', title);
    for (const date of years.filter(available)) select.add(new Option(period(date), date, false, date === y));
    select.onchange = () => {
      selectYear(+select.value, second);
      $(select.id).focus({preventScroll: true});
    };
    const selected = el('span', 'map-key');
    selected.append(dot(level(city, y)), name(city) + ' · ' + band(city, y));
    row.append(select, selected);
    if (other) {
      panel.classList.toggle('current', second === onRight);
      const details = button(second === onRight ? t('Selected', '查看中') : t('View details', '查看该年'), () => {
        selectYear(y, second);
        $(details.id).focus({preventScroll: true});
      }, 'switch-map');
      details.id = 'details-' + y;
      press(details, second === onRight);
      row.append(details);
    }
    const canvas = el('div', 'city-map');
    canvas.setAttribute('role', 'group');
    canvas.setAttribute('aria-label', period(y) + t(' · City locations. Use arrow keys to move, Enter to select.', ' · 城市点位。按方向键移动，回车键选城。'));
    canvas.append(el('span', 'island-label', t('S. China Sea', '南海诸岛')));
    const points = cityList.map((c, i) => {
      const marker = button(null, () => {
        const focused = document.activeElement === marker && marker.matches(':focus-visible');
        selectCity(c, second);
        toggleFocus(focused, marker.id);
      }, 'point b' + level(c, y));
      marker.style.left = 100 * c.x / 1040 + '%';
      marker.style.top = 100 * c.y / 800 + '%';
      marker.id = (second ? 'then-' : 'now-') + c.id;
      marker.tabIndex = c === city ? 0 : -1;
      press(marker, c === city);
      marker.setAttribute('aria-label', name(c) + ' · ' + period(y) + ' · ' + band(c, y));
      if (anchors[c.name]) marker.append(el('span', 'anchor ' + anchors[c.name], name(c)));
      const tip = el('span', 'tip', name(c) + ' · ' + band(c, y));
      if (c.x < 240) tip.classList.add('edge-left');
      if (c.x > 760) tip.classList.add('edge-right');
      marker.append(tip);
      marker.onkeydown = event => {
        const step = {ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1}[event.key];
        if (!step) return;
        event.preventDefault();
        const next = points[(i + step + points.length) % points.length];
        marker.tabIndex = -1;
        next.tabIndex = 0;
        next.focus({preventScroll: true});
      };
      return marker;
    });
    canvas.append(...points);
    enableTouchPicking(canvas, y, second);
    panel.append(row, canvas);
    return panel;
  }

  function renderMaps() {
    press($('fixed'), fixed);
    press($('peer'), !fixed);
    press($('compare'), !!other);
    $('compare').textContent = other ? t('Single year', '返回单年') : t('Compare years', '两年对照');
    $('scale-note').textContent = fixed
      ? t('The same five bands, based on 2020–2024, apply to all years.',
          '以 2020—2024 年为参照，各年使用相同的五档标准。')
      : t('Each band compares a city with the other sample cities that year.',
          '按当年 90 城的相对水平分为五档。');
    const legend = el('strong', '', fixed ? t('Fixed scale', '固定参照') : t('Year peers', '同年相对位置'));
    $('legend').replaceChildren(legend, ...names.map((label, i) => {
      const item = el('span');
      item.append(dot(i + 1), label);
      return item;
    }));
    $('explorer').classList.toggle('comparing', !!other);
    const maps = [drawMap(year, false)];
    if (other) maps.push(drawMap(other, true));
    $('maps').replaceChildren(...maps);
  }

  function renderCity() {
    const year = selectedYear();
    const heading = el('h3', '', name(city));
    if (city.name !== city.province.replace(/市$/, '')) heading.append(el('small', '', province(city)));
    const detail = el('span', 'city-level');
    detail.append(dot(level(city, year)), period(year) + ' · ' + band(city, year));
    $('city').replaceChildren(heading, detail);
    const timeline = years.filter(available).map(y => {
      const item = button(null, () => {
        selectYear(y);
        $('seq-' + y).focus({preventScroll: true});
      });
      item.id = 'seq-' + y;
      press(item, y === year);
      item.append(el('span', '', y), dot(level(city, y)), el('span', '', band(city, y)));
      return item;
    });
    $('sequence').replaceChildren(...timeline);
    $('goto-areas').textContent = (year > areaLast
      ? t('View ' + areaLast + ' areas', '查看 ' + areaLast + ' 年片区')
      : t('View areas', '查看片区')) + ' ↓';
    $('area-title').replaceChildren(el('span', 'area-city', name(city) + ' · '), t('Areas in ' + year, year + ' 年片区'));
    $('area-search').hidden = year > areaLast;
    const spansCities = city.areas[year - first]?.some(([area]) => crossBorder[city.id]?.includes(area));
    $('area-help').textContent = year > areaLast ? t('No area data for this year.', '本年暂无片区数据。')
      : spansCities ? t('Bands compare areas within the same city and year. Platform areas may cross municipal boundaries.',
                        '按平台片区划分，可能跨行政边界。档位在同城同年内比较。')
      : t('Areas are compared within the same city and year. Original names are shown in Chinese.',
          '片区档位按本市当年的相对水平划分。');
    renderAreas();
  }

  function goToAreas() {
    if (selectedYear() > areaLast) selectYear(areaLast);
    $('area-title').focus({preventScroll: true});
    $('areas').scrollIntoView({block: 'start'});
  }
  $('goto-areas').onclick = goToAreas;

  function renderAreas() {
    const year = selectedYear();
    const results = $('area-results');
    $('clear-area').hidden = !$('area-search').value || year > areaLast;
    if (year > areaLast) {
      const jump = button(t('View ' + areaLast, '切换到 ' + areaLast + ' 年'), goToAreas, 'plain-link');
      results.replaceChildren(jump);
      return;
    }
    const areas = city.areas[year - first];
    const needle = normalize($('area-search').value);
    const labels = {1: names[0], 2: names[2], 3: names[4],
      small_sample: t('Small sample', '样本少'), no_comparison: t('No comparison', '缺少同城对照')};
    // An alias can retrieve a source label. It never combines or relabels rows.
    const aliases = areaAliases[city.id] || {};
    const score = ([area]) => searchRank(needle, [area], aliases[area] || []);
    const ordered = areas.filter(row => score(row) < Infinity)
      .sort((a, b) => score(a) - score(b) || Number(typeof b[1] === 'number') - Number(typeof a[1] === 'number'));
    const rows = ordered.map(([area, status]) => {
      const row = el('li');
      const label = el('span');
      label.append(dot(({1: 1, 2: 3, 3: 5})[status] || 0), labels[status]);
      row.append(el('span', '', area), label);
      return row;
    });
    const list = el('ul');
    list.append(...rows);
    if (rows.length > 6) {
      list.tabIndex = 0;
      list.setAttribute('aria-label', t('Scroll for all areas', '滚动查看全部片区'));
    }
    results.replaceChildren();
    if (areas.some(([, status]) => status === 'no_comparison')) {
      results.append(el('p', 'note', t('Fewer than two areas qualify for comparison.', '本期不足两个片区符合比较条件。')));
    }
    if (rows.length) {
      results.append(list);
      if (rows.length > 6) results.append(el('p', 'note scroll-note', t(
        rows.length + ' areas · Scroll to see more', '共 ' + rows.length + ' 个片区，可滚动查看')));
    }
    else {
      results.append(el('p', 'note', needle ? t('No matching area.', '没有匹配的片区。') : t('No area records.', '本期没有片区记录。')));
      if (needle) results.append(button(t('Show all areas', '查看全部片区'), clearArea, 'plain-link'));
    }
  }

  function selectCity(c, second = onRight) {
    onRight = second;
    city = c;
    $('find').value = '';
    $('clear-city').hidden = true;
    $('area-search').value = '';
    render();
    if (compact.matches) document.querySelector('.selection').scrollIntoView({block: 'nearest'});
  }

  function closePicker() {
    $('city-options').hidden = true;
    $('list').setAttribute('aria-expanded', 'false');
  }

  const normalize = value => value.toLowerCase().replace(/[\s'’]/g, '');
  function searchRank(needle, originals, synonyms) {
    if (!needle) return 0;
    const primary = originals.map(normalize);
    const aliases = synonyms.map(normalize);
    if (primary.includes(needle)) return 0;
    if (aliases.includes(needle)) return 1;
    const all = primary.concat(aliases);
    if (all.some(s => s.startsWith(needle))) return 2;
    return all.some(s => s.includes(needle)) ? 3 : Infinity;
  }
  function cityOption(c, y, choose) {
    const item = button(null, choose, 'city-option');
    const description = el('span', '', name(c));
    description.append(el('small', '', province(c)));
    const label = el('span');
    label.append(dot(level(c, y)), band(c, y));
    item.append(description, label);
    return item;
  }
  function showPicker() {
    const picker = $('city-options');
    const needle = normalize($('find').value);
    $('clear-city').hidden = !$('find').value;
    const score = c => searchRank(needle, [c.name, c.name + '市', c.en], [c.province, c.provinceEn]);
    const matches = cityList.filter(c => score(c) < Infinity).sort((a, b) => score(a) - score(b));
    picker.replaceChildren(...matches.map(c => cityOption(c, selectedYear(), () => {
      selectCity(c);
      $('list').focus({preventScroll: true});
    })));
    if (!matches.length) picker.append(el('p', 'note', t('No match in the 90 cities.', '样本城市中没有匹配项。')));
    picker.hidden = false;
    picker.scrollTop = 0;
    $('list').setAttribute('aria-expanded', 'true');
  }

  const finder = document.querySelector('.finder');
  $('clear-city').onclick = () => {
    $('find').value = '';
    $('find').focus();
    showPicker();
  };
  $('list').onclick = () => {
    if (!$('city-options').hidden) return closePicker();
    $('find').value = '';
    showPicker();
    $('find').focus();
  };
  $('find').onfocus = () => {
    if (compact.matches) finder.scrollIntoView({block: 'start'});
    showPicker();
  };
  $('find').oninput = $('find').onclick = showPicker;
  finder.onkeydown = event => {
    if (event.isComposing) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      closePicker();
      $('list').focus();
      return;
    }
    const items = [...$('city-options').querySelectorAll('button')];
    if (event.key === 'Enter' && event.target === $('find') && !$('city-options').hidden) {
      event.preventDefault();
      items[0]?.click();
      return;
    }
    if (['ArrowDown', 'ArrowUp'].includes(event.key) && items.length && !$('city-options').hidden) {
      event.preventDefault();
      const i = items.indexOf(document.activeElement);
      const step = event.key === 'ArrowDown' ? 1 : -1;
      items[i < 0 ? 0 : (i + step + items.length) % items.length].focus();
    }
  };
  document.addEventListener('pointerdown', event => { if (!finder.contains(event.target)) closePicker(); });
  // Some touch browsers blur the input without focusing the tapped button.
  // Outside taps are already covered by pointerdown. Keep the list open until the click.
  finder.onfocusout = event => {
    if (event.relatedTarget && !finder.contains(event.relatedTarget)) closePicker();
  };
  function clearArea() {
    $('area-search').value = '';
    renderAreas();
    $('area-search').focus({preventScroll: true});
  }
  $('clear-area').onclick = clearArea;
  $('area-search').oninput = renderAreas;
  $('area-search').onkeydown = event => {
    if (event.isComposing || event.key !== 'Enter') return;
    event.preventDefault();
    const top = $('area-results').querySelector('li');
    if (!top) return;
    $('area-search').value = top.firstElementChild.textContent;
    renderAreas();
    const result = $('area-results').querySelector('li');
    result.tabIndex = -1;
    result.focus({preventScroll: true});
    result.scrollIntoView({block: 'nearest'});
  };
  $('fixed').onclick = () => { fixed = true; render(); };
  $('peer').onclick = () => { fixed = false; render(); };
  $('compare').onclick = () => {
    year = selectedYear();
    onRight = false;
    other = other ? null : year === first ? areaLast : first;
    render();
  };
  function render() {
    closePicker();
    renderTrend();
    renderMaps();
    renderCity();
    updateLinks();
  }
  render();
})();
