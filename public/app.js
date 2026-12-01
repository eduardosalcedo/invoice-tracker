const view = document.getElementById('view');
const messageEl = document.getElementById('message');

// ---------- helpers ----------
function el(tag, attrs, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else node.setAttribute(k, v);
  }
  for (const c of children.flat()) node.append(c instanceof Node ? c : document.createTextNode(c ?? ''));
  return node;
}

function showMessage(text, type) {
  messageEl.textContent = text || '';
  messageEl.className = type || '';
}

// Integer cents -> "$1,234.50"
function money(cents) {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(cents);
  const dollars = Math.floor(abs / 100).toLocaleString('en-US');
  return `${sign}$${dollars}.${String(abs % 100).padStart(2, '0')}`;
}

// Dollar text -> integer cents without floating-point math. Returns null if invalid.
function toCents(text) {
  const t = String(text).trim();
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const [d, c = ''] = t.split('.');
  return Number(d) * 100 + Number(c.padEnd(2, '0'));
}

async function api(path, options) {
  let res;
  try {
    res = await fetch(path, {
      headers: { 'Content-Type': 'application/json' },
      ...options,
      body: options && options.body ? JSON.stringify(options.body) : undefined,
    });
  } catch (e) {
    throw new Error('Cannot reach the server. Is it running?');
  }
  let data = null;
  try { data = await res.json(); } catch (e) { /* no body */ }
  if (!res.ok) throw new Error((data && data.error) || `Request failed (${res.status}).`);
  return data;
}

function statusBadge(status) {
  return el('span', { class: 'status status-' + status.split(' ')[0] }, status);
}

function loading() {
  view.replaceChildren(el('p', { class: 'muted' }, 'Loading...'));
}

async function withButton(btn, fn) {
  btn.disabled = true;
  try { await fn(); } finally { btn.disabled = false; }
}

// ---------- screens ----------
async function clientsScreen() {
  loading();
  const clients = await api('/api/clients');
  const input = el('input', { name: 'name', maxlength: '100', placeholder: 'e.g. Acme Design' });
  const btn = el('button', { type: 'submit' }, 'Add client');
  const form = el('form', {
    onsubmit: (e) => {
      e.preventDefault();
      withButton(btn, async () => {
        try {
          const c = await api('/api/clients', { method: 'POST', body: { name: input.value } });
          await render();
          showMessage(`Client "${c.name}" added.`, 'success');
        } catch (err) {
          showMessage(err.message, 'error');
        }
      });
    },
  }, el('label', {}, 'Client name', input), btn);

  const list = clients.length
    ? el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, 'ID'), el('th', {}, 'Name'))),
        el('tbody', {}, clients.map((c) => el('tr', {}, el('td', {}, c.id), el('td', {}, c.name)))))
    : el('p', { class: 'muted' }, 'No clients yet. Add your first client above.');

  view.replaceChildren(
    el('h2', {}, 'Clients'),
    el('div', { class: 'card' }, form),
    el('div', { class: 'card' }, list)
  );
}

async function invoicesScreen() {
  loading();
  const [clients, invoices] = await Promise.all([api('/api/clients'), api('/api/invoices')]);

  const clientSel = el('select', { name: 'client' },
    el('option', { value: '' }, 'Choose client'),
    clients.map((c) => el('option', { value: c.id }, c.name)));
  const desc = el('input', { name: 'description', maxlength: '200' });
  const amount = el('input', { name: 'amount', inputmode: 'decimal', placeholder: '600.00', size: '10' });
  const issue = el('input', { name: 'issue', type: 'date' });
  const due = el('input', { name: 'due', type: 'date' });
  const btn = el('button', { type: 'submit' }, 'Create invoice');
  const form = el('form', {
    onsubmit: (e) => {
      e.preventDefault();
      withButton(btn, async () => {
        const cents = toCents(amount.value);
        if (cents === null || cents === 0) {
          showMessage('Enter the amount in dollars, for example 600.00.', 'error');
          return;
        }
        try {
          const inv = await api('/api/invoices', {
            method: 'POST',
            body: {
              client_id: clientSel.value ? Number(clientSel.value) : null,
              description: desc.value,
              amount_cents: cents,
              issue_date: issue.value,
              due_date: due.value,
            },
          });
          await render();
          showMessage(`Invoice #${inv.id} created for ${inv.client_name}.`, 'success');
        } catch (err) {
          showMessage(err.message, 'error');
        }
      });
    },
  },
    el('label', {}, 'Client', clientSel),
    el('label', {}, 'Description', desc),
    el('label', {}, 'Amount ($)', amount),
    el('label', {}, 'Issue date', issue),
    el('label', {}, 'Due date', due),
    btn);

  const formCard = clients.length
    ? el('div', { class: 'card' }, el('h3', {}, 'New invoice'), form)
    : el('div', { class: 'card' }, el('p', { class: 'muted' }, 'Add a client first (Clients screen) before creating an invoice.'));

  const list = invoices.length
    ? el('table', {},
        el('thead', {}, el('tr', {},
          ['#', 'Client', 'Description', 'Due'].map((h) => el('th', {}, h)),
          ['Amount', 'Paid', 'Balance'].map((h) => el('th', { class: 'num' }, h)),
          el('th', {}, 'Status'), el('th', {}, ''))),
        el('tbody', {}, invoices.map((i) => el('tr', {},
          el('td', {}, i.id), el('td', {}, i.client_name), el('td', {}, i.description), el('td', {}, i.due_date),
          el('td', { class: 'num' }, money(i.amount_cents)),
          el('td', { class: 'num' }, money(i.paid_cents)),
          el('td', { class: 'num' }, money(i.balance_cents)),
          el('td', {}, statusBadge(i.status)),
          el('td', {}, el('a', { href: '#/invoices/' + i.id }, 'Open'))))))
    : el('p', { class: 'muted' }, 'No invoices yet.');

  view.replaceChildren(el('h2', {}, 'Invoices'), formCard, el('div', { class: 'card' }, list));
}

