(function () {
      var BASE_REPORT_KEY = 'pharma_invoice_reports_v1';
      var invoices = [];
      var DEFAULT_IMG = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"64\" height=\"64\"><rect width=\"100%\" height=\"100%\" fill=\"#eef3f8\"/><text x=\"50%\" y=\"50%\" dominant-baseline=\"middle\" text-anchor=\"middle\" fill=\"#6b7788\" font-family=\"Arial\" font-size=\"12\">IMG</text></svg>');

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
      function esc(value) {
        return String(value || '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');
      }
      function money(v) { return '$' + Number(v || 0).toFixed(2); }
      function num(v) {
        var n = parseFloat(v);
        return Number.isFinite(n) ? n : 0;
      }
      function setStatus(text, isError) {
        var el = qs('pageStatus');
        el.textContent = text;
        el.className = isError ? 'status error' : 'status';
      }
      function loadInvoices() {
        var merged = [];
        var prefix = BASE_REPORT_KEY + '__';
        var keys = [];
        for (var i = 0; i < window.PharmaStore.length(); i++) {
          var key = window.PharmaStore.key(i);
          if (!key) continue;
          if (key === BASE_REPORT_KEY || key.indexOf(prefix) === 0) {
            keys.push(key);
          }
        }
        if (!keys.length) {
          keys.push(scopedKey(BASE_REPORT_KEY));
        }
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
          for (var idx = 0; idx < parsed.length; idx++) {
            var inv = Object.assign({}, parsed[idx] || {});
            inv.owner = normalizeOwner(inv.owner || fallbackOwner);
            inv.__sourceKey = sourceKey;
            inv.__sourceIndex = idx;
            merged.push(inv);
          }
        }
        merged.sort(function (a, b) {
          var ta = new Date(a.savedAt || a.invoiceDate || 0).getTime();
          var tb = new Date(b.savedAt || b.invoiceDate || 0).getTime();
          return tb - ta;
        });
        return merged;
      }
      function lineTotals(item) {
        var quantity = Math.max(1, Math.floor(num(item.quantity || item.qty || 1)));
        var gross = quantity * item.price;
        var discountAmount = gross * (item.discount / 100);
        var afterDiscount = gross - discountAmount;
        var taxAmount = afterDiscount * (item.tax / 100);
        return {
          gross: gross,
          discountAmount: discountAmount,
          taxAmount: taxAmount,
          net: afterDiscount + taxAmount
        };
      }
      function printSingleInvoice(inv) {
        var totals = inv.totals || (inv.items || []).reduce(function (acc, item) {
          var t = lineTotals(item);
          acc.subtotal += t.gross;
          acc.discount += t.discountAmount;
          acc.tax += t.taxAmount;
          acc.grand += t.net;
          return acc;
        }, { subtotal: 0, discount: 0, tax: 0, grand: 0 });
        var rows = (inv.items || []).map(function (it) {
          var t = lineTotals(it);
          return '<tr>' +
            '<td><img src="' + esc(it.productImage || DEFAULT_IMG) + '" style="width:54px;height:54px;object-fit:cover;border:1px solid #d8e0ea;border-radius:6px;" alt="Product" /></td>' +
            '<td>' + esc(it.productName) + '</td>' +
            '<td>' + esc(it.composition || '-') + '</td>' +
            '<td>' + esc(it.formType || '-') + '</td>' +
            '<td>' + esc(it.packageType || '-') + '</td>' +
            '<td style="text-align:center;">' + Math.max(1, Math.floor(num(it.quantity || it.qty || 1))) + '</td>' +
            '<td style="text-align:right;">' + money(it.price) + '</td>' +
            '<td style="text-align:right;">' + money(t.net) + '</td>' +
          '</tr>';
        }).join('');
        var html = '<!doctype html><html><head><meta charset="utf-8"><title>' + esc(inv.invoiceNo) + '</title>' +
          '<style>' +
          '@page{size:A4 landscape;margin:12mm;}' +
          'html,body{margin:0;padding:0;background:#fff;color:#1d2735;font-family:\"Segoe UI\",Arial,sans-serif;font-size:12px;}' +
          '.sheet{width:100%;}' +
          '.head{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #0c6b58;padding-bottom:10px;margin-bottom:12px;}' +
          '.brand{font-size:22px;font-weight:800;color:#0c6b58;letter-spacing:.3px;}' +
          '.inv-title{font-size:20px;font-weight:700;margin:0 0 4px;}' +
          '.muted{color:#5f6b7a;}' +
          '.meta-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin:10px 0 12px;}' +
          '.card{border:1px solid #d8e0ea;border-radius:8px;padding:8px 10px;background:#fcfeff;}' +
          '.label{font-weight:700;color:#1f3a33;}' +
          'table{width:100%;border-collapse:collapse;margin-top:10px;}' +
          'th,td{border:1px solid #d8e0ea;padding:7px 8px;vertical-align:top;}' +
          'th{background:#f1f7f5;color:#1f3a33;text-align:left;font-weight:700;}' +
          '.r{text-align:right;white-space:nowrap;}' +
          '.totals{margin-top:10px;margin-left:auto;width:320px;border:1px solid #d8e0ea;border-radius:8px;overflow:hidden;}' +
          '.trow{display:flex;justify-content:space-between;padding:7px 10px;border-bottom:1px solid #e8edf4;}' +
          '.trow:last-child{border-bottom:0;}' +
          '.grand{background:#f1f7f5;font-weight:800;color:#113b31;}' +
          '.note{margin-top:12px;border:1px solid #d8e0ea;border-radius:8px;padding:8px 10px;min-height:56px;white-space:pre-wrap;}' +
          '.foot{margin-top:16px;display:flex;justify-content:space-between;color:#5f6b7a;font-size:11px;}' +
          '</style>' +
          '</head><body>' +
          '<div class=\"sheet\">' +
          '<div class=\"head\">' +
            '<div><div class=\"brand\">Pharma System</div><div class=\"muted\">Professional Invoice</div></div>' +
            '<div style=\"text-align:right;\"><h1 class=\"inv-title\">INVOICE</h1><div><span class=\"label\">No:</span> ' + esc(inv.invoiceNo) + '</div><div><span class=\"label\">Date:</span> ' + esc(inv.invoiceDate) + '</div><div><span class=\"label\">Due:</span> ' + esc(inv.dueDate || '-') + '</div></div>' +
          '</div>' +
          '<div class=\"meta-grid\">' +
            '<div class=\"card\"><div><span class=\"label\">Client:</span> ' + esc(inv.clientName || '-') + '</div><div><span class=\"label\">Phone:</span> ' + esc(inv.clientPhone || '-') + '</div><div><span class=\"label\">PO Ref:</span> ' + esc(inv.poRef || '-') + '</div></div>' +
            '<div class=\"card\"><div><span class=\"label\">REP:</span> ' + esc(inv.repName || '-') + '</div><div><span class=\"label\">Items:</span> ' + ((inv.items || []).length) + '</div><div><span class=\"label\">Status:</span> Saved</div></div>' +
          '</div>' +
          '<table><thead><tr><th>Image</th><th>Name</th><th>Composition</th><th>Form</th><th>package</th><th>Quantity</th><th class=\"r\">Unit Price</th><th class=\"r\">Line Total</th></tr></thead><tbody>' +
          rows +
          '</tbody></table>' +
          '<div class=\"totals\">' +
            '<div class=\"trow\"><span>Subtotal</span><span>' + money(totals.subtotal) + '</span></div>' +
            '<div class=\"trow\"><span>Total Discount</span><span>' + money(totals.discount) + '</span></div>' +
            '<div class=\"trow\"><span>Total Tax</span><span>' + money(totals.tax) + '</span></div>' +
            '<div class=\"trow grand\"><span>Grand Total</span><span>' + money(totals.grand) + '</span></div>' +
          '</div>' +
          '<div class=\"note\"><span class=\"label\">Note:</span> ' + esc(inv.note || '') + '</div>' +
          '<div class=\"foot\"><span>Generated by Pharma System</span><span>Thank you for your business</span></div>' +
          '</div>' +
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
      function renderInvoices() {
        var body = qs('invoiceListBody');
        if (!invoices.length) {
          body.innerHTML = '<tr><td colspan="8">No saved invoices yet.</td></tr>';
          setStatus('No saved invoices yet.', true);
          return;
        }
        body.innerHTML = invoices.map(function (inv, idx) {
          return '<tr>' +
            '<td>' + esc((inv.owner || '-').toUpperCase()) + '</td>' +
            '<td>' + esc(inv.invoiceNo) + '</td>' +
            '<td>' + esc(inv.invoiceDate) + '</td>' +
            '<td>' + esc(inv.repName) + '</td>' +
            '<td>' + esc(inv.clientName) + '</td>' +
            '<td>' + ((inv.items || []).length) + '</td>' +
            '<td class="money">' + money(inv.totals && inv.totals.grand) + '</td>' +
            '<td>' +
              '<button class="btn" type="button" data-print="' + idx + '">Print</button> ' +
              '<button class="btn btn-danger" type="button" data-delete-key="' + esc(inv.__sourceKey) + '" data-delete-index="' + inv.__sourceIndex + '">Delete</button>' +
            '</td>' +
          '</tr>';
        }).join('');
        setStatus('Saved invoices loaded (all accounts): ' + invoices.length, false);
      }

      qs('invoiceListBody').addEventListener('click', function (event) {
        var printBtn = event.target.closest('button[data-print]');
        if (printBtn) {
          var printIdx = Number(printBtn.getAttribute('data-print'));
          if (!Number.isInteger(printIdx) || printIdx < 0 || printIdx >= invoices.length) return;
          printSingleInvoice(invoices[printIdx]);
          return;
        }
        var deleteBtn = event.target.closest('button[data-delete-key][data-delete-index]');
        if (!deleteBtn) return;
        var sourceKey = String(deleteBtn.getAttribute('data-delete-key') || '');
        var sourceIndex = Number(deleteBtn.getAttribute('data-delete-index'));
        if (!sourceKey || !Number.isInteger(sourceIndex) || sourceIndex < 0) return;
        if (!window.confirm('Delete this saved invoice?')) return;
        var sourceList = [];
        try {
          sourceList = JSON.parse(window.PharmaStore.getItem(sourceKey) || '[]');
        } catch (err) {
          sourceList = [];
        }
        if (!Array.isArray(sourceList) || sourceIndex >= sourceList.length) return;
        sourceList.splice(sourceIndex, 1);
        window.PharmaStore.setItem(sourceKey, JSON.stringify(sourceList));
        invoices = loadInvoices();
        renderInvoices();
      });

      invoices = loadInvoices();
      renderInvoices();
    })();
