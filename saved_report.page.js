(function () {
      var BASE_DRAFT_KEY = 'pharma_daily_report_live_v2';
      var BASE_REPORT_KEY = 'pharma_daily_reports_v1';
      var reports = [];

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
      function esc(value) {
        return String(value || '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');
      }
      function setStatus(text, isError) {
        var el = qs('pageStatus');
        el.textContent = text;
        el.className = isError ? 'status error' : 'status';
      }
      function normalizeOwner(value) {
        return String(value || '').trim().toLowerCase();
      }
      function ownerFromKey(key) {
        var prefix = BASE_REPORT_KEY + '__';
        if (String(key || '').indexOf(prefix) === 0) {
          return normalizeOwner(String(key).slice(prefix.length));
        }
        return 'legacy';
      }
      function parsePoAmount(value) {
        var clean = String(value || '').replace(/[^0-9.-]/g, '');
        var n = Number(clean);
        return Number.isFinite(n) ? n : 0;
      }
      function money(v) {
        return '$' + Number(v || 0).toFixed(2);
      }
      function allReportKeys() {
        var prefix = BASE_REPORT_KEY + '__';
        var keys = [];
        for (var i = 0; i < window.PharmaStore.length(); i++) {
          var key = window.PharmaStore.key(i);
          if (!key) continue;
          if (key === BASE_REPORT_KEY || key.indexOf(prefix) === 0) {
            keys.push(key);
          }
        }
        return keys;
      }
      function loadReports() {
        var merged = [];
        var keys = allReportKeys();
        for (var k = 0; k < keys.length; k++) {
          var sourceKey = keys[k];
          var raw = window.PharmaStore.getItem(sourceKey);
          if (!raw) continue;
          var parsed = [];
          try {
            parsed = JSON.parse(raw);
          } catch (err) {
            parsed = [];
          }
          if (!Array.isArray(parsed)) continue;
          var fallbackOwner = ownerFromKey(sourceKey);
          for (var i = 0; i < parsed.length; i++) {
            var item = Object.assign({}, parsed[i] || {});
            item.owner = normalizeOwner(item.owner || fallbackOwner);
            item.__sourceKey = sourceKey;
            item.__sourceIndex = i;
            merged.push(item);
          }
        }
        merged.sort(function (a, b) {
          var ta = new Date(a.savedAt || a.date || 0).getTime();
          var tb = new Date(b.savedAt || b.date || 0).getTime();
          return tb - ta;
        });
        return merged;
      }
      function printSingleReport(rep) {
        var rows = Array.isArray(rep.rows) ? rep.rows : [];
        var poTotal = rows.reduce(function (sum, r) {
          return sum + parsePoAmount(r && r.poToday);
        }, 0);
        var rowsHtml = rows.map(function (r, i) {
          return '<tr>' +
            '<td style="text-align:center;">' + esc(String(r.no || '').trim() || String(i + 1)) + '</td>' +
            '<td>' + esc(r.name || '') + '</td>' +
            '<td style="text-align:center;">' + esc(r.specialty || '') + '</td>' +
            '<td>' + esc(r.phone || '') + '</td>' +
            '<td>' + esc(r.hospital || '') + '</td>' +
            '<td>' + esc(r.location || '') + '</td>' +
            '<td>' + esc(r.focusProducts || '') + '</td>' +
            '<td>' + esc(r.sampleUse || '') + '</td>' +
            '<td style="text-align:center;font-weight:700;color:#c31212;">' + esc(r.poToday || '$0.00') + '</td>' +
          '</tr>';
        }).join('');
        var logoSrc = window.PharmaStore.getItem('pharma_report_logo_v1__' + (rep.owner || '')) || 'grandis-logo.png';
        var logoSize = Number(window.PharmaStore.getItem('pharma_report_logo_size_v1__' + (rep.owner || '')) || 80);
        if (!Number.isFinite(logoSize) || logoSize < 30 || logoSize > 100) logoSize = 80;
        var html = '<!doctype html><html><head><meta charset="utf-8"><title>' + esc((rep.date || 'Report') + ' ' + (rep.repName || 'REP')) + '</title>' +
          '<style>' +
          '@page{size:A4 landscape;margin:6mm;}' +
          'body{font-family:"Times New Roman",serif;color:#1f2937;margin:0;-webkit-print-color-adjust:exact;print-color-adjust:exact;}' +
          'table{width:100%;border-collapse:collapse;}' +
          'th,td{border:1px solid #8a93a3;padding:5px 6px;font-size:16px;color:#1f2937;}' +
          'th{background:#e8f2ff;font-size:14px;font-weight:700;text-align:center;}' +
          '.sheet-top{display:grid;grid-template-columns:360px 1fr;border:1px solid #8a93a3;margin-bottom:10px;}' +
          '.brand{border-right:1px solid #8a93a3;min-height:140px;padding:8px;display:flex;align-items:center;justify-content:center;}' +
          '.brand img{width:' + logoSize + '%;max-width:100%;max-height:92px;height:auto;object-fit:contain;display:block;}' +
          '.brand-fallback{font-size:22px;font-weight:700;color:#1f2937;}' +
          '.meta{margin:0;border:0;height:100%;}' +
          '.meta td{font-size:20px;font-family:"Times New Roman",serif;font-weight:700;padding:6px 8px;border:1px solid #8a93a3;}' +
          '.meta-label{width:160px;text-align:right;background:#edf4ff;color:#2e3a4d;}' +
          '.meta-value{text-align:left;padding-left:12px;}' +
          '.po-red{color:#c31212;font-weight:700;text-align:center;}' +
          '.total-label{font-weight:700;text-align:right;background:#edf4ff;}' +
          '</style>' +
          '</head><body>' +
          '<div class="sheet-top"><div class="brand"><img src="' + logoSrc + '" alt="Grandis Logo" onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'block\';"><div class="brand-fallback" style="display:none;">GRANDIS PHARMA</div></div>' +
          '<table class="meta"><tr><td class="meta-label">PE:</td><td class="meta-value">' + esc(rep.peName || '') + '</td></tr><tr><td class="meta-label">Date:</td><td class="meta-value">' + esc(rep.date || '') + '</td></tr><tr><td class="meta-label">REP:</td><td class="meta-value">' + esc(rep.repName || '') + '</td></tr><tr><td class="meta-label">TEAM:</td><td class="meta-value">' + esc(rep.teamName || '') + '</td></tr></table></div>' +
          '<table><thead><tr><th style="width:58px;">No</th><th style="width:250px;">NAME</th><th style="width:130px;">SPECILATY</th><th style="width:150px;">PHONE</th><th style="width:230px;">HOSPITAL</th><th style="width:180px;">LOCATION</th><th style="width:240px;">FOCUS PRODUCTS</th><th style="width:220px;">SAMPLE USE</th><th style="width:150px;">PO TODAY</th></tr></thead><tbody>' +
          rowsHtml +
          '<tr><td colspan="8" class="total-label">TOTAL PO TODAY</td><td class="po-red" style="background:#fff7f7;">' + esc(money(poTotal)) + '</td></tr></tbody></table>' +
          '</body></html>';
        var w = window.open('', '_blank');
        if (!w) {
          setStatus('Pop-up blocked. Please allow pop-ups for printing.', true);
          return;
        }
        w.document.open();
        w.document.write(html);
        w.document.close();
        w.focus();
        w.print();
      }
      function renderReports() {
        var body = qs('reportListBody');
        if (!reports.length) {
          body.innerHTML = '<tr><td colspan="8">No saved reports yet.</td></tr>';
          setStatus('No saved reports yet.', true);
          return;
        }
        body.innerHTML = reports.map(function (rep, idx) {
          return '<tr>' +
            '<td>' + esc((rep.owner || '-').toUpperCase()) + '</td>' +
            '<td>' + esc(rep.savedAt ? new Date(rep.savedAt).toLocaleString() : '-') + '</td>' +
            '<td>' + esc(rep.date || '') + '</td>' +
            '<td>' + esc(rep.peName || '') + '</td>' +
            '<td>' + esc(rep.repName || '') + '</td>' +
            '<td>' + esc(rep.teamName || '') + '</td>' +
            '<td>' + ((rep.rows || []).length) + '</td>' +
            '<td>' +
              '<button class="btn" type="button" data-edit-row="' + idx + '">Edit</button> ' +
              '<button class="btn" type="button" data-print-row="' + idx + '">Print</button> ' +
              '<button class="btn btn-danger" type="button" data-delete-key="' + esc(rep.__sourceKey) + '" data-delete-index="' + rep.__sourceIndex + '">Delete</button>' +
            '</td>' +
          '</tr>';
        }).join('');
        setStatus('Saved daily reports loaded (all accounts): ' + reports.length, false);
      }
      function loadReportForEdit(rep) {
        var payload = {
          meta: {
            peName: rep.peName || '',
            repName: rep.repName || '',
            teamName: rep.teamName || '',
            date: rep.date || new Date().toISOString().slice(0, 10)
          },
          rows: Array.isArray(rep.rows) ? rep.rows.map(function (r) { return Object.assign({}, r || {}); }) : [],
          editContext: {
            reportId: rep.reportId || '',
            sourceKey: rep.__sourceKey || '',
            sourceIndex: Number.isInteger(rep.__sourceIndex) ? rep.__sourceIndex : -1
          },
          updatedAt: new Date().toISOString()
        };
        window.PharmaStore.setItem(scopedKey(BASE_DRAFT_KEY), JSON.stringify(payload));
        window.location.href = 'report_create.html';
      }

      qs('reportListBody').addEventListener('click', function (event) {
        var editBtn = event.target.closest('button[data-edit-row]');
        if (editBtn) {
          var editIdx = Number(editBtn.getAttribute('data-edit-row'));
          if (!Number.isInteger(editIdx) || editIdx < 0 || editIdx >= reports.length) return;
          loadReportForEdit(reports[editIdx]);
          return;
        }
        var printBtn = event.target.closest('button[data-print-row]');
        if (printBtn) {
          var printIdx = Number(printBtn.getAttribute('data-print-row'));
          if (!Number.isInteger(printIdx) || printIdx < 0 || printIdx >= reports.length) return;
          printSingleReport(reports[printIdx]);
          return;
        }
        var deleteBtn = event.target.closest('button[data-delete-key][data-delete-index]');
        if (!deleteBtn) return;
        var sourceKey = String(deleteBtn.getAttribute('data-delete-key') || '');
        var sourceIndex = Number(deleteBtn.getAttribute('data-delete-index'));
        if (!sourceKey || !Number.isInteger(sourceIndex) || sourceIndex < 0) return;
        if (!window.confirm('Delete this saved report?')) return;
        var sourceList = [];
        try {
          sourceList = JSON.parse(window.PharmaStore.getItem(sourceKey) || '[]');
        } catch (err) {
          sourceList = [];
        }
        if (!Array.isArray(sourceList) || sourceIndex >= sourceList.length) return;
        sourceList.splice(sourceIndex, 1);
        window.PharmaStore.setItem(sourceKey, JSON.stringify(sourceList));
        reports = loadReports();
        renderReports();
      });

      reports = loadReports();
      renderReports();
    })();
