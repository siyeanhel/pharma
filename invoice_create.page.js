(function () {
      var BASE_PRODUCT_KEY = 'pharma_products_v2';
      var BASE_STAFF_KEY = 'pharma_staff_v1';
      var BASE_CLIENT_KEY = 'pharma_clients_v1';
      var BASE_REPORT_KEY = 'pharma_invoice_reports_v1';
      var PRODUCT_KEY = scopedKey(BASE_PRODUCT_KEY);
      var STAFF_KEY = scopedKey(BASE_STAFF_KEY);
      var CLIENT_KEY = scopedKey(BASE_CLIENT_KEY);
      var REPORT_KEY = scopedKey(BASE_REPORT_KEY);
      var items = [];
      var reports = [];
      var products = [];
      var staffMembers = [];
      var clients = [];
      var DEFAULT_IMG = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns=\"http://www.w3.org/2000/svg\" width=\"64\" height=\"64\"><rect width=\"100%\" height=\"100%\" fill=\"#eef3f8\"/><text x=\"50%\" y=\"50%\" dominant-baseline=\"middle\" text-anchor=\"middle\" fill=\"#6b7788\" font-family=\"Arial\" font-size=\"12\">IMG</text></svg>');

      function qs(id) { return document.getElementById(id); }
      function currentUsername() {
        try {
          var raw = window.PharmaStore.getItem('pharma_auth_session_v1');
          if (!raw) return '';
          var parsed = JSON.parse(raw);
          return String((parsed && parsed.username) || '').trim().toLowerCase();
        } catch (err) {
          return '';
        }
      }
      var CURRENT_OWNER = currentUsername();
      function normalizeOwner(value) {
        return String(value || '').trim().toLowerCase();
      }
      function reportId() {
        return 'inv_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
      }
      function ensureInvoiceMeta(item) {
        var copy = Object.assign({}, item || {});
        if (!copy.reportId) copy.reportId = reportId();
        copy.owner = normalizeOwner(copy.owner);
        return copy;
      }
      function isOwnInvoice(item) {
        return normalizeOwner(item && item.owner) === CURRENT_OWNER;
      }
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
      function readScopedWithLegacy(scopedKeyName, baseKeyName) {
        var raw = window.PharmaStore.getItem(scopedKeyName);
        if (!raw) {
          var legacy = window.PharmaStore.getItem(baseKeyName);
          if (legacy) {
            window.PharmaStore.setItem(scopedKeyName, legacy);
            raw = legacy;
          }
        }
        return raw;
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
        var el = qs('invoiceStatus');
        el.textContent = text;
        el.className = isError ? 'status error' : 'status';
      }
      function loadProducts() {
        try {
          var raw = readScopedWithLegacy(PRODUCT_KEY, BASE_PRODUCT_KEY);
          if (!raw) return [];
          var parsed = JSON.parse(raw);
          return Array.isArray(parsed) ? parsed : [];
        } catch (err) {
          return [];
        }
      }
      function loadStaffMembers() {
        try {
          var raw = readScopedWithLegacy(STAFF_KEY, BASE_STAFF_KEY);
          if (!raw) return [];
          var parsed = JSON.parse(raw);
          return Array.isArray(parsed) ? parsed : [];
        } catch (err) {
          return [];
        }
      }
      function loadClients() {
        try {
          var raw = readScopedWithLegacy(CLIENT_KEY, BASE_CLIENT_KEY);
          if (!raw) return [];
          var parsed = JSON.parse(raw);
          return Array.isArray(parsed) ? parsed : [];
        } catch (err) {
          return [];
        }
      }
      function loadReports() {
        try {
          var raw = readScopedWithLegacy(REPORT_KEY, BASE_REPORT_KEY);
          if (!raw) return [];
          var parsed = JSON.parse(raw);
          if (!Array.isArray(parsed)) return [];
          return parsed.map(ensureInvoiceMeta).filter(isOwnInvoice);
        } catch (err) {
          return [];
        }
      }
      function saveReports() {
        window.PharmaStore.setItem(REPORT_KEY, JSON.stringify(reports));
      }
      function resetInvoiceForm() {
        qs('repName').value = '';
        qs('clientName').value = '';
        qs('clientPhone').value = '';
        qs('poRef').value = '';
        qs('invoiceNote').value = '';
        items = [];
        renderItems();
        qs('saveInvoiceBtn').textContent = 'Save Invoice';
        qs('invoiceNo').value = nextInvoiceNo();
      }
      function extractInvoiceNumberNumber(value) {
        var m = String(value || '').match(/(\d+)$/);
        return m ? Number(m[1]) : 0;
      }
      function nextInvoiceNo() {
        var maxNo = reports.reduce(function (max, inv) {
          var n = extractInvoiceNumberNumber(inv.invoiceNo);
          return n > max ? n : max;
        }, 0);
        var next = maxNo + 1;
        return 'INV-' + String(next).padStart(4, '0');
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
      function currentTotals() {
        return items.reduce(function (acc, item) {
          var t = lineTotals(item);
          acc.subtotal += t.gross;
          acc.discount += t.discountAmount;
          acc.tax += t.taxAmount;
          acc.grand += t.net;
          return acc;
        }, { subtotal: 0, discount: 0, tax: 0, grand: 0 });
      }
      function renderItems() {
        var body = qs('itemsBody');
        if (!items.length) {
          body.innerHTML = '<tr><td colspan="9">No items added yet.</td></tr>';
          qs('subtotalText').textContent = '$0.00';
          qs('discountText').textContent = '$0.00';
          qs('taxText').textContent = '$0.00';
          qs('grandTotalText').textContent = '$0.00';
          return;
        }

        body.innerHTML = items.map(function (item, idx) {
          var t = lineTotals(item);

          return '<tr>' +
            '<td><img class="photo-preview" src="' + esc(item.productImage || DEFAULT_IMG) + '" alt="Product photo" /></td>' +
            '<td>' + esc(item.productName) + '</td>' +
            '<td>' + esc(item.composition || '-') + '</td>' +
            '<td>' + esc(item.formType || '-') + '</td>' +
            '<td>' + esc(item.packageType || '-') + '</td>' +
            '<td>' + Math.max(1, Math.floor(num(item.quantity || item.qty || 1))) + '</td>' +
            '<td class="money">' + money(item.price) + '</td>' +
            '<td class="money">' + money(t.net) + '</td>' +
            '<td><button class="btn btn-danger" type="button" data-remove="' + idx + '">Remove</button></td>' +
          '</tr>';
        }).join('');

        var totals = currentTotals();
        qs('subtotalText').textContent = money(totals.subtotal);
        qs('discountText').textContent = money(totals.discount);
        qs('taxText').textContent = money(totals.tax);
        qs('grandTotalText').textContent = money(totals.grand);
      }
      function printSingleInvoice(inv) {
        var totals = inv.totals;
        if (!totals) {
          totals = (inv.items || []).reduce(function (acc, item) {
            var t = lineTotals(item);
            acc.subtotal += t.gross;
            acc.discount += t.discountAmount;
            acc.tax += t.taxAmount;
            acc.grand += t.net;
            return acc;
          }, { subtotal: 0, discount: 0, tax: 0, grand: 0 });
        }
        var rows = inv.items.map(function (it) {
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
            '<div class=\"card\"><div><span class=\"label\">REP:</span> ' + esc(inv.repName || '-') + '</div><div><span class=\"label\">Items:</span> ' + (inv.items ? inv.items.length : 0) + '</div><div><span class=\"label\">Status:</span> Open</div></div>' +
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
      function renderProductSuggest(forceShow) {
        var q = qs('productName').value.trim().toLowerCase();
        var host = qs('productSuggest');
        if (!q && !forceShow) {
          host.hidden = true;
          host.innerHTML = '';
          return;
        }
        var list = products.filter(function (p) {
          var text = String(
            (p.name || '') + ' ' +
            (p.sku || '') + ' ' +
            (p.composition || p.indication || '') + ' ' +
            (p.form || '') + ' ' +
            (p.package || '')
          ).toLowerCase();
          return !q || text.indexOf(q) !== -1;
        }).slice(0, 12);
        if (!list.length) {
          host.hidden = true;
          host.innerHTML = '';
          return;
        }
        host.innerHTML = list.map(function (p, i) {
          var title = (p.name || 'Unnamed') +
            (p.composition ? ' - ' + p.composition : '') +
            (p.sku ? ' (' + p.sku + ')' : '');
          return '<div class="suggest-item" data-product-index="' + i + '">' + esc(title) + '</div>';
        }).join('');
        host.dataset.items = JSON.stringify(list);
        host.hidden = false;
      }
      function renderRepSuggest() {
        var q = qs('repName').value.trim().toLowerCase();
        var host = qs('repSuggest');
        if (!q) {
          host.hidden = true;
          host.innerHTML = '';
          return;
        }
        var seen = {};
        var list = staffMembers.filter(function (s) {
          var name = String((s && s.name) || '').trim();
          if (!name) return false;
          var key = name.toUpperCase();
          if (seen[key]) return false;
          seen[key] = true;
          return name.toLowerCase().indexOf(q) !== -1;
        }).slice(0, 8);
        if (!list.length) {
          host.hidden = true;
          host.innerHTML = '';
          return;
        }
        host.innerHTML = list.map(function (s, i) {
          return '<div class=\"suggest-item\" data-rep-index=\"' + i + '\">' + esc(s.name) + '</div>';
        }).join('');
        host.dataset.items = JSON.stringify(list);
        host.hidden = false;
      }
      function renderClientSuggest() {
        var q = qs('clientName').value.trim().toLowerCase();
        var host = qs('clientSuggest');
        if (!q) {
          host.hidden = true;
          host.innerHTML = '';
          return;
        }
        var seen = {};
        var list = clients.filter(function (c) {
          var name = String((c && c.name) || '').trim();
          if (!name) return false;
          var key = name.toUpperCase();
          if (seen[key]) return false;
          seen[key] = true;
          return name.toLowerCase().indexOf(q) !== -1;
        }).slice(0, 8);
        if (!list.length) {
          host.hidden = true;
          host.innerHTML = '';
          return;
        }
        host.innerHTML = list.map(function (c, i) {
          return '<div class=\"suggest-item\" data-client-index=\"' + i + '\">' + esc(c.name) + '</div>';
        }).join('');
        host.dataset.items = JSON.stringify(list);
        host.hidden = false;
      }
      function fillItemFromProduct(p) {
        qs('productImage').value = p.imageProduct || '';
        qs('productImagePreview').src = p.imageProduct || DEFAULT_IMG;
        qs('productName').value = p.name || '';
        qs('sku').value = p.sku || '';
        qs('composition').value = p.composition || p.indication || '';
        qs('formType').value = p.form || '';
        qs('packageType').value = p.package || '';
        qs('quantity').value = 1;
        qs('price').value = p.fullPrice ? Number(p.fullPrice) : 0;
        qs('qty').value = '1';
        qs('discount').value = '0';
        qs('tax').value = '0';
      }

      qs('itemForm').addEventListener('submit', function (event) {
        event.preventDefault();
        var quantity = Math.max(1, Math.floor(num(qs('quantity').value)));
        var item = {
          productImage: qs('productImage').value.trim(),
          productName: qs('productName').value.trim(),
          sku: qs('sku').value.trim(),
          composition: qs('composition').value.trim(),
          formType: qs('formType').value.trim(),
          packageType: qs('packageType').value.trim(),
          quantity: quantity,
          qty: quantity,
          price: Math.max(0, num(qs('price').value)),
          discount: Math.max(0, num(qs('discount').value)),
          tax: Math.max(0, num(qs('tax').value))
        };
        if (!item.productName) return;
        items.push(item);
        renderItems();
        qs('itemForm').reset();
        qs('productImage').value = '';
        qs('productImagePreview').src = DEFAULT_IMG;
        qs('quantity').value = '1';
        qs('qty').value = '1';
        qs('price').value = '0';
        qs('discount').value = '0';
        qs('tax').value = '0';
        qs('productSuggest').hidden = true;
        setStatus('Item added to order.', false);
      });

      qs('productName').addEventListener('input', function () { renderProductSuggest(false); });
      qs('productName').addEventListener('focus', function () { renderProductSuggest(true); });
      qs('productName').addEventListener('click', function () { renderProductSuggest(true); });
      qs('repName').addEventListener('input', renderRepSuggest);
      qs('clientName').addEventListener('input', renderClientSuggest);
      qs('productSuggest').addEventListener('click', function (event) {
        var row = event.target.closest('.suggest-item[data-product-index]');
        if (!row) return;
        var idx = Number(row.getAttribute('data-product-index'));
        var list = JSON.parse(qs('productSuggest').dataset.items || '[]');
        if (!Number.isInteger(idx) || idx < 0 || idx >= list.length) return;
        fillItemFromProduct(list[idx]);
        qs('productSuggest').hidden = true;
      });
      qs('repSuggest').addEventListener('click', function (event) {
        var row = event.target.closest('.suggest-item[data-rep-index]');
        if (!row) return;
        var idx = Number(row.getAttribute('data-rep-index'));
        var list = JSON.parse(qs('repSuggest').dataset.items || '[]');
        if (!Number.isInteger(idx) || idx < 0 || idx >= list.length) return;
        qs('repName').value = list[idx].name || '';
        qs('repSuggest').hidden = true;
      });
      qs('clientSuggest').addEventListener('click', function (event) {
        var row = event.target.closest('.suggest-item[data-client-index]');
        if (!row) return;
        var idx = Number(row.getAttribute('data-client-index'));
        var list = JSON.parse(qs('clientSuggest').dataset.items || '[]');
        if (!Number.isInteger(idx) || idx < 0 || idx >= list.length) return;
        qs('clientName').value = list[idx].name || '';
        if (!qs('clientPhone').value) {
          qs('clientPhone').value = list[idx].phone || '';
        }
        qs('clientSuggest').hidden = true;
      });
      document.addEventListener('click', function (event) {
        if (!event.target.closest('.suggest-wrap')) {
          qs('productSuggest').hidden = true;
          qs('repSuggest').hidden = true;
          qs('clientSuggest').hidden = true;
        }
      });

      qs('itemsBody').addEventListener('click', function (event) {
        var btn = event.target.closest('button[data-remove]');
        if (!btn) return;
        var idx = Number(btn.getAttribute('data-remove'));
        if (!Number.isInteger(idx) || idx < 0 || idx >= items.length) return;
        items.splice(idx, 1);
        renderItems();
      });

      qs('clearItemsBtn').addEventListener('click', function () {
        items = [];
        renderItems();
        setStatus('All items cleared.', false);
      });

      qs('saveInvoiceBtn').addEventListener('click', function () {
        var invoiceNo = qs('invoiceNo').value.trim();
        var invoiceDate = qs('invoiceDate').value.trim();
        var clientName = qs('clientName').value.trim();
        if (!invoiceNo || !invoiceDate || !clientName) {
          setStatus('Invoice No, Invoice Date, and Client Name are required.', true);
          return;
        }
        if (!items.length) {
          setStatus('Add at least one product item before saving invoice.', true);
          return;
        }

        var invoice = {
          reportId: reportId(),
          owner: CURRENT_OWNER,
          invoiceNo: invoiceNo,
          invoiceDate: invoiceDate,
          dueDate: qs('dueDate').value.trim(),
          repName: qs('repName').value.trim(),
          clientName: clientName,
          clientPhone: qs('clientPhone').value.trim(),
          poRef: qs('poRef').value.trim(),
          note: qs('invoiceNote').value.trim(),
          items: items.map(function (it) { return Object.assign({}, it); }),
          totals: currentTotals()
        };

        if (reports.some(function (rep) { return rep.invoiceNo === invoice.invoiceNo; })) {
          setStatus('Invoice number already exists. Use a different Invoice No.', true);
          return;
        }
        reports.unshift(invoice);
        saveReports();
        resetInvoiceForm();
        setStatus('Invoice saved successfully.', false);
      });

      qs('printCurrentBtn').addEventListener('click', function () {
        if (!items.length) {
          setStatus('Add at least one item before printing current invoice.', true);
          return;
        }
        var draft = {
          invoiceNo: qs('invoiceNo').value.trim() || nextInvoiceNo(),
          invoiceDate: qs('invoiceDate').value.trim(),
          dueDate: qs('dueDate').value.trim(),
          repName: qs('repName').value.trim(),
          clientName: qs('clientName').value.trim(),
          clientPhone: qs('clientPhone').value.trim(),
          poRef: qs('poRef').value.trim(),
          note: qs('invoiceNote').value.trim(),
          items: items.map(function (it) { return Object.assign({}, it); }),
          totals: currentTotals()
        };
        printSingleInvoice(draft);
      });

      var today = new Date().toISOString().slice(0, 10);
      products = loadProducts();
      staffMembers = loadStaffMembers();
      clients = loadClients();
      reports = loadReports();
      qs('invoiceDate').value = today;
      qs('dueDate').value = today;
      qs('invoiceNo').value = nextInvoiceNo();
      qs('productImagePreview').src = DEFAULT_IMG;
      renderItems();
      setStatus('Invoice form ready.', false);
    })();
