(function () {
      function qs(id) { return document.getElementById(id); }
      function esc(value) {
        return String(value || '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');
      }
      function setStatus(text, isError) {
        var el = qs('adminStatus');
        el.textContent = text || '';
        el.className = isError ? 'status error' : 'status';
      }
      function usernameSuffix(username) {
        return String(username || '').trim().toLowerCase();
      }
      function scopedKey(base, username) {
        return base + '__' + usernameSuffix(username);
      }
      function parseJson(raw, fallback) {
        try {
          if (!raw) return fallback;
          var parsed = JSON.parse(raw);
          return parsed == null ? fallback : parsed;
        } catch (err) {
          return fallback;
        }
      }
      function countList(baseKey, username) {
        var data = parseJson(window.PharmaStore.getItem(scopedKey(baseKey, username)), []);
        return Array.isArray(data) ? data.length : 0;
      }
      function countPlan(baseKey, username) {
        var data = parseJson(window.PharmaStore.getItem(scopedKey(baseKey, username)), {});
        if (!data || typeof data !== 'object' || Array.isArray(data)) {
          return { months: 0, rows: 0 };
        }
        var months = Object.keys(data);
        var rows = months.reduce(function (sum, m) {
          var monthRows = data[m];
          return sum + (Array.isArray(monthRows) ? monthRows.length : 0);
        }, 0);
        return { months: months.length, rows: rows };
      }

      async function renderUsersAndSummary() {
        if (!window.PharmaAuth) return;
        var session = await window.PharmaAuth.getSession();
        if (!session || !window.PharmaAuth.isAdmin(session)) {
          setStatus('Admin access required.', true);
          return;
        }

        var userRes = await window.PharmaAuth.getUsers();
        if (!userRes || !userRes.ok) {
          setStatus((userRes && userRes.message) || 'Could not load users.', true);
          return;
        }
        var users = Array.isArray(userRes.users) ? userRes.users : [];
        if (!users.length) {
          qs('userRows').innerHTML = '<tr><td colspan="3">No users found.</td></tr>';
          qs('summaryRows').innerHTML = '<tr><td colspan="9">No users found.</td></tr>';
          setStatus('No users found.', true);
          return;
        }

        qs('userRows').innerHTML = users.map(function (u) {
          return '<tr>' +
            '<td>' + esc(u.username) + '</td>' +
            '<td>' + esc(u.role || 'user') + '</td>' +
            '<td>' + esc(u.createdAt || '-') + '</td>' +
          '</tr>';
        }).join('');

        qs('summaryRows').innerHTML = users.map(function (u) {
          var plan = countPlan('pharma_plan_work_monthly_v1', u.username);
          return '<tr>' +
            '<td>' + esc(u.username) + '</td>' +
            '<td>' + countList('pharma_clients_v1', u.username) + '</td>' +
            '<td>' + countList('pharma_products_v2', u.username) + '</td>' +
            '<td>' + countList('pharma_staff_v1', u.username) + '</td>' +
            '<td>' + countList('pharma_delivery_v1', u.username) + '</td>' +
            '<td>' + countList('pharma_invoice_reports_v1', u.username) + '</td>' +
            '<td>' + countList('pharma_daily_reports_v1', u.username) + '</td>' +
            '<td>' + plan.months + '</td>' +
            '<td>' + plan.rows + '</td>' +
          '</tr>';
        }).join('');

        setStatus('Admin data loaded.', false);
      }

      qs('createUserForm').addEventListener('submit', async function (event) {
        event.preventDefault();
        if (!window.PharmaAuth || !window.PharmaAuth.createUser) return;
        var username = qs('newUsername').value;
        var password = qs('newPassword').value;
        var role = qs('newRole').value || 'user';
        var res = await window.PharmaAuth.createUser(username, password, role);
        setStatus((res && res.message) || 'Request failed.', !(res && res.ok));
        if (res && res.ok) {
          qs('newUsername').value = '';
          qs('newPassword').value = '';
          qs('newRole').value = 'user';
          await renderUsersAndSummary();
        }
      });

      renderUsersAndSummary();
    })();