async function invoiceDetailScreen(id) {
  loading();
  let inv;
  try {
    inv = await api('/api/invoices/' + id);
  } catch (err) {
    view.replaceChildren(el('h2', {}, 'Invoice'), el('p', {}, el('a', { href: '#/invoices' }, 'Back to invoices')));
    showMessage(err.message, 'error');
    return;
  }

  const amount = el('input', { name: 'payment', inputmode: 'decimal', placeholder: '200.00', size: '10' });
  const date = el('input', { name: 'paid_date', type: 'date' });
  const btn = el('button', { type: 'submit' }, 'Record payment');
  const form = el('form', {
    onsubmit: (e) => {
      e.preventDefault();
      withButton(btn, async () => {
        const cents = toCents(amount.value);
        if (cents === null || cents === 0) {
          showMessage('Enter the payment in dollars, for example 200.00.', 'error');
          return;
        }
        try {
          const body = { amount_cents: cents };
          if (date.value) body.paid_date = date.value;
          const updated = await api(`/api/invoices/${id}/payments`, { method: 'POST', body });
          await render();
          showMessage(`Payment recorded. Balance is now ${money(updated.balance_cents)} (${updated.status}).`, 'success');
        } catch (err) {
          showMessage(err.message, 'error');
        }
      });
    },
  }, el('label', {}, 'Payment ($)', amount), el('label', {}, 'Date (optional)', date), btn);

  const payments = inv.payments.length
    ? el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, 'Date'), el('th', { class: 'num' }, 'Amount'))),
        el('tbody', {}, inv.payments.map((p) => el('tr', {}, el('td', {}, p.paid_date), el('td', { class: 'num' }, money(p.amount_cents))))))
    : el('p', { class: 'muted' }, 'No payments recorded yet.');

  view.replaceChildren(
    el('p', {}, el('a', { href: '#/invoices' }, 'Back to invoices')),
    el('h2', {}, `Invoice #${inv.id}: ${inv.description}`),
    el('div', { class: 'card' },
      el('p', {}, `Client: ${inv.client_name}`),
      el('p', {}, `Issued ${inv.issue_date}, due ${inv.due_date}`),
      el('p', {}, `Amount ${money(inv.amount_cents)}, paid ${money(inv.paid_cents)}, balance ${money(inv.balance_cents)} `, statusBadge(inv.status))),
    el('div', { class: 'card' }, el('h3', {}, 'Record payment'),
      inv.balance_cents > 0 ? form : el('p', { class: 'muted' }, 'This invoice is fully paid.')),
    el('div', { class: 'card' }, el('h3', {}, 'Payment history'), payments)
  );
}

async function summaryScreen() {
  loading();
  const s = await api('/api/summary');
  const tile = (label, cents) => el('div', { class: 'card' }, el('div', { class: 'muted' }, label), el('div', { class: 'big' }, money(cents)));
  const byClient = s.by_client.length
    ? el('table', {}, el('thead', {}, el('tr', {}, el('th', {}, 'Client'), el('th', { class: 'num' }, 'Unpaid balance'))),
        el('tbody', {}, s.by_client.map((c) => el('tr', {}, el('td', {}, c.client_name), el('td', { class: 'num' }, money(c.unpaid_cents))))))
    : el('p', { class: 'muted' }, 'No clients yet.');
  view.replaceChildren(
    el('h2', {}, 'Summary'),
    el('div', { class: 'totals' }, tile('Total invoiced', s.invoiced_cents), tile('Total paid', s.paid_cents), tile('Total unpaid', s.unpaid_cents)),
    el('div', { class: 'card', style: 'margin-top:20px' }, el('h3', {}, 'Unpaid by client'), byClient)
  );
}

// ---------- routing ----------
async function render() {
  const hash = location.hash || '#/clients';
  const parts = hash.slice(2).split('/');
  document.querySelectorAll('nav a').forEach((a) => a.classList.toggle('active', a.dataset.nav === parts[0]));
  try {
    if (parts[0] === 'invoices' && parts[1]) await invoiceDetailScreen(parts[1]);
    else if (parts[0] === 'invoices') await invoicesScreen();
    else if (parts[0] === 'summary') await summaryScreen();
    else await clientsScreen();
  } catch (err) {
    view.replaceChildren();
    showMessage(err.message, 'error');
  }
}

window.addEventListener('hashchange', () => { showMessage(''); render(); });
render();
