(function () {
      var BASE_STORAGE_KEY = 'pharma_products_v2';
      var BASE_EDIT_KEY = 'pharma_product_edit_v1';
      var STORAGE_KEY = scopedKey(BASE_STORAGE_KEY);
      var EDIT_KEY = scopedKey(BASE_EDIT_KEY);
      var products = [];
      var topScrollBound = false;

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
      function setStatus(text, isError) {
        var el = qs('pageStatus');
        el.textContent = text;
        el.className = isError ? 'status error' : 'status ok';
      }
      function loadProducts() {
        try {
          var raw = window.PharmaStore.getItem(STORAGE_KEY);
          if (!raw) {
            var legacy = window.PharmaStore.getItem(BASE_STORAGE_KEY);
            if (legacy) {
              window.PharmaStore.setItem(STORAGE_KEY, legacy);
              raw = legacy;
            }
          }
          if (!raw) return [];
          var parsed = JSON.parse(raw);
          return Array.isArray(parsed) ? parsed : [];
        } catch (err) {
          return [];
        }
      }
      function saveProducts() {
        window.PharmaStore.setItem(STORAGE_KEY, JSON.stringify(products));
      }
      function layoutLockedHeader() {
        var topbar = document.querySelector('.topbar');
        var panel = document.querySelector('.panel');
        var sticky = document.querySelector('.panel-sticky');
        var top = qs('tableScrollTop');
        var wrap = document.querySelector('.table-wrap');
        if (!topbar || !panel || !sticky || !top || !wrap) return;
        var topbarH = Math.ceil(topbar.getBoundingClientRect().height || 68);
        var panelRect = panel.getBoundingClientRect();
        sticky.style.top = topbarH + 'px';
        sticky.style.left = Math.round(panelRect.left) + 'px';
        sticky.style.width = Math.round(panelRect.width) + 'px';
        var stickyH = Math.ceil(sticky.getBoundingClientRect().height || 180);
        var topScrollH = Math.ceil(top.getBoundingClientRect().height || 14);
        top.style.top = (topbarH + stickyH) + 'px';
        top.style.left = Math.round(panelRect.left) + 'px';
        top.style.width = Math.round(panelRect.width) + 'px';
        wrap.style.top = (topbarH + stickyH + topScrollH + 8) + 'px';
        wrap.style.left = Math.round(panelRect.left) + 'px';
        wrap.style.width = Math.round(panelRect.width) + 'px';
      }
      function refreshTopScrollbar() {
        var top = qs('tableScrollTop');
        var topInner = qs('tableScrollTopInner');
        var wrap = document.querySelector('.table-wrap');
        if (!top || !topInner || !wrap) return;
        if (!products.length) {
          top.style.display = 'none';
          return;
        }
        topInner.style.width = wrap.scrollWidth + 'px';
        top.style.display = wrap.scrollWidth > wrap.clientWidth ? 'block' : 'none';
        top.scrollLeft = wrap.scrollLeft;
        layoutLockedHeader();
      }
      function bindTopScrollbar() {
        if (topScrollBound) return;
        var top = qs('tableScrollTop');
        var wrap = document.querySelector('.table-wrap');
        if (!top || !wrap) return;
        var syncing = false;
        top.addEventListener('scroll', function () {
          if (syncing) return;
          syncing = true;
          wrap.scrollLeft = top.scrollLeft;
          syncing = false;
        });
        wrap.addEventListener('scroll', function () {
          if (syncing) return;
          syncing = true;
          top.scrollLeft = wrap.scrollLeft;
          syncing = false;
        });
        window.addEventListener('resize', refreshTopScrollbar);
        window.addEventListener('resize', layoutLockedHeader);
        topScrollBound = true;
      }
      function escapeHtml(value) {
        return String(value || '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;');
      }
      function getDefaultImage() {
        return 'https://via.placeholder.com/56x56.png?text=IMG';
      }
      function renderTable() {
        var body = qs('productTableBody');
        if (!products.length) {
          body.innerHTML = '<tr><td colspan="25">No saved products found.</td></tr>';
          setStatus('No saved products found.', true);
          refreshTopScrollbar();
          return;
        }
        body.innerHTML = products.map(function (p, idx) {
          var imageUrl = p.imageProduct || getDefaultImage();
          return '<tr>' +
            '<td><input type="checkbox" data-select-row="' + idx + '" aria-label="Select product row" /></td>' +
            '<td><img class="product-image" src="' + escapeHtml(imageUrl) + '" alt="Product image" /></td>' +
            '<td>' + escapeHtml(p.name) + '</td>' +
            '<td>' + escapeHtml(p.composition) + '</td>' +
            '<td>' + escapeHtml(p.sku) + '</td>' +
            '<td>' + escapeHtml(p.skuBarCode) + '</td>' +
            '<td>' + escapeHtml(p.form) + '</td>' +
            '<td>' + escapeHtml(p.package) + '</td>' +
            '<td>' + escapeHtml(p.indication) + '</td>' +
            '<td>' + escapeHtml(p.moa) + '</td>' +
            '<td>' + escapeHtml(p.category) + '</td>' +
            '<td>' + escapeHtml(p.fromLabo) + '</td>' +
            '<td>' + escapeHtml(p.country) + '</td>' +
            '<td>' + escapeHtml(p.schemeSale) + '</td>' +
            '<td>' + escapeHtml(p.fullPrice) + '</td>' +
            '<td>' + escapeHtml(p.invenroryStock) + '</td>' +
            '<td>' + escapeHtml(p.soldOut) + '</td>' +
            '<td>' + escapeHtml(p.holdStock) + '</td>' +
            '<td>' + escapeHtml(p.totalSold) + '</td>' +
            '<td>' + escapeHtml(p.totalHoldStock) + '</td>' +
            '<td>' + escapeHtml(p.importBy) + '</td>' +
            '<td>' + escapeHtml(p.importDate) + '</td>' +
            '<td>' + escapeHtml(p.expiredDate) + '</td>' +
            '<td>' + escapeHtml(p.cambodiaLicience) + '</td>' +
            '<td><div class="row-actions">' +
              '<a class="btn-sm" href="product_list.html?edit=' + idx + '" data-edit-row="' + idx + '">Edit</a>' +
              '<button class="btn-sm delete" type="button" data-delete-row="' + idx + '">Delete</button>' +
            '</div></td>' +
            '</tr>';
        }).join('');
        setStatus('Saved products loaded: ' + products.length, false);
        refreshTopScrollbar();
      }
      function deleteSingle(index) {
        if (!Number.isInteger(index) || index < 0 || index >= products.length) return;
        if (!window.confirm('Delete this product?')) return;
        products.splice(index, 1);
        saveProducts();
        renderTable();
      }
      function deleteSelected() {
        var checks = Array.prototype.slice.call(document.querySelectorAll('input[data-select-row]:checked'));
        if (!checks.length) {
          setStatus('No rows selected for delete.', true);
          return;
        }
        if (!window.confirm('Delete selected products: ' + checks.length + '?')) return;
        var indexSet = {};
        checks.forEach(function (el) {
          var idx = Number(el.getAttribute('data-select-row'));
          if (Number.isInteger(idx) && idx >= 0) indexSet[idx] = true;
        });
        products = products.filter(function (_p, idx) { return !indexSet[idx]; });
        saveProducts();
        renderTable();
        qs('selectAllProducts').checked = false;
        setStatus('Deleted selected products: ' + checks.length, false);
      }
      function editRow(index) {
        if (!Number.isInteger(index) || index < 0 || index >= products.length) return;
        var selected = Object.assign({}, products[index] || {});
        var payload = {
          mode: 'edit',
          sourceIndex: index,
          sourceSku: String(selected.sku || ''),
          product: selected
        };
        window.PharmaStore.setItem(EDIT_KEY, JSON.stringify(payload));
        window.location.href = 'product_list.html';
      }

      qs('productTableBody').addEventListener('click', function (event) {
        var editLink = event.target.closest('a[data-edit-row]');
        if (editLink) {
          editRow(Number(editLink.getAttribute('data-edit-row')));
          return;
        }
        var delBtn = event.target.closest('button[data-delete-row]');
        if (delBtn) {
          deleteSingle(Number(delBtn.getAttribute('data-delete-row')));
        }
      });
      qs('deleteSelectedBtn').addEventListener('click', deleteSelected);
      qs('selectAllProducts').addEventListener('change', function () {
        var checked = !!this.checked;
        var checks = document.querySelectorAll('input[data-select-row]');
        checks.forEach(function (el) { el.checked = checked; });
      });

      products = loadProducts();
      bindTopScrollbar();
      renderTable();
      layoutLockedHeader();
    })();
