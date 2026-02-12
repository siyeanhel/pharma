(function () {
      var BASE_STORAGE_KEY = 'pharma_clients_v1';
      var STORAGE_KEY = scopedKey(BASE_STORAGE_KEY);
      var clients = [];
      var editingIndex = null;

      var seedClients = [
        {
          name: 'Dr. A. Rahman',
          specialist: 'Cardiology',
          phone: '+1 555 010 1200',
          local: 'Downtown',
          addressMapLink: 'https://maps.google.com',
          clinicCabinet: 'Cabinet 12',
          hospital: 'City General Hospital',
          service: 'Outpatient'
        },
        {
          name: 'Dr. M. Khan',
          specialist: 'Dermatology',
          phone: '+1 555 010 2201',
          local: 'West End',
          addressMapLink: 'https://maps.google.com',
          clinicCabinet: 'Skin Care Clinic',
          hospital: 'St. Mary Medical Center',
          service: 'Dermatology Clinic'
        },
        {
          name: 'Dr. S. Ali',
          specialist: 'Pediatrics',
          phone: '+1 555 010 3302',
          local: 'North Point',
          addressMapLink: 'https://maps.google.com',
          clinicCabinet: 'Cabinet 7',
          hospital: 'Children\'s Health Hospital',
          service: 'Pediatric Care'
        }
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
      function toGoogleMapsUrl(value) {
        var raw = String(value || '').trim();
        if (!raw) return '';
        if (/^https?:\/\//i.test(raw)) return raw;
        return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(raw);
      }
      function toQrUrl(value) {
        return 'https://api.qrserver.com/v1/create-qr-code/?size=96x96&data=' + encodeURIComponent(value);
      }
      function setStatus(text, isError) {
        var el = qs('clientStatus');
        el.textContent = text;
        el.className = isError ? 'status error' : 'status';
      }
      function loadClients() {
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
      function saveClients() {
        window.PharmaStore.setItem(STORAGE_KEY, JSON.stringify(clients));
      }
      function getFilteredClients() {
        var field = qs('filterField').value;
        var term = String(qs('filterText').value || '').trim().toLowerCase();
        if (!term) {
          return clients.map(function (client, index) { return { client: client, index: index }; });
        }
        var keys = field === 'all'
          ? ['name', 'specialist', 'phone', 'local', 'clinicCabinet', 'hospital', 'service', 'addressMapLink']
          : [field];
        return clients
          .map(function (client, index) { return { client: client, index: index }; })
          .filter(function (item) {
            return keys.some(function (key) {
              return String(item.client[key] || '').toLowerCase().indexOf(term) !== -1;
            });
          });
      }
      function resetForm() {
        qs('clientForm').reset();
        editingIndex = null;
        qs('submitClientBtn').textContent = 'Add Client';
        qs('cancelEditBtn').hidden = true;
      }
      function startEdit(index) {
        var c = clients[index];
        if (!c) return;
        editingIndex = index;
        qs('name').value = c.name || '';
        qs('specialist').value = c.specialist || '';
        qs('phone').value = c.phone || '';
        qs('local').value = c.local || '';
        qs('addressMapLink').value = c.addressMapLink || '';
        qs('clinicCabinet').value = c.clinicCabinet || '';
        qs('hospital').value = c.hospital || '';
        qs('service').value = c.service || '';
        qs('submitClientBtn').textContent = 'Update Client';
        qs('cancelEditBtn').hidden = false;
        setStatus('Edit mode enabled.', false);
      }
      function renderClients() {
        var body = qs('clientTableBody');
        if (!clients.length) {
          body.innerHTML = '<tr><td colspan="9">No clients yet.</td></tr>';
          return;
        }
        var filtered = getFilteredClients();
        if (!filtered.length) {
          body.innerHTML = '<tr><td colspan="9">No matching clients found.</td></tr>';
          return;
        }
        body.innerHTML = filtered.map(function (item) {
          var c = item.client;
          var index = item.index;
          var mapUrl = toGoogleMapsUrl(c.addressMapLink);
          var mapCell = mapUrl
            ? '<div class="map-cell">' +
                '<a href="' + escapeHtml(mapUrl) + '" target="_blank" rel="noopener noreferrer">' +
                  '<img class="qr-code" src="' + escapeHtml(toQrUrl(mapUrl)) + '" alt="Map QR code" />' +
                '</a>' +
              '</div>'
            : '-';
          return '<tr>' +
            '<td>' + escapeHtml(c.name) + '</td>' +
            '<td>' + escapeHtml(c.specialist) + '</td>' +
            '<td>' + escapeHtml(c.phone) + '</td>' +
            '<td>' + escapeHtml(c.local) + '</td>' +
            '<td>' + mapCell + '</td>' +
            '<td>' + escapeHtml(c.clinicCabinet) + '</td>' +
            '<td>' + escapeHtml(c.hospital) + '</td>' +
            '<td>' + escapeHtml(c.service) + '</td>' +
            '<td><div class="row-actions">' +
              '<button class="btn-sm" type="button" data-action="edit" data-index="' + index + '">Edit</button>' +
              '<button class="btn-sm delete" type="button" data-action="delete" data-index="' + index + '">Delete</button>' +
            '</div></td>' +
            '</tr>';
        }).join('');
      }

      var links = document.querySelectorAll('.nav a');
      links.forEach(function (link) {
        if (link.textContent.trim() === 'Clients') {
          link.setAttribute('aria-current', 'page');
        }
      });

      var existing = loadClients();
      if (existing) {
        clients = existing;
      } else {
        clients = seedClients.slice();
        saveClients();
      }
      renderClients();
      setStatus('Client list loaded.', false);

      qs('clientForm').addEventListener('submit', function (event) {
        event.preventDefault();
        var data = new FormData(event.target);
        var client = {
          name: String(data.get('name') || '').trim(),
          specialist: String(data.get('specialist') || '').trim(),
          phone: String(data.get('phone') || '').trim(),
          local: String(data.get('local') || '').trim(),
          addressMapLink: String(data.get('addressMapLink') || '').trim(),
          clinicCabinet: String(data.get('clinicCabinet') || '').trim(),
          hospital: String(data.get('hospital') || '').trim(),
          service: String(data.get('service') || '').trim()
        };
        client.addressMapLink = toGoogleMapsUrl(client.addressMapLink);

        if (!client.name || !client.specialist || !client.phone) {
          setStatus('Name, Specialist, and Phone are required.', true);
          return;
        }

        var wasEditing = editingIndex !== null;
        if (wasEditing) {
          clients[editingIndex] = client;
        } else {
          clients.unshift(client);
        }
        renderClients();
        saveClients();
        resetForm();
        setStatus(wasEditing ? 'Client updated and saved.' : 'Client added and saved.', false);
      });

      qs('cancelEditBtn').addEventListener('click', function () {
        resetForm();
        setStatus('Edit cancelled.', false);
      });

      qs('filterText').addEventListener('input', function () {
        renderClients();
      });

      qs('filterField').addEventListener('change', function () {
        renderClients();
      });

      qs('clearFilterBtn').addEventListener('click', function () {
        qs('filterField').value = 'all';
        qs('filterText').value = '';
        renderClients();
      });

      qs('clientTableBody').addEventListener('click', function (event) {
        var btn = event.target.closest('button[data-action]');
        if (!btn) return;
        var idx = Number(btn.getAttribute('data-index'));
        if (!Number.isInteger(idx) || idx < 0 || idx >= clients.length) return;
        var action = btn.getAttribute('data-action');
        if (action === 'edit') {
          startEdit(idx);
          return;
        }
        if (action === 'delete') {
          if (!window.confirm('Delete this client?')) return;
          clients.splice(idx, 1);
          if (editingIndex !== null) {
            if (editingIndex === idx) {
              resetForm();
            } else if (editingIndex > idx) {
              editingIndex -= 1;
            }
          }
          renderClients();
          saveClients();
          setStatus('Client deleted and saved.', false);
        }
      });
    })();
