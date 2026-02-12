(function () {
      var BASE_STORAGE_KEY = 'pharma_staff_v1';
      var STORAGE_KEY = scopedKey(BASE_STORAGE_KEY);
      var staff = [];
      var editingIndex = null;

      var seedStaff = [
        { name: 'Rahim Uddin', team: 'Sales', gender: 'Male', phone: '+1 555 013 4401', email: 'rahim@pharmasystem.local' },
        { name: 'Shila Akter', team: 'Accounts', gender: 'Female', phone: '+1 555 013 4402', email: 'shila@pharmasystem.local' },
        { name: 'Tanvir Hasan', team: 'Operations', gender: 'Male', phone: '+1 555 013 4403', email: 'tanvir@pharmasystem.local' }
      ];

      function qs(id) { return document.getElementById(id); }
      function currentUserKeySuffix() {
        try {
          var raw = window.PharmaStore.getItem('pharma_auth_session_v1');
          if (!raw) return 'guest';
          var parsed = JSON.parse(raw);
          var username = String((parsed && parsed.username) || '').trim().toLowerCase();
          return username || 'guest';
        } catch (err) {
          return 'guest';
        }
      }
      function scopedKey(base) {
        return base + '__' + currentUserKeySuffix();
      }
      function escapeHtml(value) {
        return String(value || '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');
      }
      function setStatus(text, isError) {
        var el = qs('staffStatus');
        el.textContent = text;
        el.className = isError ? 'status error' : 'status';
      }
      function loadStaff() {
        try {
          var raw = window.PharmaStore.getItem(STORAGE_KEY);
          if (!raw) {
            var legacy = window.PharmaStore.getItem(BASE_STORAGE_KEY);
            if (!legacy) return null;
            window.PharmaStore.setItem(STORAGE_KEY, legacy);
            raw = legacy;
          }
          if (!raw) return null;
          var parsed = JSON.parse(raw);
          return Array.isArray(parsed) ? parsed : null;
        } catch (err) {
          return null;
        }
      }
      function saveStaff() {
        window.PharmaStore.setItem(STORAGE_KEY, JSON.stringify(staff));
      }
      function resetForm() {
        qs('staffForm').reset();
        editingIndex = null;
        qs('submitStaffBtn').textContent = 'Add Staff';
        qs('cancelEditBtn').hidden = true;
      }
      function startEdit(index) {
        var s = staff[index];
        if (!s) return;
        editingIndex = index;
        qs('name').value = s.name || '';
        qs('team').value = s.team || '';
        qs('gender').value = s.gender || '';
        qs('phone').value = s.phone || '';
        qs('email').value = s.email || '';
        qs('submitStaffBtn').textContent = 'Update Staff';
        qs('cancelEditBtn').hidden = false;
        setStatus('Edit mode enabled.', false);
      }
      function renderStaff() {
        var body = qs('staffTableBody');
        if (!staff.length) {
          body.innerHTML = '<tr><td colspan="6">No staff yet.</td></tr>';
          return;
        }
        body.innerHTML = staff.map(function (s, index) {
          return '<tr>' +
            '<td>' + escapeHtml(s.name) + '</td>' +
            '<td>' + escapeHtml(s.team) + '</td>' +
            '<td>' + escapeHtml(s.gender) + '</td>' +
            '<td>' + escapeHtml(s.phone) + '</td>' +
            '<td>' + escapeHtml(s.email) + '</td>' +
            '<td><div class="row-actions">' +
              '<button class="btn-sm" type="button" data-action="edit" data-index="' + index + '">Edit</button>' +
              '<button class="btn-sm delete" type="button" data-action="delete" data-index="' + index + '">Delete</button>' +
            '</div></td>' +
            '</tr>';
        }).join('');
      }

      var links = document.querySelectorAll('.nav a');
      links.forEach(function (link) {
        if (link.textContent.trim() === 'Staff') {
          link.setAttribute('aria-current', 'page');
        }
      });

      var existing = loadStaff();
      if (existing) {
        staff = existing;
      } else {
        staff = seedStaff.slice();
        saveStaff();
      }
      renderStaff();
      setStatus('Staff list loaded.', false);

      qs('staffForm').addEventListener('submit', function (event) {
        event.preventDefault();
        var data = new FormData(event.target);
        var entry = {
          name: String(data.get('name') || '').trim(),
          team: String(data.get('team') || '').trim(),
          gender: String(data.get('gender') || '').trim(),
          phone: String(data.get('phone') || '').trim(),
          email: String(data.get('email') || '').trim()
        };

        if (!entry.name || !entry.team || !entry.gender || !entry.phone || !entry.email) {
          setStatus('All fields are required.', true);
          return;
        }

        var wasEditing = editingIndex !== null;
        if (wasEditing) {
          staff[editingIndex] = entry;
        } else {
          staff.push(entry);
        }
        saveStaff();
        renderStaff();
        resetForm();
        setStatus(wasEditing ? 'Staff updated and saved.' : 'Staff added and saved.', false);
      });

      qs('cancelEditBtn').addEventListener('click', function () {
        resetForm();
        setStatus('Edit cancelled.', false);
      });

      qs('staffTableBody').addEventListener('click', function (event) {
        var btn = event.target.closest('button[data-action]');
        if (!btn) return;
        var idx = Number(btn.getAttribute('data-index'));
        if (!Number.isInteger(idx) || idx < 0 || idx >= staff.length) return;
        var action = btn.getAttribute('data-action');
        if (action === 'edit') {
          startEdit(idx);
          return;
        }
        if (action === 'delete') {
          if (!window.confirm('Delete this staff?')) return;
          staff.splice(idx, 1);
          if (editingIndex !== null) {
            if (editingIndex === idx) {
              resetForm();
            } else if (editingIndex > idx) {
              editingIndex -= 1;
            }
          }
          saveStaff();
          renderStaff();
          setStatus('Staff deleted and saved.', false);
        }
      });
    })();
