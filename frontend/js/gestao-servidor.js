/* Indicadores do painel a partir das consultas autorizadas do Supabase. */
window.AQ.mountAdminOverview = function (reload) {
  const $ = id => document.getElementById(id);
  const period = $('gestaoPeriod');
  const state = $('gestaoUF');
  const search = $('gestaoCity');
  const normalize = value => String(value || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
  let data;
  AQ.preencherUF(state, { allLabel: 'Todas as UFs', selected: '' });
  AQ.prefillCidades(state, search, { filter: true, destinoOrientacao: $('gestaoTerritoryFeedback') });
  const text = (id, value) => { $(id).textContent = value; };
  const node = (tag, value) => {
    const element = document.createElement(tag);
    element.textContent = value;
    return element;
  };

  function regions(users = data.users) {
    const counts = new Map();
    for (const user of users) {
      const place = AQ.municipio(user.cidade, user.uf);
      if (!user.uf || !place || (user.municipio_ibge && user.municipio_ibge !== place.id)) continue;
      const city = place.nome;
      const uf = place.uf;
      const key = uf + ':' + normalize(city);
      const region = counts.get(key) || { city, uf, count: 0 };
      region.count++;
      counts.set(key, region);
    }
    return [...counts.values()].sort((a, b) => b.count - a.count || a.city.localeCompare(b.city, 'pt-BR'));
  }
  function ranking(id, rows) {
    const host = $(id);
    host.replaceChildren();
    if (!rows.length) host.append(node('p', 'Nenhuma conta com município neste recorte.'));
    for (const region of rows) {
      const row = node('button', '');
      row.type = 'button';
      row.className = 'region-row';
      const name = node('span', region.city);
      name.className = 'region-name';
      name.append(node('small', region.uf));
      row.append(name, node('strong', region.count));
      row.onclick = () => {
        state.value = region.uf;
        search.value = region.city;
        search.aqMunicipio?.sync();
        $('aba-territorio').click();
        renderTerritory();
      };
      host.append(row);
    }
  }
  function recorteTerritorio(users) {
    return regions(users).filter(region =>
      (!state.value || region.uf === state.value) && normalize(region.city).includes(normalize(search.value)));
  }
  function renderTerritory() {
    if (!data) return;
    const rows = recorteTerritorio(data.users);
    ranking('gestaoRegions', rows);
    const chart = $('gestaoGeo');
    chart.replaceChildren();
    for (const region of rows.slice(0, 8)) {
      const row = node('div', '');
      row.className = 'territory-bar-row';
      row.setAttribute('role', 'listitem');
      const heading = node('div', '');
      heading.className = 'territory-bar-heading';
      heading.append(node('span', region.city + ' · ' + region.uf), node('strong', region.count));
      const track = node('div', '');
      track.className = 'territory-bar-track';
      const fill = node('i', '');
      fill.style.width = (region.count / rows[0].count * 100) + '%';
      track.append(fill);
      row.append(heading, track);
      chart.append(row);
    }
    const total = rows.reduce((sum, region) => sum + region.count, 0);
    text('gestaoTerritoryCount', `${rows.length} municípios · ${total} cadastros`);
    text('gestaoTerritoryInsight', rows.length ? `${rows[0].city} · ${rows[0].count} cadastros` : 'Sem cadastros neste recorte.');
    text('gestaoGeoNote', rows.length > 8 ? 'Os oito municípios com mais cadastros neste recorte.' : '');
    text('gestaoTerritoryMissing', `${data.users.length - regions().reduce((sum, region) => sum + region.count, 0)} cadastros sem município confirmado.`);
  }
  function render() {
    if (!data) return;
    const { users, logs } = data;
    const days = Number(period.value) || 30;
    const dateKey = date => window.AQReportData.dateKey(date);
    const series = new Map();
    for (let offset = days - 1; offset >= 0; offset--) {
      const date = new Date();
      date.setDate(date.getDate() - offset);
      series.set(dateKey(date), 0);
    }
    for (const user of users) {
      const key = dateKey(user.criadoEm);
      if (series.has(key)) series.set(key, series.get(key) + 1);
    }
    const active = users.filter(user => user.ativo).length;
    const citizens = users.filter(user => user.perfil === 'cidadao').length;
    const recent = logs.filter(log => series.has(dateKey(log.quando)));
    text('gestaoTotal', users.length);
    text('gestaoCitizens', citizens);
    text('gestaoStaff', users.length - citizens);
    text('gestaoActive', active);
    text('gestaoInactive', users.length - active);
    $('gestaoActiveBar').style.width = (users.length ? active / users.length * 100 : 0) + '%';
    text('gestaoAccess', recent.length);
    text('gestaoAccessPeriod', 'entre os 100 registros mais recentes');
    text('gestaoNew', [...series.values()].reduce((sum, count) => sum + count, 0));
    text('gestaoTrendNote', `Cadastros com data registrada nos últimos ${days} dias.`);
    const trend = $('gestaoTrend');
    trend.replaceChildren();
    const max = Math.max(1, ...series.values());
    for (const [day, count] of series) {
      const bar = node('span', '');
      bar.className = 'day-bar';
      bar.title = `${day}: ${count} cadastros`;
      bar.style.setProperty('--bar-height', count / max * 100 + '%');
      bar.append(node('i', ''));
      trend.append(bar);
    }
    text('gestaoFirstDay', [...series.keys()][0].split('-').reverse().join('/'));
    text('gestaoLastDay', 'Hoje');
    trend.setAttribute('aria-label', [...series].map(([day, count]) => `${day}: ${count} cadastros`).join('; '));
    const activity = $('gestaoRecent');
    activity.replaceChildren();
    for (const log of recent.slice(0, 5)) {
      const row = node('article', '');
      const detail = node('div', '');
      detail.append(node('strong', log.acao), node('p', log.usuario));
      row.append(node('time', new Date(log.quando).toLocaleString('pt-BR')), detail);
      activity.append(row);
    }
    if (!recent.length) activity.append(node('p', 'Nenhuma atividade registrada no período.'));
    const groups = regions();
    ranking('gestaoTopRegions', groups.slice(0, 5));
    renderTerritory();
  }

  $('gestaoRefresh').onclick = reload;
  period.onchange = render;
  state.onchange = search.oninput = renderTerritory;
  $('gestaoClearTerritory').onclick = () => {
    state.value = '';
    search.aqMunicipio?.clear();
    renderTerritory();
  };
  for (const [button, tab] of [['gestaoManage', 'usuarios'], ['gestaoExplore', 'territorio'], ['gestaoAudit', 'auditoria']]) {
    $(button).onclick = () => $('aba-' + tab).click();
  }
  const atualizar = (users, logs) => {
    data = { users, logs };
    text('gestaoUpdated', ' / atualizado às ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
    render();
  };
  atualizar.recorteTerritorio = recorteTerritorio;
  return atualizar;
};
