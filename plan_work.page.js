(function () {
      var BASE_STORAGE_KEY = "pharma_plan_work_monthly_v1";
      var BASE_CLIENT_KEY = "pharma_clients_v1";
      var BASE_PRODUCT_KEY = "pharma_products_v2";
      var BASE_STAFF_KEY = "pharma_staff_v1";
      var STORAGE_KEY = scopedKey(BASE_STORAGE_KEY);
      var CLIENT_KEY = scopedKey(BASE_CLIENT_KEY);
      var PRODUCT_KEY = scopedKey(BASE_PRODUCT_KEY);
      var STAFF_KEY = scopedKey(BASE_STAFF_KEY);
      var LEGACY_KEY_BY_SCOPED = {};
      LEGACY_KEY_BY_SCOPED[STORAGE_KEY] = BASE_STORAGE_KEY;
      LEGACY_KEY_BY_SCOPED[CLIENT_KEY] = BASE_CLIENT_KEY;
      LEGACY_KEY_BY_SCOPED[PRODUCT_KEY] = BASE_PRODUCT_KEY;
      LEGACY_KEY_BY_SCOPED[STAFF_KEY] = BASE_STAFF_KEY;
      var FIELD_KEYS = [
        "repMr",
        "name",
        "specialist",
        "phone",
        "local",
        "clinicCabinet",
        "hospital",
        "samplePlan",
        "productInterest"
      ];
      var PERIODS = ["Morning", "Evening"];
      var DEFAULT_ROWS_BY_PERIOD = { Morning: 10, Evening: 5 };
      var plansByMonth = {};
      var activeMonth = "";
      var activeRows = [];
      var saveTimer = null;
      var clients = [];
      var products = [];
      var staff = [];
      var selectedEditor = null;

      function qs(id) { return document.getElementById(id); }
      function currentUserKeySuffix() {
        try {
          var raw = window.PharmaStore.getItem("pharma_auth_session_v1");
          if (!raw) return "guest";
          var parsed = JSON.parse(raw);
          var username = String((parsed && parsed.username) || "").trim().toLowerCase();
          return username || "guest";
        } catch (err) {
          return "guest";
        }
      }
      function scopedKey(base) {
        return base + "__" + currentUserKeySuffix();
      }
      function readScopedWithLegacy(key) {
        var raw = window.PharmaStore.getItem(key);
        if (raw) return raw;
        var legacyKey = LEGACY_KEY_BY_SCOPED[key];
        if (!legacyKey) return "";
        var legacyRaw = window.PharmaStore.getItem(legacyKey);
        if (!legacyRaw) return "";
        window.PharmaStore.setItem(key, legacyRaw);
        return legacyRaw;
      }
      function esc(value) {
        return String(value || "")
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;")
          .replace(/'/g, "&#39;");
      }
      function setStatus(text, isError) {
        var el = qs("planStatus");
        el.textContent = text;
        el.className = isError ? "status error" : "status";
        layoutLockedPlanWork();
      }
      function layoutLockedPlanWork() {
        var topbar = document.querySelector(".topbar");
        var panel = document.querySelector(".panel");
        var sticky = document.querySelector(".panel-sticky");
        var sheet = document.querySelector(".sheet-wrap");
        if (!topbar || !panel || !sticky || !sheet) return;
        var topbarH = Math.ceil(topbar.getBoundingClientRect().height || 74);
        var panelRect = panel.getBoundingClientRect();
        sticky.style.top = topbarH + "px";
        sticky.style.left = Math.round(panelRect.left) + "px";
        sticky.style.width = Math.round(panelRect.width) + "px";
        var stickyH = Math.ceil(sticky.getBoundingClientRect().height || 190);
        sheet.style.top = (topbarH + stickyH + 8) + "px";
        sheet.style.left = Math.round(panelRect.left) + "px";
        sheet.style.width = Math.round(panelRect.width) + "px";
      }
      function loadStorage() {
        try {
          var raw = readScopedWithLegacy(STORAGE_KEY);
          if (!raw) return {};
          var parsed = JSON.parse(raw);
          return parsed && typeof parsed === "object" ? parsed : {};
        } catch (err) {
          return {};
        }
      }
      function loadArray(key) {
        try {
          var raw = readScopedWithLegacy(key);
          if (!raw) return [];
          var parsed = JSON.parse(raw);
          return Array.isArray(parsed) ? parsed : [];
        } catch (err) {
          return [];
        }
      }
      function saveStorage() {
        window.PharmaStore.setItem(STORAGE_KEY, JSON.stringify(plansByMonth));
      }
      function uniqueValues(list) {
        var seen = {};
        var out = [];
        list.forEach(function (v) {
          var value = String(v || "").trim();
          if (!value) return;
          var key = value.toUpperCase();
          if (seen[key]) return;
          seen[key] = true;
          out.push(value);
        });
        return out;
      }
      function setDatalist(id, values) {
        var host = qs(id);
        host.innerHTML = uniqueValues(values).map(function (v) {
          return '<option value="' + esc(v) + '"></option>';
        }).join("");
      }
      function rebuildMentions() {
        setDatalist("clientNameOptions", clients.map(function (c) { return c && c.name; }));
        setDatalist("clientSpecialistOptions", clients.map(function (c) { return c && c.specialist; }));
        setDatalist("clientPhoneOptions", clients.map(function (c) { return c && c.phone; }));
        setDatalist("clientLocalOptions", clients.map(function (c) { return c && c.local; }));
        setDatalist("clientClinicOptions", clients.map(function (c) { return c && c.clinicCabinet; }));
        setDatalist("clientHospitalOptions", clients.map(function (c) { return c && c.hospital; }));
        setDatalist("productOptions", products.map(function (p) { return p && p.name; }));
        setDatalist("staffOptions", staff.map(function (s) { return s && s.name; }));
      }
      function findClientByName(nameText) {
        var target = String(nameText || "").trim().toUpperCase();
        if (!target) return null;
        for (var i = 0; i < clients.length; i++) {
          var c = clients[i];
          if (String(c && c.name || "").trim().toUpperCase() === target) return c;
        }
        return null;
      }
      function rowHasContent(row) {
        if (!row) return false;
        return FIELD_KEYS.some(function (key) {
          return String(row[key] || "").trim() !== "";
        });
      }
      function cloneStyle(style) {
        if (!style || typeof style !== "object") return {};
        return {
          fontSize: style.fontSize || "",
          color: style.color || "",
          align: style.align || "",
          bold: !!style.bold
        };
      }
      function styleToInline(style) {
        var s = cloneStyle(style);
        var css = [];
        if (s.color) css.push("color:" + s.color);
        if (s.align) css.push("text-align:" + s.align);
        if (s.bold) css.push("font-weight:700");
        return css.join(";");
      }
      function getRowFieldStyle(row, field) {
        if (!row || !row.styles || typeof row.styles !== "object") return {};
        return cloneStyle(row.styles[field]);
      }
      function setRowFieldStyle(row, field, style) {
        if (!row) return;
        row.styles = row.styles && typeof row.styles === "object" ? row.styles : {};
        row.styles[field] = cloneStyle(style);
      }
      function clearRowFieldStyle(row, field) {
        if (!row || !row.styles || typeof row.styles !== "object") return;
        delete row.styles[field];
      }
      function getStyleFromPanel() {
        var colorEl = qs("styleColor");
        var alignEl = qs("styleAlign");
        var boldEl = qs("styleBold");
        if (!colorEl || !alignEl || !boldEl) {
          return { fontSize: "", color: "", align: "right", bold: false };
        }
        return {
          fontSize: "",
          color: colorEl.value || "",
          align: alignEl.value || "right",
          bold: !!boldEl.checked
        };
      }
      function applyStyleToPanel(style) {
        var fontEl = qs("styleFontSize");
        var colorEl = qs("styleColor");
        var alignEl = qs("styleAlign");
        var boldEl = qs("styleBold");
        if (!fontEl || !colorEl || !alignEl || !boldEl) return;
        var s = cloneStyle(style);
        fontEl.value = "12";
        colorEl.value = s.color || "#17324c";
        alignEl.value = s.align || "right";
        boldEl.checked = !!s.bold;
      }
      function setStyleTargetText(text) {
        var el = qs("styleTargetText");
        if (!el) return;
        el.textContent = text;
      }
      function clearSelectedEditorMark() {
        var prev = document.querySelector(".sheet-editor-selected");
        if (prev) prev.classList.remove("sheet-editor-selected");
      }
      function markSelectedEditorInDom() {
        clearSelectedEditorMark();
        if (!selectedEditor) return;
        var target = null;
        if (selectedEditor.kind === "row") {
          target = qs("planBody").querySelector('[data-index="' + selectedEditor.index + '"][data-field="' + selectedEditor.field + '"]');
        } else if (selectedEditor.kind === "period") {
          target = qs("planBody").querySelector('.period-rep[data-date="' + selectedEditor.date + '"][data-period="' + selectedEditor.period + '"]');
        }
        if (target) target.classList.add("sheet-editor-selected");
      }
      function focusSelectedEditor() {
        if (!selectedEditor) return;
        var target = null;
        if (selectedEditor.kind === "row") {
          target = qs("planBody").querySelector('[data-index="' + selectedEditor.index + '"][data-field="' + selectedEditor.field + '"]');
        } else if (selectedEditor.kind === "period") {
          target = qs("planBody").querySelector('.period-rep[data-date="' + selectedEditor.date + '"][data-period="' + selectedEditor.period + '"]');
        }
        if (!target) return;
        target.focus();
        markSelectedEditorInDom();
      }
      function updateSelectedEditor(meta) {
        selectedEditor = meta || null;
        if (!selectedEditor) {
          applyStyleToPanel({});
          setStyleTargetText("Select a cell first, then apply style.");
          clearSelectedEditorMark();
          return;
        }
        if (selectedEditor.kind === "row") {
          var row = activeRows[selectedEditor.index];
          if (!row) {
            selectedEditor = null;
            return;
          }
          applyStyleToPanel(getRowFieldStyle(row, selectedEditor.field));
          setStyleTargetText("Selected: " + selectedEditor.field + " (row " + (selectedEditor.index + 1) + ")");
          return;
        }
        if (selectedEditor.kind === "period") {
          var match = activeRows.find(function (r) {
            return r.date === selectedEditor.date && r.period === selectedEditor.period;
          });
          applyStyleToPanel(getRowFieldStyle(match, "repMr"));
          setStyleTargetText("Selected: REP/MR (" + selectedEditor.period + " - " + formatDisplayDate(selectedEditor.date) + ")");
        }
        markSelectedEditorInDom();
      }
      function visibleRowIndices() {
        var out = [];
        var i = 0;
        while (i < activeRows.length) {
          var date = activeRows[i].date;
          var period = activeRows[i].period;
          var group = [];
          while (
            i < activeRows.length &&
            activeRows[i].date === date &&
            activeRows[i].period === period
          ) {
            group.push(i);
            i += 1;
          }
          var filled = group.filter(function (idx) { return rowHasContent(activeRows[idx]); });
          var explicit = group.filter(function (idx) { return !!activeRows[idx].explicitVisible; });
          if (filled.length || explicit.length) {
            var include = {};
            filled.forEach(function (idx) { include[idx] = true; });
            explicit.forEach(function (idx) { include[idx] = true; });
            group.forEach(function (idx) {
              if (include[idx]) out.push(idx);
            });
          } else if (group.length) {
            out.push(group[0]);
          }
        }
        return out;
      }
      function applyClientDataToRow(row, client) {
        if (!row || !client) return false;
        row.specialist = client.specialist || row.specialist || "";
        row.phone = client.phone || row.phone || "";
        row.local = client.local || row.local || "";
        row.clinicCabinet = client.clinicCabinet || row.clinicCabinet || "";
        row.hospital = client.hospital || row.hospital || "";
        return true;
      }
      function refreshSavedMonthOptions(selectedValue) {
        var select = qs("savedMonthSelect");
        if (!select) return;
        var months = Object.keys(plansByMonth).sort();
        if (!months.length) {
          select.innerHTML = '<option value="">No saved months</option>';
          select.value = "";
          return;
        }
        select.innerHTML = months.map(function (m) {
          return '<option value="' + esc(m) + '">' + esc(m) + '</option>';
        }).join("");
        if (selectedValue && months.indexOf(selectedValue) !== -1) {
          select.value = selectedValue;
        } else {
          select.value = months[months.length - 1];
        }
      }
      function formatDate(dateObj) {
        var y = dateObj.getFullYear();
        var m = String(dateObj.getMonth() + 1).padStart(2, "0");
        var d = String(dateObj.getDate()).padStart(2, "0");
        return y + "-" + m + "-" + d;
      }
      function formatDisplayDate(dateText) {
        var d = new Date(dateText + "T00:00:00");
        if (Number.isNaN(d.getTime())) return dateText;
        return d.getFullYear() + " " + d.toLocaleDateString("en-US", { month: "short" }) + " " + d.getDate();
      }
      function formatMonthDisplay(monthText) {
        var p = String(monthText || "").split("-");
        if (p.length !== 2) return monthText || "-";
        var y = Number(p[0]);
        var m = Number(p[1]);
        if (!Number.isInteger(y) || !Number.isInteger(m)) return monthText || "-";
        var d = new Date(y, m - 1, 1);
        return d.toLocaleDateString("en-US", { month: "long", year: "numeric" });
      }
      function updatePrintHeader() {
        var now = new Date();
        var monthName = formatMonthDisplay(activeMonth || qs("monthPicker").value);
        qs("printTitleText").textContent = "Monthly Report - " + monthName;
        qs("printMonthText").textContent = monthName;
        qs("printGeneratedText").textContent = now.getFullYear() + " " +
          now.toLocaleDateString("en-US", { month: "short" }) + " " +
          now.getDate();
      }
      function dayLabel(dateObj) {
        return dateObj.toLocaleDateString("en-US", { weekday: "short" });
      }
      function weekLabelFromDate(dateText) {
        var d = new Date(dateText + "T00:00:00");
        if (Number.isNaN(d.getTime())) return "Weekly 1";
        var weekNo = Math.ceil(d.getDate() / 7);
        return "Weekly " + String(weekNo);
      }
      function toDateFromMonth(monthText, day) {
        var parts = String(monthText || "").split("-");
        if (parts.length !== 2) return null;
        var year = Number(parts[0]);
        var month = Number(parts[1]);
        if (!Number.isInteger(year) || !Number.isInteger(month)) return null;
        return new Date(year, month - 1, day);
      }
      function monthDayCount(monthText) {
        var parts = String(monthText || "").split("-");
        if (parts.length !== 2) return 0;
        var year = Number(parts[0]);
        var month = Number(parts[1]);
        if (!Number.isInteger(year) || !Number.isInteger(month)) return 0;
        return new Date(year, month, 0).getDate();
      }
      function emptyRow(dateText, period) {
        return {
          date: dateText,
          period: period || "Morning",
          explicitVisible: false,
          repMr: "",
          name: "",
          specialist: "",
          phone: "",
          local: "",
          clinicCabinet: "",
          hospital: "",
          samplePlan: "",
          productInterest: "",
          styles: {}
        };
      }
      function blankMonthRows(monthText) {
        var totalDays = monthDayCount(monthText);
        var rows = [];
        for (var day = 1; day <= totalDays; day++) {
          var dateObj = toDateFromMonth(monthText, day);
          var dateText = formatDate(dateObj);
          PERIODS.forEach(function (period) {
            var count = DEFAULT_ROWS_BY_PERIOD[period] || 5;
            for (var i = 0; i < count; i++) {
              rows.push(emptyRow(dateText, period));
            }
          });
        }
        return rows;
      }
      function monthRows(monthText) {
        var existing = Array.isArray(plansByMonth[monthText]) ? plansByMonth[monthText] : [];
        var byDatePeriod = {};
        existing.forEach(function (row) {
          if (!row || !row.date) return;
          var period = row.period === "Evening" ? "Evening" : "Morning";
          var key = row.date + "|" + period;
          if (!byDatePeriod[key]) byDatePeriod[key] = [];
          byDatePeriod[key].push({
            date: row.date,
            period: period,
            explicitVisible: !!row.explicitVisible,
            repMr: row.repMr || "",
            name: row.name || "",
            specialist: row.specialist || "",
            phone: row.phone || "",
            local: row.local || "",
            clinicCabinet: row.clinicCabinet || "",
            hospital: row.hospital || "",
            samplePlan: row.samplePlan || "",
            productInterest: row.productInterest || "",
            styles: row.styles && typeof row.styles === "object" ? row.styles : {}
          });
        });

        var baseDays = blankMonthRows(monthText);
        var rows = [];
        var used = {};
        baseDays.forEach(function (baseRow) {
          var key = baseRow.date + "|" + baseRow.period;
          if (used[key]) return;
          used[key] = true;
          var periodRows = byDatePeriod[key];
          if (Array.isArray(periodRows) && periodRows.length) {
            periodRows.forEach(function (r) { rows.push(r); });
          } else {
            var count = DEFAULT_ROWS_BY_PERIOD[baseRow.period] || 5;
            for (var i = 0; i < count; i++) {
              rows.push(emptyRow(baseRow.date, baseRow.period));
            }
          }
        });
        return rows;
      }
      function renderRows() {
        var body = qs("planBody");
        if (!activeRows.length) {
          body.innerHTML = '<tr><td colspan="13" style="padding:10px;">No rows generated.</td></tr>';
          return;
        }
        var visible = visibleRowIndices();
        if (!visible.length) {
          body.innerHTML = '<tr><td colspan="13" style="padding:10px;">No rows to show.</td></tr>';
          return;
        }
        var html = "";
        for (var v = 0; v < visible.length; v++) {
          var index = visible[v];
          var row = activeRows[index];
          var prev = v > 0 ? activeRows[visible[v - 1]] : null;
          var isFirstOfDate = !prev || prev.date !== row.date;
          var isFirstOfPeriod = !prev || prev.date !== row.date || prev.period !== row.period;
          var dateCells = "";
          var periodCell = "";
          if (isFirstOfDate) {
            var span = 1;
            while (
              v + span < visible.length &&
              activeRows[visible[v + span]].date === row.date
            ) {
              span += 1;
            }
            var dateObj = new Date(row.date + "T00:00:00");
            dateCells =
              '<td rowspan="' + span + '" style="text-align:center;font-weight:700;padding:8px 6px;">' + esc(weekLabelFromDate(row.date)) + "</td>" +
              '<td class="col-date" rowspan="' + span + '">' + esc(formatDisplayDate(row.date)) + "</td>" +
              '<td class="col-day" rowspan="' + span + '">' + esc(dayLabel(dateObj)) + "</td>";
          }
          if (isFirstOfPeriod) {
            var periodSpan = 1;
            while (
              v + periodSpan < visible.length &&
              activeRows[visible[v + periodSpan]].date === row.date &&
              activeRows[visible[v + periodSpan]].period === row.period
            ) {
              periodSpan += 1;
            }
            periodCell =
              '<td class="col-period entry-cell" rowspan="' + periodSpan + '">' +
                '<div class="period-cell-wrap">' +
                  '<div class="period-title">' + esc(row.period || "Morning") + "</div>" +
                  '<textarea class="period-rep cell-textarea" data-period-rep="1" data-date="' + esc(row.date) + '" data-period="' + esc(row.period || "Morning") + '" data-field="repMr" style="' + esc(styleToInline(getRowFieldStyle(row, "repMr"))) + '" placeholder="REP/MR">' + esc(row.repMr || "") + "</textarea>" +
                  '<div class="period-tools">' +
                    '<button class="btn-mini" type="button" data-period-action="add" data-date="' + esc(row.date) + '" data-period="' + esc(row.period || "Morning") + '">+ Row</button>' +
                    '<button class="btn-mini danger" type="button" data-period-action="remove" data-date="' + esc(row.date) + '" data-period="' + esc(row.period || "Morning") + '">- Row</button>' +
                  "</div>" +
                "</div>" +
              "</td>";
          }

          html += "<tr>" +
            dateCells +
            periodCell +
            '<td class="entry-cell"><input class="cell-input" list="clientNameOptions" data-index="' + index + '" data-field="name" style="' + esc(styleToInline(getRowFieldStyle(row, "name"))) + '" value="' + esc(row.name) + '" /></td>' +
            '<td class="entry-cell"><textarea class="cell-textarea" data-index="' + index + '" data-field="specialist" style="' + esc(styleToInline(getRowFieldStyle(row, "specialist"))) + '">' + esc(row.specialist) + "</textarea></td>" +
            '<td class="entry-cell"><input class="cell-input" list="clientPhoneOptions" data-index="' + index + '" data-field="phone" style="' + esc(styleToInline(getRowFieldStyle(row, "phone"))) + '" value="' + esc(row.phone) + '" /></td>' +
            '<td class="entry-cell"><textarea class="cell-textarea" data-index="' + index + '" data-field="local" style="' + esc(styleToInline(getRowFieldStyle(row, "local"))) + '">' + esc(row.local) + "</textarea></td>" +
            '<td class="entry-cell"><textarea class="cell-textarea" data-index="' + index + '" data-field="clinicCabinet" style="' + esc(styleToInline(getRowFieldStyle(row, "clinicCabinet"))) + '">' + esc(row.clinicCabinet) + "</textarea></td>" +
            '<td class="entry-cell"><textarea class="cell-textarea" data-index="' + index + '" data-field="hospital" style="' + esc(styleToInline(getRowFieldStyle(row, "hospital"))) + '">' + esc(row.hospital) + "</textarea></td>" +
            '<td class="entry-cell"><textarea class="cell-textarea" data-index="' + index + '" data-field="samplePlan" style="' + esc(styleToInline(getRowFieldStyle(row, "samplePlan"))) + '">' + esc(row.samplePlan) + "</textarea></td>" +
            '<td class="entry-cell"><textarea class="cell-textarea" data-index="' + index + '" data-field="productInterest" style="' + esc(styleToInline(getRowFieldStyle(row, "productInterest"))) + '">' + esc(row.productInterest) + "</textarea></td>" +
            '<td><div class="row-actions">' +
              '<button class="btn-mini danger" type="button" data-action="remove" data-index="' + index + '">Delete</button>' +
            "</div></td>" +
          "</tr>";
        }
        body.innerHTML = html;
        autoSizeTextareas();
        markSelectedEditorInDom();
      }
      function autoSizeTextareas() {
        var areas = qs("planBody").querySelectorAll("textarea.cell-textarea");
        areas.forEach(function (area) {
          area.style.height = "auto";
          area.style.height = Math.max(48, area.scrollHeight) + "px";
        });
      }
      function findLastIndexOfDatePeriod(dateText, period) {
        var last = -1;
        for (var i = 0; i < activeRows.length; i++) {
          if (activeRows[i].date === dateText && activeRows[i].period === period) last = i;
        }
        return last;
      }
      function activateMonth(monthText) {
        if (!monthText || monthDayCount(monthText) < 28) {
          setStatus("Please select a valid month.", true);
          return;
        }
        clients = loadArray(CLIENT_KEY);
        products = loadArray(PRODUCT_KEY);
        staff = loadArray(STAFF_KEY);
        rebuildMentions();
        activeMonth = monthText;
        activeRows = monthRows(monthText);
        plansByMonth[activeMonth] = activeRows;
        renderRows();
        updatePrintHeader();
        refreshSavedMonthOptions(activeMonth);
        setStatus("Month loaded: " + activeMonth + " (" + activeRows.length + " rows).", false);
      }
      function scheduleAutoSave() {
        if (saveTimer) clearTimeout(saveTimer);
        saveTimer = setTimeout(function () {
          if (!activeMonth) return;
          plansByMonth[activeMonth] = activeRows;
          saveStorage();
          refreshSavedMonthOptions(activeMonth);
          setStatus("Auto-saved for " + activeMonth + ".", false);
        }, 400);
      }

      qs("planBody").addEventListener("input", function (event) {
        var repInput = event.target.closest(".period-rep[data-period-rep][data-date][data-period]");
        if (repInput) {
          var repDate = repInput.getAttribute("data-date");
          var repPeriod = repInput.getAttribute("data-period") === "Evening" ? "Evening" : "Morning";
          var repValue = repInput.value;
          for (var r = 0; r < activeRows.length; r++) {
            if (activeRows[r].date === repDate && activeRows[r].period === repPeriod) {
              activeRows[r].repMr = repValue;
            }
          }
          plansByMonth[activeMonth] = activeRows;
          scheduleAutoSave();
          return;
        }
        var editor = event.target.closest("input.cell-input, textarea.cell-textarea");
        if (!editor) return;
        if (editor.matches("textarea.cell-textarea")) {
          editor.style.height = "auto";
          editor.style.height = Math.max(48, editor.scrollHeight) + "px";
        }
        var idx = Number(editor.getAttribute("data-index"));
        var key = editor.getAttribute("data-field");
        if (!Number.isInteger(idx) || idx < 0 || idx >= activeRows.length) return;
        if (FIELD_KEYS.indexOf(key) === -1) return;
        activeRows[idx][key] = editor.value;
        if (key === "name") {
          var c = findClientByName(editor.value);
          if (applyClientDataToRow(activeRows[idx], c)) {
            renderRows();
          }
        }
        scheduleAutoSave();
      });
      qs("planBody").addEventListener("focusin", function (event) {
        var repInput = event.target.closest(".period-rep[data-period-rep][data-date][data-period]");
        if (repInput) {
          updateSelectedEditor({
            kind: "period",
            date: repInput.getAttribute("data-date"),
            period: repInput.getAttribute("data-period") === "Evening" ? "Evening" : "Morning"
          });
          return;
        }
        var editor = event.target.closest("input.cell-input[data-index][data-field], textarea.cell-textarea[data-index][data-field]");
        if (!editor) return;
        var idx = Number(editor.getAttribute("data-index"));
        var field = editor.getAttribute("data-field");
        if (!Number.isInteger(idx) || idx < 0 || idx >= activeRows.length) return;
        updateSelectedEditor({ kind: "row", index: idx, field: field });
      });
      qs("planBody").addEventListener("change", function (event) {
        var input = event.target.closest("input.cell-input[data-field='name'], textarea.cell-textarea[data-field='name']");
        if (!input) return;
        var idx = Number(input.getAttribute("data-index"));
        if (!Number.isInteger(idx) || idx < 0 || idx >= activeRows.length) return;
        var c = findClientByName(input.value);
        if (!applyClientDataToRow(activeRows[idx], c)) return;
        plansByMonth[activeMonth] = activeRows;
        renderRows();
        scheduleAutoSave();
      });
      qs("planBody").addEventListener("click", function (event) {
        var dayBtn = event.target.closest("button[data-period-action][data-date][data-period]");
        if (!dayBtn) return;
        var dateText = dayBtn.getAttribute("data-date");
        var period = dayBtn.getAttribute("data-period") === "Evening" ? "Evening" : "Morning";
        if (!dateText) return;
        var dayAction = dayBtn.getAttribute("data-period-action");
        var count = activeRows.filter(function (r) { return r.date === dateText && r.period === period; }).length;
        if (dayAction === "add") {
          var lastIdx = findLastIndexOfDatePeriod(dateText, period);
          if (lastIdx < 0) return;
          var newRow = emptyRow(dateText, period);
          newRow.explicitVisible = true;
          activeRows.splice(lastIdx + 1, 0, newRow);
          plansByMonth[activeMonth] = activeRows;
          renderRows();
          scheduleAutoSave();
          setStatus("Added one more " + period + " row for " + formatDisplayDate(dateText) + ".", false);
          return;
        }
        if (dayAction === "remove") {
          if (count <= 1) {
            var oneIdx = findLastIndexOfDatePeriod(dateText, period);
            if (oneIdx < 0) return;
            FIELD_KEYS.forEach(function (key) { activeRows[oneIdx][key] = ""; });
            plansByMonth[activeMonth] = activeRows;
            renderRows();
            scheduleAutoSave();
            setStatus("Kept one " + period + " row for " + formatDisplayDate(dateText) + " and cleared data.", false);
            return;
          }
          var removeIdx = findLastIndexOfDatePeriod(dateText, period);
          if (removeIdx < 0) return;
          activeRows.splice(removeIdx, 1);
          plansByMonth[activeMonth] = activeRows;
          renderRows();
          scheduleAutoSave();
          setStatus("Removed one " + period + " row from " + formatDisplayDate(dateText) + ".", false);
        }
      });
      qs("planBody").addEventListener("click", function (event) {
        var btn = event.target.closest("button[data-action][data-index]");
        if (!btn) return;
        var idx = Number(btn.getAttribute("data-index"));
        if (!Number.isInteger(idx) || idx < 0 || idx >= activeRows.length) return;
        var action = btn.getAttribute("data-action");
        var row = activeRows[idx];
        if (!row || !row.date) return;

        if (action === "remove") {
          var samePeriodCount = activeRows.filter(function (r) { return r.date === row.date && r.period === row.period; }).length;
          if (samePeriodCount <= 1) {
            FIELD_KEYS.forEach(function (key) { row[key] = ""; });
            row.explicitVisible = false;
            plansByMonth[activeMonth] = activeRows;
            renderRows();
            scheduleAutoSave();
            setStatus("Kept one " + row.period + " row for " + formatDisplayDate(row.date) + " and cleared data.", false);
            return;
          }
          activeRows.splice(idx, 1);
          plansByMonth[activeMonth] = activeRows;
          renderRows();
          scheduleAutoSave();
          setStatus("Removed one " + row.period + " row from " + formatDisplayDate(row.date) + ".", false);
        }
      });

      qs("loadMonthBtn").addEventListener("click", function () {
        activateMonth(qs("monthPicker").value);
      });

      qs("savePlanBtn").addEventListener("click", function () {
        if (!activeMonth) {
          setStatus("Select month first.", true);
          return;
        }
        plansByMonth[activeMonth] = activeRows;
        saveStorage();
        refreshSavedMonthOptions(activeMonth);
        setStatus("Plan saved for " + activeMonth + ".", false);
      });
      qs("printPlanBtn").addEventListener("click", function () {
        if (!activeMonth) {
          setStatus("Select month first.", true);
          return;
        }
        updatePrintHeader();
        window.print();
      });
      var applyStyleBtn = qs("applyStyleBtn");
      if (applyStyleBtn) {
        applyStyleBtn.addEventListener("click", function () {
          if (!selectedEditor) {
            setStatus("Select a cell first.", true);
            return;
          }
          var style = getStyleFromPanel();
          if (selectedEditor.kind === "row") {
            var row = activeRows[selectedEditor.index];
            if (!row) return;
            setRowFieldStyle(row, selectedEditor.field, style);
          } else if (selectedEditor.kind === "period") {
            for (var i = 0; i < activeRows.length; i++) {
              if (activeRows[i].date === selectedEditor.date && activeRows[i].period === selectedEditor.period) {
                setRowFieldStyle(activeRows[i], "repMr", style);
              }
            }
          }
          plansByMonth[activeMonth] = activeRows;
          renderRows();
          saveStorage();
          updateSelectedEditor(selectedEditor);
          focusSelectedEditor();
          setStatus("Style applied.", false);
        });
        applyStyleBtn.addEventListener("mousedown", function (event) {
          event.preventDefault();
        });
      }
      var clearStyleBtn = qs("clearStyleBtn");
      if (clearStyleBtn) {
        clearStyleBtn.addEventListener("click", function () {
          if (!selectedEditor) {
            setStatus("Select a cell first.", true);
            return;
          }
          if (selectedEditor.kind === "row") {
            var row = activeRows[selectedEditor.index];
            if (!row) return;
            clearRowFieldStyle(row, selectedEditor.field);
          } else if (selectedEditor.kind === "period") {
            for (var i = 0; i < activeRows.length; i++) {
              if (activeRows[i].date === selectedEditor.date && activeRows[i].period === selectedEditor.period) {
                clearRowFieldStyle(activeRows[i], "repMr");
              }
            }
          }
          plansByMonth[activeMonth] = activeRows;
          renderRows();
          saveStorage();
          updateSelectedEditor(selectedEditor);
          focusSelectedEditor();
          setStatus("Style cleared.", false);
        });
        clearStyleBtn.addEventListener("mousedown", function (event) {
          event.preventDefault();
        });
      }

      qs("clearMonthBtn").addEventListener("click", function () {
        if (!activeMonth) {
          setStatus("Select month first.", true);
          return;
        }
        if (!window.confirm("Clear all plan rows for " + activeMonth + "?")) return;
        activeRows = blankMonthRows(activeMonth);
        plansByMonth[activeMonth] = activeRows;
        saveStorage();
        renderRows();
        refreshSavedMonthOptions(activeMonth);
        setStatus("Month cleared: " + activeMonth + ".", false);
      });

      qs("monthPicker").addEventListener("change", function () {
        activateMonth(qs("monthPicker").value);
      });
      var loadSavedMonthBtn = qs("loadSavedMonthBtn");
      if (loadSavedMonthBtn) {
        loadSavedMonthBtn.addEventListener("click", function () {
          var select = qs("savedMonthSelect");
          var month = select ? select.value : "";
          if (!month) {
            setStatus("No saved month selected.", true);
            return;
          }
          qs("monthPicker").value = month;
          activateMonth(month);
        });
      }
      var deleteSavedMonthBtn = qs("deleteSavedMonthBtn");
      if (deleteSavedMonthBtn) {
        deleteSavedMonthBtn.addEventListener("click", function () {
          var select = qs("savedMonthSelect");
          var month = select ? select.value : "";
          if (!month) {
            setStatus("No saved month selected.", true);
            return;
          }
          if (!window.confirm("Delete saved plan for " + month + "?")) return;
          delete plansByMonth[month];
          saveStorage();
          refreshSavedMonthOptions(activeMonth);
          if (activeMonth === month) {
            activeRows = blankMonthRows(month);
            plansByMonth[month] = activeRows;
            saveStorage();
            refreshSavedMonthOptions(month);
            renderRows();
          }
          setStatus("Deleted saved month: " + month + ".", false);
        });
      }

      plansByMonth = loadStorage();
      clients = loadArray(CLIENT_KEY);
      products = loadArray(PRODUCT_KEY);
      staff = loadArray(STAFF_KEY);
      rebuildMentions();
      applyStyleToPanel({});
      var today = new Date();
      var defaultMonth = today.getFullYear() + "-" + String(today.getMonth() + 1).padStart(2, "0");
      qs("monthPicker").value = defaultMonth;
      refreshSavedMonthOptions(defaultMonth);
      activateMonth(defaultMonth);
      layoutLockedPlanWork();
      window.addEventListener("resize", layoutLockedPlanWork);
      window.addEventListener("beforeprint", updatePrintHeader);
    })();
