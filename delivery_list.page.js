(function () {
      var BASE_STORAGE_KEY = 'pharma_delivery_v1';
      var STORAGE_KEY = scopedKey(BASE_STORAGE_KEY);
      var deliveries = [];
      var editingIndex = null;

      var seedDeliveries = [
        { name: 'Rina Das', team: 'Dispatch', gender: 'Female', phone: '+1 555 022 1101', email: 'rina@pharmasystem.local' },
        { name: 'Kamal Roy', team: 'Transport', gender: 'Male', phone: '+1 555 022 1102', email: 'kamal@pharmasystem.local' },
        { name: 'Nila Khan', team: 'Logistics', gender: 'Female', phone: '+1 555 022 1103', email: 'nila@pharmasystem.local' }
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
        var el = qs('deliveryStatus');
        el.textContent = text;
        el.className = isError ? 'status error' : 'status';
      }
      function loadDeliveries() {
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
      function saveDeliveries() {
        window.PharmaStore.setItem(STORAGE_KEY, JSON.stringify(deliveries));
      }
      function resetForm() {
        qs('deliveryForm').reset();
        editingIndex = null;
        qs('submitDeliveryBtn').textContent = 'Add Delivery';
        qs('cancelEditBtn').hidden = true;
      }
      function startEdit(index) {
        var d = deliveries[index];
        if (!d) return;
        editingIndex = index;
        qs('name').value = d.name || '';
        qs('team').value = d.team || '';
        qs('gender').value = d.gender || '';
        qs('phone').value = d.phone || '';
        qs('email').value = d.email || '';
        qs('submitDeliveryBtn').textContent = 'Update Delivery';
        qs('cancelEditBtn').hidden = false;
        setStatus('Edit mode enabled.', false);
      }
      function renderDeliveries() {
        var body = qs('deliveryTableBody');
        if (!deliveries.length) {
          body.innerHTML = '<tr><td colspan="6">No delivery records yet.</td></tr>';
          return;
        }
        body.innerHTML = deliveries.map(function (d, index) {
          return '<tr>' +
            '<td>' + escapeHtml(d.name) + '</td>' +
            '<td>' + escapeHtml(d.team) + '</td>' +
            '<td>' + escapeHtml(d.gender) + '</td>' +
            '<td>' + escapeHtml(d.phone) + '</td>' +
            '<td>' + escapeHtml(d.email) + '</td>' +
            '<td><div class="row-actions">' +
              '<button class="btn-sm" type="button" data-action="edit" data-index="' + index + '">Edit</button>' +
              '<button class="btn-sm delete" type="button" data-action="delete" data-index="' + index + '">Delete</button>' +
            '</div></td>' +
            '</tr>';
        }).join('');
      }

      var links = document.querySelectorAll('.nav a');
      links.forEach(function (link) {
        if (link.textContent.trim() === 'Deliveries') {
          link.setAttribute('aria-current', 'page');
        }
      });

      var existing = loadDeliveries();
      if (existing) {
        deliveries = existing;
      } else {
        deliveries = seedDeliveries.slice();
        saveDeliveries();
      }
      renderDeliveries();
      setStatus('Delivery list loaded.', false);

      qs('deliveryForm').addEventListener('submit', function (event) {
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
          deliveries[editingIndex] = entry;
        } else {
          deliveries.push(entry);
        }
        saveDeliveries();
        renderDeliveries();
        resetForm();
        setStatus(wasEditing ? 'Delivery updated and saved.' : 'Delivery added and saved.', false);
      });

      qs('cancelEditBtn').addEventListener('click', function () {
        resetForm();
        setStatus('Edit cancelled.', false);
      });

      qs('deliveryTableBody').addEventListener('click', function (event) {
        var btn = event.target.closest('button[data-action]');
        if (!btn) return;
        var idx = Number(btn.getAttribute('data-index'));
        if (!Number.isInteger(idx) || idx < 0 || idx >= deliveries.length) return;
        var action = btn.getAttribute('data-action');
        if (action === 'edit') {
          startEdit(idx);
          return;
        }
        if (action === 'delete') {
          if (!window.confirm('Delete this delivery record?')) return;
          deliveries.splice(idx, 1);
          if (editingIndex !== null) {
            if (editingIndex === idx) {
              resetForm();
            } else if (editingIndex > idx) {
              editingIndex -= 1;
            }
          }
          saveDeliveries();
          renderDeliveries();
          setStatus('Delivery deleted and saved.', false);
        }
      });
    })();
