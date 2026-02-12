(function () {
      var BASE_DRAFT_KEY = 'pharma_daily_report_live_v2';
      var BASE_REPORT_KEY = 'pharma_daily_reports_v1';
      var BASE_CLIENT_KEY = 'pharma_clients_v1';
      var BASE_DOCTOR_KEY = 'pharma_doctors_v1';
      var BASE_STAFF_KEY = 'pharma_staff_v1';
      var BASE_PRODUCT_KEY = 'pharma_products_v2';
      var BASE_LOGO_KEY = 'pharma_report_logo_v1';
      var BASE_LOGO_SIZE_KEY = 'pharma_report_logo_size_v1';
      var DRAFT_KEY = scopedKey(BASE_DRAFT_KEY);
      var REPORT_KEY = scopedKey(BASE_REPORT_KEY);
      var CLIENT_KEY = scopedKey(BASE_CLIENT_KEY);
      var DOCTOR_KEY = scopedKey(BASE_DOCTOR_KEY);
      var STAFF_KEY = scopedKey(BASE_STAFF_KEY);
      var PRODUCT_KEY = scopedKey(BASE_PRODUCT_KEY);
      var LOGO_KEY = scopedKey(BASE_LOGO_KEY);
      var LOGO_SIZE_KEY = scopedKey(BASE_LOGO_SIZE_KEY);
      var LEGACY_KEY_BY_SCOPED = {};
      LEGACY_KEY_BY_SCOPED[DRAFT_KEY] = BASE_DRAFT_KEY;
      LEGACY_KEY_BY_SCOPED[REPORT_KEY] = BASE_REPORT_KEY;
      LEGACY_KEY_BY_SCOPED[CLIENT_KEY] = BASE_CLIENT_KEY;
      LEGACY_KEY_BY_SCOPED[DOCTOR_KEY] = BASE_DOCTOR_KEY;
      LEGACY_KEY_BY_SCOPED[STAFF_KEY] = BASE_STAFF_KEY;
      LEGACY_KEY_BY_SCOPED[PRODUCT_KEY] = BASE_PRODUCT_KEY;
      LEGACY_KEY_BY_SCOPED[LOGO_KEY] = BASE_LOGO_KEY;
      LEGACY_KEY_BY_SCOPED[LOGO_SIZE_KEY] = BASE_LOGO_SIZE_KEY;
      var MIN_ROWS = 1;
      var rows = [];
      var clientSource = [];
      var doctorSource = [];
      var doctorByName = {};
      var staffSource = [];
      var productNames = [];
      var saveTimer = null;
      var CURRENT_OWNER = currentUserKeySuffix();
      var activeEditContext = null;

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
      function readScopedWithLegacy(key) {
        var raw = window.PharmaStore.getItem(key);
        if (raw) return raw;
        var legacyKey = LEGACY_KEY_BY_SCOPED[key];
        if (!legacyKey) return '';
        var legacyRaw = window.PharmaStore.getItem(legacyKey);
        if (!legacyRaw) return '';
        window.PharmaStore.setItem(key, legacyRaw);
        return legacyRaw;
      }
      function readStoredString(key, fallback) {
        var raw = readScopedWithLegacy(key);
        return raw || fallback;
      }
      function normalizeOwner(value) {
        return String(value || '').trim().toLowerCase();
      }
      function reportId() {
        return 'daily_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
      }
      function ensureSavedMeta(item) {
        var copy = Object.assign({}, item || {});
        if (!copy.reportId) copy.reportId = reportId();
        copy.owner = normalizeOwner(copy.owner);
        return copy;
      }
      function isOwnReport(item) {
        return normalizeOwner(item && item.owner) === CURRENT_OWNER;
      }
      function ownReports() {
        return loadJson(REPORT_KEY).map(ensureSavedMeta).filter(isOwnReport);
      }
      function esc(v) {
        return String(v || '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');
      }
      function setStatus(text, isError) {
        var el = qs('reportStatus');
        el.textContent = text;
        el.className = isError ? 'status error' : 'status';
      }
      function nowText() {
        return new Date().toLocaleTimeString();
      }
      function markAutoSaved() {
        setStatus('Auto-saved at ' + nowText(), false);
      }
      function loadJson(key) {
        try {
          var raw = readScopedWithLegacy(key);
          if (!raw) return [];
          var parsed = JSON.parse(raw);
          return Array.isArray(parsed) ? parsed : [];
        } catch (err) {
          return [];
        }
      }
      function normalizeName(v) {
        return String(v || '').trim().toLowerCase();
      }
      function loadObject(key) {
        try {
          var raw = readScopedWithLegacy(key);
          if (!raw) return null;
          var parsed = JSON.parse(raw);
          return parsed && typeof parsed === 'object' ? parsed : null;
        } catch (err) {
          return null;
        }
      }
      function rowNo(i) { return i + 1; }
      function emptyRow() {
        return {
          no: '',
          name: '',
          specialty: '',
          phone: '',
          hospital: '',
          location: '',
          focusProducts: '',
          sampleUse: '',
          poToday: ''
        };
      }
      function ensureRows() {
        while (rows.length < MIN_ROWS) rows.push(emptyRow());
      }
      function seedInitialRows() {
        if (!rows.length) {
          for (var i = 0; i < 8; i += 1) rows.push(emptyRow());
        }
      }
      function parsePoAmount(value) {
        var clean = String(value || '').replace(/[^0-9.-]/g, '');
        var n = Number(clean);
        return Number.isFinite(n) ? n : 0;
      }
      function formatMoney(n) {
        var amount = Number(n || 0);
        return '$' + amount.toFixed(2);
      }
      function hasRowContent(r) {
        return !!(
          String(r.no || '').trim() ||
          String(r.name || '').trim() ||
          String(r.specialty || '').trim() ||
          String(r.phone || '').trim() ||
          String(r.hospital || '').trim() ||
          String(r.location || '').trim() ||
          String(r.focusProducts || '').trim() ||
          String(r.sampleUse || '').trim() ||
          parsePoAmount(r.poToday) > 0
        );
      }
      function currentMeta() {
        return {
          peName: qs('peName').value.trim(),
          repName: qs('repName').value.trim(),
          teamName: qs('teamName').value.trim(),
          date: qs('reportDate').value
        };
      }
      function saveDraft() {
        var payload = {
          meta: currentMeta(),
          rows: rows.map(function (r) { return Object.assign({}, r); }),
          updatedAt: new Date().toISOString()
        };
        if (activeEditContext && activeEditContext.sourceKey) {
          payload.editContext = {
            reportId: String(activeEditContext.reportId || ''),
            sourceKey: String(activeEditContext.sourceKey || ''),
            sourceIndex: Number.isInteger(activeEditContext.sourceIndex) ? activeEditContext.sourceIndex : -1
          };
        }
        window.PharmaStore.setItem(DRAFT_KEY, JSON.stringify(payload));
      }
      function queueAutoSave() {
        if (saveTimer) clearTimeout(saveTimer);
        saveTimer = setTimeout(function () {
          saveDraft();
          markAutoSaved();
        }, 180);
      }
      function renderList(id, items) {
        var el = qs(id);
        if (!el) return;
        el.innerHTML = items.map(function (v) {
          return '<option value="' + esc(v) + '"></option>';
        }).join('');
      }
      function renderPoSummary() {
        var total = rows.reduce(function (sum, r) {
          return sum + parsePoAmount(r.poToday);
        }, 0);
        var foot = qs('workTableFoot');
        var totalBox = qs('poTotalAmount');
        if (foot) {
          foot.innerHTML = '<tr>' +
            '<td colspan="9" style="text-align:right;font-weight:700;background:#f6faf9;">TOTAL PO TODAY</td>' +
            '<td class="col-po" style="background:#fff5f5;">' + esc(formatMoney(total)) + '</td>' +
          '</tr>';
        }
        if (totalBox) totalBox.textContent = formatMoney(total);
      }
      function saveReportSnapshot() {
        var meta = currentMeta();
        var nonEmptyRows = rows.filter(hasRowContent).map(function (r) { return Object.assign({}, r); });
        if (!meta.peName || !meta.repName || !meta.date) {
          setStatus('PE, REP and Date are required before Save Report.', true);
          return;
        }
        if (!nonEmptyRows.length) {
          setStatus('Please enter at least one row before Save Report.', true);
          return;
        }
        if (activeEditContext && activeEditContext.sourceKey) {
          var updateKey = String(activeEditContext.sourceKey || '');
          var updateList = [];
          try {
            updateList = JSON.parse(window.PharmaStore.getItem(updateKey) || '[]');
          } catch (err) {
            updateList = [];
          }
          if (!Array.isArray(updateList)) updateList = [];
          var targetIndex = -1;
          if (activeEditContext.reportId) {
            targetIndex = updateList.findIndex(function (item) {
              return String((item && item.reportId) || '') === String(activeEditContext.reportId);
            });
          }
          if (targetIndex < 0 && Number.isInteger(activeEditContext.sourceIndex) && activeEditContext.sourceIndex >= 0 && activeEditContext.sourceIndex < updateList.length) {
            targetIndex = activeEditContext.sourceIndex;
          }
          if (targetIndex < 0) {
            setStatus('Update target not found. Re-open from Saved Reports and try again.', true);
            return;
          }
          var prev = Object.assign({}, updateList[targetIndex] || {});
          updateList[targetIndex] = {
            reportId: prev.reportId || activeEditContext.reportId || reportId(),
            owner: normalizeOwner(prev.owner || CURRENT_OWNER),
            savedAt: prev.savedAt || new Date().toISOString(),
            updatedAt: new Date().toISOString(),
            date: meta.date,
            peName: meta.peName,
            repName: meta.repName,
            teamName: meta.teamName,
            rows: nonEmptyRows
          };
          window.PharmaStore.setItem(updateKey, JSON.stringify(updateList));
          setStatus('Report updated successfully. Open Saved Reports to view.', false);
          return;
        }
        var list = loadJson(REPORT_KEY);
        list.push({
          reportId: reportId(),
          owner: CURRENT_OWNER,
          savedAt: new Date().toISOString(),
          date: meta.date,
          peName: meta.peName,
          repName: meta.repName,
          teamName: meta.teamName,
          rows: nonEmptyRows
        });
        window.PharmaStore.setItem(REPORT_KEY, JSON.stringify(list));
        setStatus('Report saved successfully. Open Saved Reports to view.', false);
      }
      function clearGridColumns() {
        if (!window.confirm('Clear all table columns in current report?')) return;
        if (!rows.length) {
          seedInitialRows();
        }
        rows = rows.map(function () { return emptyRow(); });
        ensureRows();
        renderRows();
        queueAutoSave();
        setStatus('All table columns cleared.', false);
      }
      function renderRows() {
        var body = qs('workTableBody');
        ensureRows();
        body.innerHTML = rows.map(function (r, i) {
          function cell(field, listId, cls) {
            var klass = cls ? ('cell-input ' + cls) : 'cell-input';
            if (field === 'name') {
              var listAttr = listId ? (' list="' + listId + '"') : '';
              return '<td><input class="' + klass + '" data-row="' + i + '" data-field="' + field + '"' + listAttr + ' value="' + esc(r[field] || '') + '" /></td>';
            }
            if (field === 'focusProducts' || field === 'sampleUse') {
              return '<td><textarea class="' + klass + '" data-row="' + i + '" data-field="' + field + '" data-product-mention="1">' + esc(r[field] || '') + '</textarea></td>';
            }
            return '<td><textarea class="' + klass + '" data-row="' + i + '" data-field="' + field + '">' + esc(r[field] || '') + '</textarea></td>';
          }
          return '<tr>' +
            cell('no') +
            cell('name', 'clientNameList') +
            cell('specialty') +
            cell('phone') +
            cell('hospital') +
            cell('location') +
            cell('focusProducts', 'productNameList') +
            cell('sampleUse', 'productNameList') +
            cell('poToday', null, 'po-input') +
            '<td class="col-action no-print"><button class="row-del-btn" type="button" data-row-delete="' + i + '">Delete</button></td>' +
          '</tr>';
        }).join('');
        renderPoSummary();
      }
      function getDoctorMatchByName(name) {
        var key = normalizeName(name);
        if (!key) return null;
        return doctorByName[key] || null;
      }
      function applyDoctorToRow(rowIndex, doc) {
        if (!doc || !rows[rowIndex]) return;
        rows[rowIndex].specialty = doc.specialty || '';
        rows[rowIndex].phone = doc.phone || '';
        rows[rowIndex].hospital = doc.hospital || '';
        rows[rowIndex].location = doc.location || '';
      }
      function buildDoctorData() {
        var rawDoctors = loadJson(DOCTOR_KEY);
        var mappedDoctors = rawDoctors.map(function (d) {
          return {
            name: String((d && d.name) || '').trim(),
            specialty: String((d && (d.specialty || d.specialist)) || '').trim(),
            phone: String((d && d.phone) || '').trim(),
            hospital: String((d && d.hospital) || '').trim(),
            location: String((d && (d.location || d.local)) || '').trim()
          };
        }).filter(function (d) { return !!d.name; });
        var mappedClients = clientSource.map(function (c) {
          return {
            name: String((c && c.name) || '').trim(),
            specialty: String((c && (c.specialty || c.specialist)) || '').trim(),
            phone: String((c && c.phone) || '').trim(),
            hospital: String((c && c.hospital) || '').trim(),
            location: String((c && (c.location || c.local)) || '').trim()
          };
        }).filter(function (d) { return !!d.name; });
        doctorSource = mappedDoctors.concat(mappedClients);
        doctorByName = {};
        doctorSource.forEach(function (d) {
          var key = normalizeName(d.name);
          if (!key) return;
          if (!doctorByName[key]) doctorByName[key] = d;
        });
      }
      function applyLogo(src) {
        var logo = qs('reportLogo');
        var fallback = qs('reportBrandFallback');
        if (!logo || !fallback) return;
        logo.style.display = '';
        fallback.style.display = 'none';
        logo.src = src || 'grandis-logo.png';
      }
      function applyLogoSize(sizePct) {
        var n = Number(sizePct);
        if (!Number.isFinite(n)) n = 80;
        if (n < 30) n = 30;
        if (n > 100) n = 100;
        var logo = qs('reportLogo');
        var range = qs('logoSizeRange');
        var txt = qs('logoSizeValue');
        if (logo) logo.style.width = n + '%';
        if (range) range.value = String(n);
        if (txt) txt.textContent = n + '%';
        window.PharmaStore.setItem(LOGO_SIZE_KEY, String(n));
        return n;
      }
      function normalizePoValue(value) {
        var v = String(value || '').trim();
        if (!v) return '';
        return v;
      }
      function printCurrentReport(metaOverride, rowsOverride) {
        var meta = metaOverride || currentMeta();
        var printTitle = ((meta.date || 'Report') + ' ' + (meta.repName || 'REP')).trim();
        var sourceRows = Array.isArray(rowsOverride) ? rowsOverride : rows;
        var printRows = sourceRows.filter(hasRowContent);
        var printTotal = printRows.reduce(function (sum, r) {
          return sum + parsePoAmount(r.poToday);
        }, 0);
        var rowsHtml = printRows.map(function (r, i) {
          return '<tr>' +
            '<td style="text-align:center;">' + esc(String(r.no || '').trim() || String(i + 1)) + '</td>' +
            '<td>' + esc(r.name) + '</td>' +
            '<td style="text-align:center;">' + esc(r.specialty) + '</td>' +
            '<td>' + esc(r.phone) + '</td>' +
            '<td>' + esc(r.hospital) + '</td>' +
            '<td>' + esc(r.location) + '</td>' +
            '<td>' + esc(r.focusProducts) + '</td>' +
            '<td>' + esc(r.sampleUse) + '</td>' +
            '<td style="text-align:center;font-weight:700;color:#c31212;">' + esc(r.poToday || '$0.00') + '</td>' +
          '</tr>';
        }).join('');

        var logoSrc = readStoredString(LOGO_KEY, 'grandis-logo.png');
        var logoSize = Number(readStoredString(LOGO_SIZE_KEY, 80));
        if (!Number.isFinite(logoSize) || logoSize < 30 || logoSize > 100) logoSize = 80;
        var html = '<!doctype html><html><head><meta charset="utf-8"><title>' + esc(printTitle) + '</title>' +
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
          '<table class="meta"><tr><td class="meta-label">PE:</td><td class="meta-value">' + esc(meta.peName) + '</td></tr><tr><td class="meta-label">Date:</td><td class="meta-value">' + esc(meta.date) + '</td></tr><tr><td class="meta-label">REP:</td><td class="meta-value">' + esc(meta.repName) + '</td></tr><tr><td class="meta-label">TEAM:</td><td class="meta-value">' + esc(meta.teamName) + '</td></tr></table></div>' +
          '<table><thead><tr><th style="width:58px;">No</th><th style="width:250px;">NAME</th><th style="width:130px;">SPECILATY</th><th style="width:150px;">PHONE</th><th style="width:230px;">HOSPITAL</th><th style="width:180px;">LOCATION</th><th style="width:240px;">FOCUS PRODUCTS</th><th style="width:220px;">SAMPLE USE</th><th style="width:150px;">PO TODAY</th></tr></thead><tbody>' + rowsHtml + '<tr><td colspan="8" class="total-label">TOTAL PO TODAY</td><td class="po-red" style="background:#fff7f7;">' + esc(formatMoney(printTotal)) + '</td></tr></tbody></table>' +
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
      function renderRepSuggest() {
        var q = qs('repName').value.trim().toLowerCase();
        var host = qs('repSuggestBox');
        if (!host) return;
        if (!q) {
          host.hidden = true;
          host.innerHTML = '';
          return;
        }
        var list = staffSource.filter(function (s) { return s.toLowerCase().indexOf(q) !== -1; }).slice(0, 8);
        if (!list.length) {
          host.hidden = true;
          host.innerHTML = '';
          return;
        }
        host.innerHTML = list.map(function (name, i) {
          return '<div class="suggest-item" data-rep-index="' + i + '">' + esc(name) + '</div>';
        }).join('');
        host.dataset.items = JSON.stringify(list);
        host.hidden = false;
      }
      var repWrap = document.createElement('div');
      repWrap.className = 'suggest-wrap';
      var repInput = qs('repName');
      repInput.parentNode.insertBefore(repWrap, repInput);
      repWrap.appendChild(repInput);
      var repSuggestBox = document.createElement('div');
      repSuggestBox.id = 'repSuggestBox';
      repSuggestBox.className = 'suggest-box';
      repSuggestBox.hidden = true;
      repWrap.appendChild(repSuggestBox);
      var productMentionBox = document.createElement('div');
      productMentionBox.id = 'productMentionBox';
      productMentionBox.className = 'suggest-box';
      productMentionBox.style.position = 'fixed';
      productMentionBox.style.zIndex = '1200';
      productMentionBox.hidden = true;
      document.body.appendChild(productMentionBox);
      var mentionTarget = null;
      var mentionStart = 0;

      function hideProductMention() {
        productMentionBox.hidden = true;
        productMentionBox.innerHTML = '';
        mentionTarget = null;
        mentionStart = 0;
      }
      function mentionCandidates(input) {
        var text = String(input.value || '');
        var caret = Number.isInteger(input.selectionStart) ? input.selectionStart : text.length;
        var before = text.slice(0, caret);
        var splitAt = Math.max(before.lastIndexOf(','), before.lastIndexOf('\n'));
        var start = splitAt + 1;
        var query = before.slice(start).trim().toLowerCase();
        var list = productNames.filter(function (name) {
          return !query || String(name || '').toLowerCase().indexOf(query) !== -1;
        }).slice(0, 8);
        return { list: list, start: start, caret: caret };
      }
      function positionProductMention(input) {
        var rect = input.getBoundingClientRect();
        productMentionBox.style.left = Math.round(rect.left) + 'px';
        productMentionBox.style.top = Math.round(rect.bottom + 4) + 'px';
        productMentionBox.style.width = Math.round(rect.width) + 'px';
      }
      function showProductMention(input) {
        if (!input || !productNames.length) {
          hideProductMention();
          return;
        }
        var cand = mentionCandidates(input);
        if (!cand.list.length) {
          hideProductMention();
          return;
        }
        mentionTarget = input;
        mentionStart = cand.start;
        productMentionBox.innerHTML = cand.list.map(function (name) {
          return '<div class="suggest-item" data-product-name="' + esc(name) + '">' + esc(name) + '</div>';
        }).join('');
        positionProductMention(input);
        productMentionBox.hidden = false;
      }
      function insertProductMention(name) {
        if (!mentionTarget) return;
        var value = String(mentionTarget.value || '');
        var caret = Number.isInteger(mentionTarget.selectionStart) ? mentionTarget.selectionStart : value.length;
        var before = value.slice(0, mentionStart);
        var after = value.slice(caret);
        var prefix = before;
        if (prefix && !/[,\n]\s*$/.test(prefix)) prefix += ', ';
        var needsTailSep = after && !/^[,\n]/.test(after);
        var inserted = prefix + name + (needsTailSep ? ', ' : '') + after;
        mentionTarget.value = inserted;
        var pos = (prefix + name + (needsTailSep ? ', ' : '')).length;
        mentionTarget.focus();
        mentionTarget.setSelectionRange(pos, pos);
        mentionTarget.dispatchEvent(new Event('input', { bubbles: true }));
        showProductMention(mentionTarget);
      }

      repInput.addEventListener('input', renderRepSuggest);
      repSuggestBox.addEventListener('click', function (event) {
        var row = event.target.closest('.suggest-item[data-rep-index]');
        if (!row) return;
        var idx = Number(row.getAttribute('data-rep-index'));
        var list = JSON.parse(repSuggestBox.dataset.items || '[]');
        if (!Number.isInteger(idx) || idx < 0 || idx >= list.length) return;
        repInput.value = list[idx];
        repSuggestBox.hidden = true;
        queueAutoSave();
      });
      productMentionBox.addEventListener('click', function (event) {
        var item = event.target.closest('.suggest-item[data-product-name]');
        if (!item) return;
        insertProductMention(String(item.getAttribute('data-product-name') || '').trim());
      });

      document.addEventListener('click', function (event) {
        if (!event.target.closest('.suggest-wrap')) {
          repSuggestBox.hidden = true;
        }
        if (!event.target.closest('#productMentionBox') && !event.target.closest('[data-product-mention]')) {
          hideProductMention();
        }
      });
      window.addEventListener('resize', function () {
        if (mentionTarget && !productMentionBox.hidden) positionProductMention(mentionTarget);
      });
      qs('workTableBody').addEventListener('input', function (event) {
        var input = event.target.closest('.cell-input');
        if (!input) return;
        var rowIndex = Number(input.getAttribute('data-row'));
        var field = input.getAttribute('data-field');
        if (!Number.isInteger(rowIndex) || rowIndex < 0 || rowIndex >= rows.length || !field) return;
        rows[rowIndex][field] = input.value;
        if (field === 'name') {
          var match = getDoctorMatchByName(input.value);
          if (match) {
            applyDoctorToRow(rowIndex, match);
            renderRows();
          }
        }
        if (field === 'focusProducts' || field === 'sampleUse') {
          showProductMention(input);
        } else {
          hideProductMention();
        }
        renderPoSummary();
        queueAutoSave();
      });
      qs('workTableBody').addEventListener('focusin', function (event) {
        var mentionInput = event.target.closest('textarea.cell-input[data-product-mention]');
        if (!mentionInput) return;
        showProductMention(mentionInput);
      });
      qs('workTableBody').addEventListener('keydown', function (event) {
        var mentionInput = event.target.closest('textarea.cell-input[data-product-mention]');
        if (!mentionInput) return;
        if (event.key === 'Escape') {
          hideProductMention();
          return;
        }
        if (event.key === 'Enter' && !productMentionBox.hidden) {
          var first = productMentionBox.querySelector('.suggest-item[data-product-name]');
          if (!first) return;
          event.preventDefault();
          insertProductMention(String(first.getAttribute('data-product-name') || '').trim());
        }
      });
      qs('workTableBody').addEventListener('blur', function (event) {
        var input = event.target.closest('.cell-input');
        if (!input) return;
        if (input.getAttribute('data-field') === 'name') {
          var idxByName = Number(input.getAttribute('data-row'));
          if (Number.isInteger(idxByName) && idxByName >= 0 && idxByName < rows.length) {
            var pick = getDoctorMatchByName(input.value);
            if (pick) {
              rows[idxByName].name = pick.name;
              applyDoctorToRow(idxByName, pick);
              renderRows();
              queueAutoSave();
              return;
            }
          }
        }
        if (input.classList.contains('po-input')) {
          var rowIndex = Number(input.getAttribute('data-row'));
          if (!Number.isInteger(rowIndex) || rowIndex < 0 || rowIndex >= rows.length) return;
          rows[rowIndex].poToday = normalizePoValue(input.value);
          renderPoSummary();
          queueAutoSave();
        }
      }, true);
      qs('workTableBody').addEventListener('click', function (event) {
        var delBtn = event.target.closest('button[data-row-delete]');
        if (!delBtn) return;
        var rowIndex = Number(delBtn.getAttribute('data-row-delete'));
        if (!Number.isInteger(rowIndex) || rowIndex < 0 || rowIndex >= rows.length) return;
        rows.splice(rowIndex, 1);
        renderRows();
        queueAutoSave();
        setStatus('Row deleted.', false);
      });
      qs('addGridRowBtn').addEventListener('click', function () {
        rows.push(emptyRow());
        renderRows();
        queueAutoSave();
      });
      qs('saveSnapshotBtn').addEventListener('click', function () {
        saveReportSnapshot();
      });
      qs('clearColumnsBtn').addEventListener('click', function () {
        clearGridColumns();
      });
      qs('printCurrentBtn').addEventListener('click', function () {
        printCurrentReport();
      });
      qs('uploadLogoBtn').addEventListener('click', function () {
        qs('logoUploadInput').click();
      });
      qs('logoUploadInput').addEventListener('change', function (event) {
        var file = event.target.files && event.target.files[0];
        if (!file) return;
        var reader = new FileReader();
        reader.onload = function () {
          var result = String(reader.result || '');
          if (!result) return;
          window.PharmaStore.setItem(LOGO_KEY, result);
          applyLogo(result);
          queueAutoSave();
        };
        reader.readAsDataURL(file);
      });
      qs('resetLogoBtn').addEventListener('click', function () {
        window.PharmaStore.removeItem(LOGO_KEY);
        applyLogo('grandis-logo.png');
        applyLogoSize(80);
        queueAutoSave();
      });
      qs('logoSizeRange').addEventListener('input', function () {
        applyLogoSize(this.value);
        queueAutoSave();
      });
      ['peName', 'reportDate', 'repName', 'teamName'].forEach(function (id) {
        var el = qs(id);
        if (!el) return;
        el.addEventListener('input', queueAutoSave);
      });

      var links = document.querySelectorAll('.nav a');
      links.forEach(function (link) {
        if (link.textContent.trim() === 'Report') {
          link.setAttribute('aria-current', 'page');
        }
      });

      clientSource = loadJson(CLIENT_KEY);
      buildDoctorData();
      staffSource = loadJson(STAFF_KEY).map(function (s) { return String((s && s.name) || '').trim(); }).filter(Boolean);
      productNames = loadJson(PRODUCT_KEY)
        .map(function (p) { return String((p && p.name) || '').trim(); })
        .filter(Boolean)
        .filter(function (name, idx, arr) { return arr.indexOf(name) === idx; });
      renderList('clientNameList', doctorSource.map(function (d) { return String((d && d.name) || '').trim(); }).filter(Boolean));
      renderList('productNameList', productNames);

      var draft = loadObject(DRAFT_KEY);
      if (draft && draft.meta && Array.isArray(draft.rows)) {
        qs('peName').value = draft.meta.peName || 'DR. HEL SIYEAN';
        qs('reportDate').value = draft.meta.date || new Date().toISOString().slice(0, 10);
        qs('repName').value = draft.meta.repName || '';
        qs('teamName').value = draft.meta.teamName || '';
        rows = draft.rows.map(function (r) { return Object.assign(emptyRow(), r || {}); });
        if (draft.editContext && typeof draft.editContext === 'object') {
          activeEditContext = {
            reportId: String(draft.editContext.reportId || ''),
            sourceKey: String(draft.editContext.sourceKey || ''),
            sourceIndex: Number(draft.editContext.sourceIndex)
          };
          if (!Number.isInteger(activeEditContext.sourceIndex)) activeEditContext.sourceIndex = -1;
          qs('saveSnapshotBtn').textContent = 'Update Report';
        }
      } else {
        var legacy = ownReports();
        var latest = legacy.length ? legacy[legacy.length - 1] : null;
        if (latest && latest.rows) {
          qs('peName').value = latest.peName || 'DR. HEL SIYEAN';
          qs('reportDate').value = latest.date || new Date().toISOString().slice(0, 10);
          qs('repName').value = latest.repName || '';
          qs('teamName').value = latest.teamName || '';
          rows = latest.rows.map(function (r) { return Object.assign(emptyRow(), r || {}); });
        } else {
          qs('reportDate').value = new Date().toISOString().slice(0, 10);
          rows = [];
        }
      }
      applyLogo(readStoredString(LOGO_KEY, 'grandis-logo.png'));
      applyLogoSize(readStoredString(LOGO_SIZE_KEY, 80));
      seedInitialRows();
      renderRows();
      saveDraft();
      setStatus('Excel mode ready. Type in cells and auto-save is ON.', false);
    })();
