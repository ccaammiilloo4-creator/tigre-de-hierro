/* Tigre de Hierro — gestión de gimnasio. Vistas, acciones y router. */
(function () {
  'use strict';
  const { esc, money, date, plural, badge, toast } = UI;
  const $ = (s, r) => (r || document).querySelector(s);
  const view = () => $('#view');

  /* ───────── Estado de interfaz (se conserva entre pestañas) ───────── */
  const ui = { mq: '', ms: 'all', cq: '', cmsg: '', payMonth: Core.today().slice(0, 7) };

  const ICONS = {
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.2c2.2.6 3.5 2.6 3.5 5.8"/>',
    check: '<circle cx="12" cy="12" r="9"/><path d="m8 12.5 3 3 5-6"/>',
    card: '<rect x="2.5" y="5.5" width="19" height="13" rx="2"/><path d="M2.5 10h19M6 15h4"/>',
    tag: '<path d="M3 12V4h8l10 10-8 8L3 12Z"/><circle cx="7.5" cy="8.5" r="1.2"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    sliders: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  };
  const icon = (n) => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n]}</svg>`;

  const ROUTES = [
    { id: 'dashboard', label: 'Inicio', icon: 'grid', render: viewDashboard },
    { id: 'socios', label: 'Socios', icon: 'users', render: viewMembers },
    { id: 'ingreso', label: 'Ingreso', icon: 'check', render: viewCheckin },
    { id: 'pagos', label: 'Pagos', icon: 'card', render: viewPayments },
    { id: 'planes', label: 'Planes', icon: 'tag', render: viewPlans },
    { id: 'clases', label: 'Clases', icon: 'calendar', render: viewClasses },
    { id: 'config', label: 'Ajustes', icon: 'sliders', render: viewSettings },
  ];

  /* ───────── Dominio ───────── */
  const settings = () => Store.settings();
  const memberStatus = (m) => Core.memberStatus(m, Core.today(), settings().reminderDays);
  const receiptNo = (p) => 'TH-' + String(p.no || 0).padStart(4, '0');
  const WEEKDAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
  const METHODS = ['Efectivo', 'Transferencia', 'Nequi', 'Daviplata', 'Tarjeta', 'Otro'];

  function expiryText(m) {
    if (!m.expires) return 'Sin plan';
    const d = Core.diffDays(Core.today(), m.expires);
    if (d < 0) return 'Venció hace ' + plural(-d, 'día', 'días');
    if (d === 0) return 'Vence hoy';
    if (d === 1) return 'Vence mañana';
    return 'Vence en ' + d + ' días';
  }

  function reminderMessage(m) {
    const S = settings();
    const first = (m.name || '').split(' ')[0];
    if (!m.expires) return `Hola ${first}, te escribimos de ${S.gymName} 🐯. ¿Te gustaría activar un plan para entrenar con nosotros? 💪`;
    const past = Core.diffDays(Core.today(), m.expires) < 0;
    const plan = m.planName ? ' ' + m.planName : '';
    return `Hola ${first}, te escribimos de ${S.gymName} 🐯. Tu plan${plan} ${past ? 'venció' : 'vence'} el ${date(m.expires)}. ¿Te ayudamos a renovarlo? 💪`;
  }
  const waLink = (m) => Core.whatsappLink(m.phone, settings().countryCode, reminderMessage(m));
  const waButton = (m, cls) => { const l = waLink(m); return l ? `<a class="btn ${cls || 'sm'} wa" href="${esc(l)}" target="_blank" rel="noopener">WhatsApp</a>` : ''; };

  function nextReceiptNo() { return Store.list('payments').reduce((mx, p) => Math.max(mx, p.no || 0), 0) + 1; }

  function registerPayment(o) {
    const m = Store.get('members', o.memberId);
    const plan = Store.get('plans', o.planId);
    const period = Core.paymentPeriod(m.expires, o.date, plan.days);
    const pay = Store.upsert('payments', {
      no: nextReceiptNo(), memberId: m.id, memberName: m.name, planId: plan.id, planName: plan.name,
      amount: Number(o.amount) || 0, method: o.method, date: o.date, from: period.from, to: period.to, note: o.note || '',
    });
    m.expires = period.to; m.planId = plan.id; m.planName = plan.name;
    Store.upsert('members', m);
    return pay;
  }

  function recomputeExpiry(memberId) {
    const m = Store.get('members', memberId);
    if (!m) return;
    const mine = Store.list('payments').filter((p) => p.memberId === memberId).sort((a, b) => b.to.localeCompare(a.to));
    m.expires = mine.length ? mine[0].to : '';
    m.planName = mine.length ? mine[0].planName : '';
    m.planId = mine.length ? mine[0].planId : '';
    Store.upsert('members', m);
  }

  function checkIn(memberId) {
    const m = Store.get('members', memberId);
    const t = Core.today();
    const st = memberStatus(m);
    if (st === 'vencido' || st === 'sin-plan') return { ok: false, reason: st, member: m };
    const already = Store.list('attendance').find((a) => a.memberId === memberId && a.date === t);
    if (already) return { ok: false, reason: 'duplicado', member: m, at: already.time };
    Store.upsert('attendance', { memberId, memberName: m.name, date: t, time: Core.nowTime() });
    return { ok: true, member: m, status: st };
  }

  function filteredMembers(q, status) {
    const nq = Core.normalizeText(q).trim();
    const dq = nq.replace(/\D/g, '');
    return Store.list('members').filter((m) => {
      if (status && status !== 'all' && memberStatus(m) !== status) return false;
      if (!nq) return true;
      const hay = Core.normalizeText([m.name, m.doc, m.phone, m.email].join(' '));
      return hay.includes(nq) || (dq.length >= 3 && String(m.phone || '').replace(/\D/g, '').includes(dq)) || (dq.length >= 3 && String(m.doc || '').replace(/\D/g, '').includes(dq));
    }).sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }

  /* ───────── Piezas de UI ───────── */
  function bars(items, fmt) {
    const max = Math.max(1, ...items.map((i) => i.value));
    return `<div class="bars">${items.map((i) => `<div class="bar"><div class="bar-track" style="--h:${Math.round((i.value / max) * 86)}%"><span class="bar-val">${esc(fmt(i.value))}</span><div class="bar-fill"></div></div><span class="bar-lab">${esc(i.label)}</span></div>`).join('')}</div>`;
  }
  const empty = (msg) => `<p class="empty">${esc(msg)}</p>`;
  const field = (label, input, cls) => `<label class="field ${cls || ''}"><span>${label}</span>${input}</label>`;
  const planOptions = (selected, withBlank) => {
    const plans = Store.list('plans').filter((p) => p.active || p.id === selected).sort((a, b) => a.days - b.days);
    return (withBlank ? '<option value="">— Sin plan por ahora —</option>' : '') +
      plans.map((p) => `<option value="${p.id}" data-price="${p.price}" data-days="${p.days}" ${p.id === selected ? 'selected' : ''}>${esc(p.name)} · ${plural(p.days, 'día', 'días')} · ${money(p.price)}</option>`).join('');
  };
  const methodOptions = (sel) => METHODS.map((m) => `<option ${m === sel ? 'selected' : ''}>${m}</option>`).join('');

  /* ───────── Inicio ───────── */
  function viewDashboard() {
    const t = Core.today();
    const members = Store.list('members'), pays = Store.list('payments'), att = Store.list('attendance');
    const counts = { 'activo': 0, 'por-vencer': 0, 'vencido': 0, 'sin-plan': 0 };
    members.forEach((m) => counts[memberStatus(m)]++);
    const mk = t.slice(0, 7);
    const incomeMonth = pays.filter((p) => p.date.startsWith(mk)).reduce((a, p) => a + p.amount, 0);
    const todayAtt = att.filter((a) => a.date === t).sort((a, b) => b.time.localeCompare(a.time));
    const newMonth = members.filter((m) => (m.joined || '').startsWith(mk)).length;

    const renew = members.filter((m) => {
      const s = memberStatus(m);
      return s === 'por-vencer' || (s === 'vencido' && Core.diffDays(m.expires, t) <= 30);
    }).sort((a, b) => a.expires.localeCompare(b.expires));
    const birthdays = members.filter((m) => Core.isBirthday(m.birth, t));
    const dow = Core.parse(t).getDay();
    const todayClasses = Store.list('classes').filter((c) => (c.days || []).includes(dow)).sort((a, b) => a.time.localeCompare(b.time));

    const incomeBars = Core.lastMonths(6, t).map((k) => ({
      label: Core.parse(k + '-01').toLocaleDateString('es-CO', { month: 'short' }).replace('.', ''),
      value: pays.filter((p) => p.date.startsWith(k)).reduce((a, p) => a + p.amount, 0),
    }));
    const attBars = Core.lastDays(7, t).map((d) => ({
      label: Core.parse(d).toLocaleDateString('es-CO', { weekday: 'short' }).replace('.', ''),
      value: att.filter((a) => a.date === d).length,
    }));

    const kpi = (label, value, sub, link) => `<${link ? `a href="#/socios" data-action="goto-members" data-status="${link}"` : 'div'} class="kpi"><span class="kpi-label">${label}</span><strong class="kpi-value">${value}</strong><span class="kpi-sub">${sub}</span></${link ? 'a' : 'div'}>`;

    view().innerHTML = `
      <header class="page-head">
        <div><h1>Panel del gimnasio</h1><p class="muted cap">${esc(UI.longDate(t))}</p></div>
        <div class="actions"><a class="btn" href="#/ingreso">Registrar ingreso</a><button class="btn primary" data-action="pay-new">+ Registrar pago</button></div>
      </header>

      <section class="kpis">
        ${kpi('Socios activos', counts.activo + counts['por-vencer'], 'de ' + members.length + ' registrados')}
        ${kpi('Por vencer', counts['por-vencer'], 'en los próximos ' + settings().reminderDays + ' días', 'por-vencer')}
        ${kpi('Vencidos', counts.vencido, 'necesitan renovar', 'vencido')}
        ${kpi('Ingresos del mes', money(incomeMonth), pays.filter((p) => p.date.startsWith(mk)).length + ' pagos')}
        ${kpi('Asistencias hoy', todayAtt.length, 'personas han entrenado')}
        ${kpi('Nuevos del mes', newMonth, 'socios inscritos')}
      </section>

      <div class="grid-2">
        <section class="card">
          <h3>Renovaciones pendientes <span class="count">${renew.length}</span></h3>
          ${renew.length ? `<ul class="list">${renew.slice(0, 8).map((m) => `
            <li class="row">
              <div class="grow"><strong>${esc(m.name)}</strong><span class="muted small">${esc(m.planName || '')} · ${esc(expiryText(m))}</span></div>
              ${badge(memberStatus(m))}
              <div class="row-actions">${waButton(m)}<button class="btn sm primary" data-action="pay-new" data-id="${m.id}">Renovar</button></div>
            </li>`).join('')}</ul>${renew.length > 8 ? `<p class="muted small more">y ${renew.length - 8} más en <a href="#/socios">Socios</a></p>` : ''}` : empty('Todo al día. No hay renovaciones pendientes. 💪')}
        </section>

        <section class="card">
          <h3>Hoy en el gimnasio</h3>
          ${todayClasses.length ? `<div class="chips-static">${todayClasses.map((c) => `<span class="pill"><b>${esc(c.time)}</b> ${esc(c.name)}</span>`).join('')}</div>` : '<p class="muted small">Sin clases programadas hoy.</p>'}
          ${birthdays.length ? `<p class="bday">🎂 Cumpleaños hoy: ${birthdays.map((m) => esc(m.name)).join(', ')}</p>` : ''}
          <h4>Últimos ingresos</h4>
          ${todayAtt.length ? `<ul class="list compact">${todayAtt.slice(0, 6).map((a) => `<li class="row"><span class="time">${esc(a.time)}</span><span class="grow">${esc(a.memberName)}</span></li>`).join('')}</ul>` : empty('Todavía no hay ingresos hoy.')}
        </section>
      </div>

      <div class="grid-2">
        <section class="card"><h3>Ingresos por mes</h3>${bars(incomeBars, UI.compact)}</section>
        <section class="card"><h3>Asistencia últimos 7 días</h3>${bars(attBars, (v) => String(v))}</section>
      </div>`;
  }

  /* ───────── Socios ───────── */
  function viewMembers() {
    view().innerHTML = `
      <header class="page-head"><div><h1>Socios</h1><p class="muted">Inscribe, busca y renueva a tus socios.</p></div>
        <div class="actions"><button class="btn primary" data-action="member-new">+ Nuevo socio</button></div></header>
      <div class="toolbar">
        <input id="m-q" class="input" type="search" placeholder="Buscar por nombre, documento o teléfono…" value="${esc(ui.mq)}" data-oninput="members-search">
        <div class="chips" id="m-chips"></div>
      </div>
      <div class="card table-wrap" id="m-table"></div>`;
    renderMembersTable();
  }

  function renderMembersTable() {
    const chips = [['all', 'Todos'], ['activo', 'Activos'], ['por-vencer', 'Por vencer'], ['vencido', 'Vencidos'], ['sin-plan', 'Sin plan']];
    $('#m-chips').innerHTML = chips.map(([v, l]) => `<button type="button" class="chip ${ui.ms === v ? 'on' : ''}" data-action="members-status" data-v="${v}">${l}</button>`).join('');
    const rows = filteredMembers(ui.mq, ui.ms);
    $('#m-table').innerHTML = rows.length ? `<table class="table">
      <thead><tr><th>Socio</th><th class="hide-sm">Teléfono</th><th class="hide-sm">Plan</th><th>Vencimiento</th><th class="hide-sm">Estado</th><th class="hide-sm"></th></tr></thead>
      <tbody>${rows.map((m) => `<tr class="clickable" data-action="member-view" data-id="${m.id}">
        <td><strong>${esc(m.name)}</strong><span class="muted small block">${esc(m.doc || '')}</span><span class="show-sm">${badge(memberStatus(m))}</span></td>
        <td class="hide-sm">${esc(m.phone || '—')}</td>
        <td class="hide-sm">${esc(m.planName || '—')}</td>
        <td class="nowrap">${m.expires ? esc(date(m.expires)) : '—'}<span class="muted small block">${m.expires ? esc(expiryText(m)) : ''}</span></td>
        <td class="hide-sm">${badge(memberStatus(m))}</td>
        <td class="right hide-sm"><button class="btn sm" data-action="pay-new" data-id="${m.id}">Pago</button></td>
      </tr>`).join('')}</tbody></table>` : empty(Store.list('members').length ? 'Ningún socio coincide con la búsqueda.' : 'Aún no hay socios. Crea el primero con “Nuevo socio”.');
  }

  function memberForm(m) {
    const isNew = !m;
    m = m || { joined: Core.today() };
    const initial = isNew ? `
      <fieldset class="fieldset"><legend>Plan inicial (opcional)</legend>
        <div class="two">
          ${field('Plan', `<select name="planId" data-onchange="newm-plan">${planOptions('', true)}</select>`)}
          ${field('Monto', '<input name="amount" type="number" min="0" step="500" value="0">')}
        </div>
        ${field('Método de pago', `<select name="method">${methodOptions('Efectivo')}</select>`)}
      </fieldset>` : field('Vencimiento (ajuste manual)', `<input name="expires" type="date" value="${esc(m.expires || '')}">`);
    UI.form(isNew ? 'Nuevo socio' : 'Editar socio', `
      ${field('Nombre completo *', `<input name="name" required maxlength="80" value="${esc(m.name || '')}">`)}
      <div class="two">
        ${field('Documento', `<input name="doc" maxlength="20" value="${esc(m.doc || '')}">`)}
        ${field('Teléfono / WhatsApp', `<input name="phone" type="tel" maxlength="20" value="${esc(m.phone || '')}">`)}
      </div>
      <div class="two">
        ${field('Correo', `<input name="email" type="email" maxlength="80" value="${esc(m.email || '')}">`)}
        ${field('Fecha de nacimiento', `<input name="birth" type="date" value="${esc(m.birth || '')}">`)}
      </div>
      <div class="two">
        ${field('Contacto de emergencia', `<input name="emergency" maxlength="80" placeholder="Nombre y teléfono" value="${esc(m.emergency || '')}">`)}
        ${field('Fecha de inscripción', `<input name="joined" type="date" value="${esc(m.joined || Core.today())}">`)}
      </div>
      ${field('Notas', `<textarea name="notes" rows="2" maxlength="300" placeholder="Lesiones, objetivos, observaciones…">${esc(m.notes || '')}</textarea>`)}
      ${initial}`, (d) => {
      if (!d.name) return false;
      const dupe = d.doc && Store.list('members').some((x) => x.doc === d.doc && x.id !== m.id);
      if (dupe) { toast('Ya existe un socio con ese documento.', 'bad'); return false; }
      const rec = Object.assign({}, m, { name: d.name, doc: d.doc, phone: d.phone, email: d.email, birth: d.birth, emergency: d.emergency, joined: d.joined, notes: d.notes });
      if (!isNew) rec.expires = d.expires || '';
      if (isNew) { rec.expires = ''; rec.planName = ''; rec.planId = ''; }
      const saved = Store.upsert('members', rec);
      if (isNew && d.planId) {
        const pay = registerPayment({ memberId: saved.id, planId: d.planId, amount: d.amount, method: d.method, date: Core.today() });
        toast('Socio inscrito y pago registrado.');
        setTimeout(() => openReceipt(pay.id), 150);
      } else toast(isNew ? 'Socio inscrito.' : 'Cambios guardados.');
      render();
    }, { wide: true });
  }

  function openMember(id) {
    const m = Store.get('members', id);
    if (!m) return;
    const st = memberStatus(m);
    const pays = Store.list('payments').filter((p) => p.memberId === id).sort((a, b) => b.date.localeCompare(a.date) || (b.no || 0) - (a.no || 0));
    const att = Store.list('attendance').filter((a) => a.memberId === id).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
    const info = (l, v) => `<div><dt>${l}</dt><dd>${v ? esc(v) : '—'}</dd></div>`;
    const dlg = UI.modal(m.name, `
      <div class="member-head">${badge(st)}<span class="muted">${esc(m.planName || 'Sin plan')} · ${esc(expiryText(m))}</span></div>
      <div class="btn-row no-print">
        <button class="btn primary" data-action="m-pay" data-id="${m.id}">Registrar pago</button>
        <button class="btn" data-action="checkin" data-id="${m.id}">Registrar ingreso</button>
        ${waButton(m, '')}
        <button class="btn" data-action="m-edit" data-id="${m.id}">Editar</button>
        <button class="btn danger" data-action="m-del" data-id="${m.id}">Eliminar</button>
      </div>
      <dl class="info">
        ${info('Documento', m.doc)}${info('Teléfono', m.phone)}${info('Correo', m.email)}
        ${info('Nacimiento', m.birth ? date(m.birth) : '')}${info('Emergencia', m.emergency)}${info('Inscrito', m.joined ? date(m.joined) : '')}
        ${info('Vence', m.expires ? date(m.expires) : '')}${info('Notas', m.notes)}
      </dl>
      <h4>Pagos <span class="count">${pays.length}</span></h4>
      ${pays.length ? `<table class="table compact"><tbody>${pays.slice(0, 6).map((p) => `<tr><td>${esc(date(p.date))}</td><td>${esc(p.planName)}</td><td>${esc(date(p.from))} → ${esc(date(p.to))}</td><td class="right">${money(p.amount)}</td><td class="right"><button class="btn sm" data-action="receipt" data-id="${p.id}">Recibo</button></td></tr>`).join('')}</tbody></table>` : empty('Sin pagos registrados.')}
      <h4>Asistencias <span class="count">${att.length}</span></h4>
      ${att.length ? `<p class="muted small">${att.slice(0, 10).map((a) => esc(date(a.date)) + ' ' + esc(a.time)).join(' · ')}</p>` : empty('Aún no ha registrado ingresos.')}`, { wide: true });
    return dlg;
  }

  /* ───────── Ingreso (check-in) ───────── */
  function viewCheckin() {
    const t = Core.today();
    const todayAtt = Store.list('attendance').filter((a) => a.date === t).sort((a, b) => b.time.localeCompare(a.time));
    view().innerHTML = `
      <header class="page-head"><div><h1>Registrar ingreso</h1><p class="muted">Busca al socio por nombre, documento o teléfono y presiona Enter.</p></div></header>
      <div class="card checkin">
        <input id="ci-q" class="input xl" type="search" placeholder="Nombre, documento o teléfono…" value="${esc(ui.cq)}" data-oninput="checkin-search">
        <div id="ci-msg">${ui.cmsg}</div>
        <div id="ci-results"></div>
      </div>
      <section class="card">
        <h3>Ingresos de hoy <span class="count">${todayAtt.length}</span></h3>
        ${todayAtt.length ? `<ul class="list compact">${todayAtt.map((a) => `<li class="row"><span class="time">${esc(a.time)}</span><span class="grow">${esc(a.memberName)}</span><button class="icon-btn" title="Quitar ingreso" aria-label="Quitar ingreso" data-action="att-del" data-id="${a.id}">✕</button></li>`).join('')}</ul>` : empty('Todavía no hay ingresos hoy.')}
      </section>`;
    renderCheckinResults();
    $('#ci-q').focus();
  }

  function renderCheckinResults() {
    const box = $('#ci-results');
    if (!box) return;
    if (ui.cq.trim().length < 1) { box.innerHTML = ''; return; }
    const res = filteredMembers(ui.cq, 'all').slice(0, 6);
    box.innerHTML = res.length ? res.map((m) => {
      const st = memberStatus(m);
      const blocked = st === 'vencido' || st === 'sin-plan';
      return `<div class="ci-result ${st}">
        <div class="grow"><strong>${esc(m.name)}</strong><span class="muted small block">${esc(m.doc || '')} · ${esc(m.planName || 'Sin plan')} · ${esc(expiryText(m))}</span></div>
        ${badge(st)}
        ${blocked ? `<button class="btn primary" data-action="pay-new" data-id="${m.id}">Renovar</button>` : `<button class="btn primary" data-action="checkin" data-id="${m.id}">Registrar ingreso</button>`}
      </div>`;
    }).join('') : empty('No se encontró ningún socio.');
  }

  /* ───────── Pagos ───────── */
  function viewPayments() {
    const pays = Store.list('payments').filter((p) => p.date.startsWith(ui.payMonth)).sort((a, b) => b.date.localeCompare(a.date) || (b.no || 0) - (a.no || 0));
    const total = pays.reduce((a, p) => a + p.amount, 0);
    const byMethod = {};
    pays.forEach((p) => { byMethod[p.method] = (byMethod[p.method] || 0) + p.amount; });
    view().innerHTML = `
      <header class="page-head"><div><h1>Pagos</h1><p class="muted">Historial de mensualidades y comprobantes.</p></div>
        <div class="actions"><input class="input month" type="month" value="${esc(ui.payMonth)}" data-onchange="pay-month" aria-label="Mes"><button class="btn primary" data-action="pay-new">+ Registrar pago</button></div></header>
      <section class="kpis small">
        <div class="kpi"><span class="kpi-label">Total del mes</span><strong class="kpi-value">${money(total)}</strong><span class="kpi-sub">${plural(pays.length, 'pago', 'pagos')}</span></div>
        ${Object.keys(byMethod).map((k) => `<div class="kpi"><span class="kpi-label">${esc(k)}</span><strong class="kpi-value">${money(byMethod[k])}</strong></div>`).join('')}
      </section>
      <div class="card table-wrap">${pays.length ? `<table class="table">
        <thead><tr><th>Fecha</th><th>Socio</th><th class="hide-sm">Plan</th><th class="hide-sm">Período</th><th class="hide-sm">Método</th><th class="right">Monto</th><th></th></tr></thead>
        <tbody>${pays.map((p) => `<tr>
          <td>${esc(date(p.date))}<span class="muted small block nowrap">${esc(receiptNo(p))}</span></td>
          <td>${esc(p.memberName)}<span class="show-sm muted small">${esc(p.planName)} · ${esc(p.method)}</span></td><td class="hide-sm">${esc(p.planName)}</td>
          <td class="hide-sm nowrap">${esc(date(p.from))} → ${esc(date(p.to))}</td>
          <td class="hide-sm">${esc(p.method)}</td><td class="right nowrap"><strong>${money(p.amount)}</strong></td>
          <td class="right nowrap"><button class="btn sm" data-action="receipt" data-id="${p.id}">Recibo</button> <button class="icon-btn hide-sm" title="Anular pago" aria-label="Anular pago" data-action="pay-del" data-id="${p.id}">✕</button></td>
        </tr>`).join('')}</tbody></table>` : empty('No hay pagos en este mes.')}</div>`;
  }

  function payForm(memberId) {
    const members = Store.list('members').sort((a, b) => a.name.localeCompare(b.name, 'es'));
    if (!members.length) { toast('Primero inscribe un socio.', 'bad'); return; }
    if (!Store.list('plans').some((p) => p.active)) { toast('Crea al menos un plan activo.', 'bad'); return; }
    const plans = Store.list('plans').filter((p) => p.active).sort((a, b) => a.days - b.days);
    const defaultPlan = plans.find((p) => p.days === 30) || plans[0]; // el más común: mensual
    const dlg = UI.form('Registrar pago', `
      ${field('Socio *', `<select name="memberId" required data-onchange="pay-update">${memberId ? '' : '<option value="">Selecciona un socio…</option>'}${members.map((m) => `<option value="${m.id}" ${m.id === memberId ? 'selected' : ''}>${esc(m.name)}${m.doc ? ' · ' + esc(m.doc) : ''}</option>`).join('')}</select>`)}
      <div class="two">
        ${field('Plan *', `<select name="planId" required data-onchange="pay-update">${planOptions(defaultPlan.id, false)}</select>`)}
        ${field('Monto *', `<input name="amount" type="number" required min="0" step="500" value="${defaultPlan.price}">`)}
      </div>
      <div class="two">
        ${field('Método', `<select name="method">${methodOptions('Efectivo')}</select>`)}
        ${field('Fecha', `<input name="date" type="date" required value="${Core.today()}" data-onchange="pay-update">`)}
      </div>
      ${field('Nota (opcional)', '<input name="note" maxlength="120">')}
      <p class="preview" id="pay-preview"></p>`, (d) => {
      if (!d.memberId || !d.planId) return false;
      const pay = registerPayment(d);
      toast('Pago registrado.');
      render();
      setTimeout(() => openReceipt(pay.id), 150);
    });
    updatePayPreview(dlg.querySelector('form'));
  }

  function updatePayPreview(f) {
    if (!f) return;
    const box = $('#pay-preview', f);
    const m = Store.get('members', f.memberId.value);
    const plan = Store.get('plans', f.planId.value);
    if (!m || !plan || !f.date.value) { box.textContent = ''; return; }
    const p = Core.paymentPeriod(m.expires, f.date.value, plan.days);
    box.innerHTML = `Cubre del <strong>${esc(date(p.from))}</strong> al <strong>${esc(date(p.to))}</strong>.`;
  }

  function openReceipt(id) {
    const p = Store.get('payments', id);
    if (!p) return;
    const m = Store.get('members', p.memberId);
    const S = settings();
    UI.modal('Comprobante de pago', `
      <div class="receipt">
        <div class="receipt-head"><img src="assets/logo-sm.png" alt="" width="64"><div><strong>${esc(S.gymName)}</strong><span>Comprobante de pago</span></div><div class="receipt-no">N.º ${esc(receiptNo(p))}</div></div>
        <dl class="info one">
          <div><dt>Socio</dt><dd>${esc(p.memberName)}${m && m.doc ? ' · ' + esc(m.doc) : ''}</dd></div>
          <div><dt>Plan</dt><dd>${esc(p.planName)}</dd></div>
          <div><dt>Período cubierto</dt><dd>${esc(date(p.from))} → ${esc(date(p.to))}</dd></div>
          <div><dt>Fecha de pago</dt><dd>${esc(date(p.date))} · ${esc(p.method)}</dd></div>
          ${p.note ? `<div><dt>Nota</dt><dd>${esc(p.note)}</dd></div>` : ''}
        </dl>
        <div class="receipt-total"><span>Total pagado</span><strong>${money(p.amount)}</strong></div>
        <p class="muted small center">¡Gracias por entrenar con nosotros! 🐯</p>
      </div>
      <div class="form-actions no-print"><button class="btn danger" data-action="pay-del" data-id="${p.id}">Anular pago</button><button class="btn" data-action="close">Cerrar</button><button class="btn primary" data-action="print">Imprimir</button></div>`);
  }

  /* ───────── Planes ───────── */
  function viewPlans() {
    const plans = Store.list('plans').sort((a, b) => a.days - b.days);
    view().innerHTML = `
      <header class="page-head"><div><h1>Planes</h1><p class="muted">Define las membresías y sus precios.</p></div>
        <div class="actions"><button class="btn primary" data-action="plan-new">+ Nuevo plan</button></div></header>
      <div class="card table-wrap">${plans.length ? `<table class="table">
        <thead><tr><th>Plan</th><th>Duración</th><th class="right">Precio</th><th class="hide-sm">Estado</th><th></th></tr></thead>
        <tbody>${plans.map((p) => { const b = p.active ? '<span class="badge ok">Activo</span>' : '<span class="badge mute">Inactivo</span>'; return `<tr>
          <td><strong>${esc(p.name)}</strong><span class="show-sm">${b}</span></td><td class="nowrap">${plural(p.days, 'día', 'días')}</td><td class="right nowrap">${money(p.price)}</td>
          <td class="hide-sm">${b}</td>
          <td class="right nowrap"><button class="btn sm" data-action="plan-edit" data-id="${p.id}">Editar</button> <button class="icon-btn" title="Eliminar plan" aria-label="Eliminar plan" data-action="plan-del" data-id="${p.id}">✕</button></td></tr>`; }).join('')}</tbody></table>` : empty('No hay planes. Crea el primero.')}</div>
      <p class="muted small">Los precios iniciales son de ejemplo: ajústalos a los de tu gimnasio. Un plan inactivo no aparece al registrar pagos, pero los socios que ya lo tienen no se afectan.</p>`;
  }

  function planForm(p) {
    p = p || { active: true };
    UI.form(p.id ? 'Editar plan' : 'Nuevo plan', `
      ${field('Nombre *', `<input name="name" required maxlength="40" value="${esc(p.name || '')}" placeholder="Ej. Mensual">`)}
      <div class="two">
        ${field('Duración (días) *', `<input name="days" type="number" required min="1" max="1000" value="${esc(p.days || 30)}">`)}
        ${field('Precio (COP) *', `<input name="price" type="number" required min="0" step="500" value="${esc(p.price || '')}">`)}
      </div>
      <label class="check"><input type="checkbox" name="active" ${p.active ? 'checked' : ''}> Plan activo (disponible para vender)</label>`, (d, dlg, fd) => {
      Store.upsert('plans', Object.assign({}, p, { name: d.name, days: parseInt(d.days, 10), price: Number(d.price), active: fd.has('active') }));
      toast('Plan guardado.');
      render();
    });
  }

  /* ───────── Clases ───────── */
  function viewClasses() {
    const classes = Store.list('classes');
    const dow = Core.parse(Core.today()).getDay();
    view().innerHTML = `
      <header class="page-head"><div><h1>Horario de clases</h1><p class="muted">Programación semanal. Toca una clase para editarla.</p></div>
        <div class="actions"><button class="btn primary" data-action="class-new">+ Nueva clase</button></div></header>
      ${classes.length ? `<div class="week">${WEEK_ORDER.map((d) => {
        const items = classes.filter((c) => (c.days || []).includes(d)).sort((a, b) => a.time.localeCompare(b.time));
        return `<div class="day-col ${d === dow ? 'today' : ''}"><h4>${WEEKDAYS[d]}</h4>${items.length ? items.map((c) => `<button type="button" class="class-chip" data-action="class-edit" data-id="${c.id}"><b>${esc(c.time)}</b> ${esc(c.name)}<small>${esc(c.coach || '')}${c.duration ? (c.coach ? ' · ' : '') + c.duration + ' min' : ''}${c.capacity ? ' · cupo ' + c.capacity : ''}</small></button>`).join('') : '<p class="muted small">—</p>'}</div>`;
      }).join('')}</div>` : `<div class="card">${empty('Aún no hay clases. Crea la primera con “Nueva clase”.')}</div>`}`;
  }

  function classForm(c) {
    c = c || { days: [] };
    UI.form(c.id ? 'Editar clase' : 'Nueva clase', `
      ${field('Nombre *', `<input name="name" required maxlength="40" value="${esc(c.name || '')}" placeholder="Ej. Funcional, Spinning, Boxeo…">`)}
      <div class="two">
        ${field('Entrenador', `<input name="coach" maxlength="40" value="${esc(c.coach || '')}">`)}
        ${field('Hora *', `<input name="time" type="time" required value="${esc(c.time || '')}">`)}
      </div>
      <div class="two">
        ${field('Duración (min)', `<input name="duration" type="number" min="5" max="240" value="${esc(c.duration || 60)}">`)}
        ${field('Cupo', `<input name="capacity" type="number" min="1" max="500" value="${esc(c.capacity || '')}">`)}
      </div>
      <fieldset class="fieldset"><legend>Días *</legend><div class="days">${WEEK_ORDER.map((d) => `<label class="chip-check"><input type="checkbox" name="days" value="${d}" ${(c.days || []).includes(d) ? 'checked' : ''}><span>${WEEKDAYS[d].slice(0, 3)}</span></label>`).join('')}</div></fieldset>
      ${c.id ? `<button type="button" class="btn danger" data-action="class-del" data-id="${c.id}">Eliminar clase</button>` : ''}`, (d, dlg, fd) => {
      const days = fd.getAll('days').map(Number);
      if (!days.length) { toast('Elige al menos un día.', 'bad'); return false; }
      Store.upsert('classes', Object.assign({}, c, { name: d.name, coach: d.coach, time: d.time, duration: parseInt(d.duration, 10) || 0, capacity: parseInt(d.capacity, 10) || 0, days }));
      toast('Clase guardada.');
      render();
    });
  }

  /* ───────── Ajustes ───────── */
  function viewSettings() {
    const S = settings();
    view().innerHTML = `
      <header class="page-head"><div><h1>Ajustes</h1><p class="muted">Datos del gimnasio, respaldos y exportaciones.</p></div></header>
      <section class="card">
        <h3>Gimnasio</h3>
        <form id="settings-form" class="form" autocomplete="off">
          <div class="two">
            ${field('Nombre del gimnasio', `<input name="gymName" required maxlength="60" value="${esc(S.gymName)}">`)}
            ${field('Avisar vencimientos con (días)', `<input name="reminderDays" type="number" min="1" max="30" value="${esc(S.reminderDays)}">`)}
          </div>
          ${field('Indicativo de país para WhatsApp', `<input name="countryCode" inputmode="numeric" maxlength="4" value="${esc(S.countryCode)}">`, 'narrow')}
          <div class="form-actions"><button class="btn primary" type="submit">Guardar ajustes</button></div>
        </form>
      </section>
      <section class="card">
        <h3>Respaldo y exportación</h3>
        <p class="muted">Tus datos se guardan en <strong>este navegador</strong>. Descarga un respaldo con frecuencia y úsalo para pasar la información a otro equipo.</p>
        <div class="btn-row">
          <button class="btn primary" data-action="backup">Descargar respaldo (JSON)</button>
          <label class="btn" tabindex="0">Restaurar respaldo<input type="file" id="restore-file" accept="application/json,.json" hidden></label>
        </div>
        <div class="btn-row">
          <button class="btn" data-action="csv-members">Socios (CSV)</button>
          <button class="btn" data-action="csv-payments">Pagos (CSV)</button>
          <button class="btn" data-action="csv-attendance">Asistencias (CSV)</button>
        </div>
      </section>
      <section class="card">
        <h3>Datos de prueba</h3>
        <p class="muted">Carga un gimnasio de ejemplo (socios, pagos, clases) para explorar el sistema. Reemplaza lo que tengas guardado.</p>
        <div class="btn-row"><button class="btn" data-action="demo">Cargar datos de ejemplo</button><button class="btn danger" data-action="wipe">Borrar todos los datos</button></div>
      </section>`;
    $('#settings-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const f = e.target;
      Store.setSettings({ gymName: f.gymName.value.trim() || 'Tigre de Hierro', reminderDays: Math.max(1, parseInt(f.reminderDays.value, 10) || 5), countryCode: f.countryCode.value.replace(/\D/g, '') || '57' });
      toast('Ajustes guardados.');
    });
    $('#restore-file').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const rd = new FileReader();
      rd.onload = () => {
        try {
          if (!confirm('Esto reemplaza todos los datos actuales por los del respaldo. ¿Continuar?')) return;
          Store.importJSON(String(rd.result));
          toast('Respaldo restaurado.');
          render();
        } catch (err) { toast(err.message || 'No se pudo leer el archivo.', 'bad'); }
      };
      rd.readAsText(file);
    });
  }

  /* ───────── Datos de ejemplo ───────── */
  function loadDemo() {
    Store.reset();
    const plans = Store.list('plans');
    const byName = (n) => plans.find((p) => p.name === n);
    let seed = 7;
    const rnd = () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const t = Core.today();
    const people = [['Valentina Ríos', 20], ['Sebastián Montoya', 3], ['Camila Zapata', -2], ['Andrés Giraldo', 45], ['Laura Restrepo', 0], ['Juan David Osorio', -15], ['Mariana Cardona', 10], ['Daniel Henao', 1], ['Sofía Londoño', 60], ['Esteban Marín', -40], ['Isabella Duque', 5], ['Santiago Builes', 25], ['Natalia Arango', 150], ['Mateo Echeverri', 15]];
    const pad2 = (n) => String(n).padStart(2, '0');
    let no = 0;
    const record = (m, plan, payDate, method) => {
      no++;
      Store.upsert('payments', { no, memberId: m.id, memberName: m.name, planId: plan.id, planName: plan.name, amount: plan.price, method, date: payDate, from: payDate, to: Core.addDays(payDate, plan.days - 1), note: '' });
    };
    const members = people.map(([name, offset], i) => {
      const expires = Core.addDays(t, offset);
      const plan = ['Mensual', 'Trimestral', 'Semestral', 'Anual'].map(byName).find((p) => p.days >= offset + 1) || byName('Mensual');
      const payDate = Core.addDays(expires, -(plan.days - 1));
      const extra = plan.name === 'Mensual' ? (i % 3) + 1 : 0; // pagos mensuales anteriores
      const m = Store.upsert('members', {
        name, doc: '1000000' + String(100 + i), phone: '30055501' + pad2(i), email: '', birth: i === 4 ? '1995' + t.slice(4) : '', emergency: '', notes: '',
        joined: Core.addDays(payDate, -30 * extra), planId: plan.id, planName: plan.name, expires,
      });
      const method = METHODS[i % 4];
      for (let k = extra; k >= 1; k--) record(m, plan, Core.addDays(payDate, -30 * k), method);
      record(m, plan, payDate, method);
      return m;
    });
    // los pagos quedaron numerados por orden de creación; ordenarlos por fecha para que el consecutivo tenga sentido
    const pays = Store.list('payments').sort((a, b) => a.date.localeCompare(b.date));
    pays.forEach((p, i) => { p.no = i + 1; Store.upsert('payments', p); });
    for (let d = 6; d >= 0; d--) {
      const day = Core.addDays(t, -d);
      members.forEach((m) => {
        if (m.expires < day || rnd() > 0.6) return;
        Store.upsert('attendance', { memberId: m.id, memberName: m.name, date: day, time: pad2(6 + Math.floor(rnd() * 14)) + ':' + pad2(Math.floor(rnd() * 12) * 5) });
      });
    }
    [['Funcional', 'Coach Carlos', '06:00', 60, 20, [1, 3, 5]], ['Spinning', 'Coach Ana', '18:00', 45, 15, [2, 4]], ['Boxeo', 'Coach Luis', '19:00', 60, 16, [1, 3]], ['Yoga', 'Coach Ana', '09:00', 60, 20, [6]], ['Pesas guiadas', 'Coach Carlos', '07:00', 60, 12, [2, 4, 6]]]
      .forEach(([name, coach, time, duration, capacity, days]) => Store.upsert('classes', { name, coach, time, duration, capacity, days }));
  }

  /* ───────── Acciones (data-action) ───────── */
  const closeDlg = (el) => { const d = el && el.closest('dialog'); if (d) d.close(); };
  const actions = {
    close: (d, el) => closeDlg(el),
    print: () => window.print(),
    'goto-members': (d) => { ui.ms = d.status; ui.mq = ''; },

    'member-new': () => memberForm(null),
    'member-view': (d) => openMember(d.id),
    'members-status': (d) => { ui.ms = d.v; renderMembersTable(); },
    'm-edit': (d, el) => { closeDlg(el); memberForm(Store.get('members', d.id)); },
    'm-pay': (d, el) => { closeDlg(el); payForm(d.id); },
    'm-del': (d, el) => {
      const m = Store.get('members', d.id);
      if (!confirm(`¿Eliminar a ${m.name}? Se borran sus asistencias; sus pagos quedan en el historial.`)) return;
      Store.remove('members', d.id);
      Store.removeWhere('attendance', (a) => a.memberId === d.id);
      closeDlg(el); toast('Socio eliminado.'); render();
    },

    checkin: (d, el) => {
      const r = checkIn(d.id);
      const name = esc(r.member.name);
      if (r.ok) {
        ui.cmsg = `<div class="banner ok"><strong>✔ Bienvenido, ${name}</strong><span>${esc(expiryText(r.member))}${r.status === 'por-vencer' ? ' — recuérdale renovar.' : '.'}</span></div>`;
        toast('Ingreso registrado: ' + r.member.name);
        ui.cq = '';
      } else if (r.reason === 'duplicado') {
        ui.cmsg = `<div class="banner info"><strong>${name} ya registró ingreso hoy</strong><span>A las ${esc(r.at)}.</span></div>`;
        ui.cq = '';
      } else {
        ui.cmsg = `<div class="banner bad"><strong>⛔ ${name}: ${r.reason === 'sin-plan' ? 'no tiene un plan activo' : 'membresía vencida'}</strong><span>${r.reason === 'vencido' ? esc(expiryText(r.member)) + '. ' : ''}Registra el pago para permitir el ingreso.</span></div>`;
      }
      closeDlg(el);
      render();
    },
    'att-del': (d) => { Store.remove('attendance', d.id); render(); },

    'pay-new': (d, el) => { closeDlg(el); payForm(d.id); },
    'pay-del': (d, el) => {
      const p = Store.get('payments', d.id);
      if (!confirm(`¿Anular el pago ${receiptNo(p)} de ${p.memberName} por ${money(p.amount)}?\nEl vencimiento del socio se recalcula con sus otros pagos.`)) return;
      Store.remove('payments', d.id);
      recomputeExpiry(p.memberId);
      closeDlg(el); toast('Pago anulado.'); render();
    },
    receipt: (d, el) => { closeDlg(el); openReceipt(d.id); },

    'plan-new': () => planForm(null),
    'plan-edit': (d) => planForm(Store.get('plans', d.id)),
    'plan-del': (d) => {
      const p = Store.get('plans', d.id);
      if (!confirm(`¿Eliminar el plan “${p.name}”? Los pagos ya registrados conservan su nombre.`)) return;
      Store.remove('plans', d.id); toast('Plan eliminado.'); render();
    },

    'class-new': () => classForm(null),
    'class-edit': (d) => classForm(Store.get('classes', d.id)),
    'class-del': (d, el) => {
      if (!confirm('¿Eliminar esta clase del horario?')) return;
      Store.remove('classes', d.id); closeDlg(el); toast('Clase eliminada.'); render();
    },

    backup: () => { UI.download(`tigre-de-hierro-respaldo-${Core.today()}.json`, Store.exportJSON(), 'application/json'); toast('Respaldo descargado.'); },
    'csv-members': () => UI.download(`socios-${Core.today()}.csv`, UI.csv([['Nombre', 'Documento', 'Teléfono', 'Correo', 'Nacimiento', 'Inscripción', 'Plan', 'Vence', 'Estado', 'Notas']].concat(Store.list('members').map((m) => [m.name, m.doc, m.phone, m.email, m.birth, m.joined, m.planName, m.expires, memberStatus(m), m.notes]))), 'text/csv;charset=utf-8'),
    'csv-payments': () => UI.download(`pagos-${Core.today()}.csv`, UI.csv([['N.º', 'Fecha', 'Socio', 'Plan', 'Desde', 'Hasta', 'Método', 'Monto', 'Nota']].concat(Store.list('payments').sort((a, b) => a.date.localeCompare(b.date)).map((p) => [receiptNo(p), p.date, p.memberName, p.planName, p.from, p.to, p.method, p.amount, p.note]))), 'text/csv;charset=utf-8'),
    'csv-attendance': () => UI.download(`asistencias-${Core.today()}.csv`, UI.csv([['Fecha', 'Hora', 'Socio']].concat(Store.list('attendance').sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)).map((a) => [a.date, a.time, a.memberName]))), 'text/csv;charset=utf-8'),
    demo: () => { if (!confirm('Se reemplazarán todos los datos actuales por datos de ejemplo. ¿Continuar?')) return; loadDemo(); toast('Datos de ejemplo cargados.'); location.hash = '#/dashboard'; render(); },
    wipe: () => {
      if (prompt('Se borrarán TODOS los datos de este navegador. Escribe BORRAR para confirmar:') !== 'BORRAR') return;
      Store.reset(); toast('Datos borrados.'); render();
    },
  };

  const inputs = {
    'members-search': (el) => { ui.mq = el.value; renderMembersTable(); },
    'checkin-search': (el) => { ui.cq = el.value; ui.cmsg = ''; const m = $('#ci-msg'); if (m) m.innerHTML = ''; renderCheckinResults(); },
  };

  const changes = {
    'pay-month': (el) => { if (el.value) { ui.payMonth = el.value; render(); } },
    'pay-update': (el) => {
      const f = el.form;
      if (el.name === 'planId') { const o = el.selectedOptions[0]; if (o) f.amount.value = o.dataset.price; }
      updatePayPreview(f);
    },
    'newm-plan': (el) => { const o = el.selectedOptions[0]; el.form.amount.value = o && o.dataset.price ? o.dataset.price : 0; },
  };

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-action]');
    if (!el) return;
    const fn = actions[el.dataset.action];
    if (!fn) return;
    if (el.tagName !== 'A') e.preventDefault();
    fn(el.dataset, el, e);
  });
  document.addEventListener('input', (e) => { const el = e.target.closest('[data-oninput]'); if (el && inputs[el.dataset.oninput]) inputs[el.dataset.oninput](el, e); });
  document.addEventListener('change', (e) => { const el = e.target.closest('[data-onchange]'); if (el && changes[el.dataset.onchange]) changes[el.dataset.onchange](el, e); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.id === 'ci-q') {
      e.preventDefault();
      const b = $('#ci-results [data-action="checkin"]') || $('#ci-results [data-action="pay-new"]');
      if (b) b.click();
    }
  });

  /* ───────── Router ───────── */
  function currentRoute() {
    const id = location.hash.replace(/^#\//, '') || 'dashboard';
    return ROUTES.find((r) => r.id === id) || ROUTES[0];
  }
  function render() {
    const r = currentRoute();
    document.querySelectorAll('.nav a').forEach((a) => { const on = a.dataset.route === r.id; a.classList.toggle('active', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    document.title = r.label + ' · ' + settings().gymName;
    r.render();
  }
  window.addEventListener('hashchange', () => { ui.cmsg = ''; render(); window.scrollTo(0, 0); });

  $('#nav').innerHTML = ROUTES.map((r) => `<a href="#/${r.id}" data-route="${r.id}">${icon(r.icon)}<span>${r.label}</span></a>`).join('');
  render();

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
