(function () {
      var BASE_STORAGE_KEY = 'pharma_products_v2';
      var BASE_EDIT_KEY = 'pharma_product_edit_v1';
      var STORAGE_KEY = scopedKey(BASE_STORAGE_KEY);
      var EDIT_KEY = scopedKey(BASE_EDIT_KEY);
      var products = [];
      var activeEdit = null;
      var pendingImportFiles = [];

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
      function normalizeSku(value) {
        return String(value || '').toUpperCase().trim();
      }
      function toNumber(value) {
        var n = parseFloat(value);
        return Number.isFinite(n) ? n : 0;
      }
      function format2(value) {
        return toNumber(value).toFixed(2);
      }
      function skuToBarcode(sku) {
        var clean = normalizeSku(sku).replace(/[^A-Z0-9]/g, '');
        if (!clean) return '';
        var hash = 0;
        for (var i = 0; i < clean.length; i++) {
          hash = (hash * 31 + clean.charCodeAt(i)) % 1000000000000;
        }
        var body = String(hash).padStart(12, '0');
        var sum = 0;
        for (var j = 0; j < body.length; j++) {
          var digit = Number(body[j]);
          sum += (j % 2 === 0) ? digit : digit * 3;
        }
        var check = (10 - (sum % 10)) % 10;
        return body + String(check);
      }
      function buildExistingSkuSet() {
        var set = {};
        products.forEach(function (p) {
          var sku = normalizeSku(p && p.sku);
          if (sku) set[sku] = true;
        });
        return set;
      }
      function generateImportSku(name, usedSkuSet, rowIndex) {
        var base = normalizeSku(name).replace(/[^A-Z0-9]/g, '').slice(0, 12) || 'ITEM';
        var seed = Date.now().toString(36).toUpperCase().slice(-6);
        var candidate = 'AUTO-' + base + '-' + seed + '-' + String(rowIndex + 1);
        candidate = normalizeSku(candidate);
        var bump = 1;
        while (usedSkuSet[candidate]) {
          candidate = normalizeSku('AUTO-' + base + '-' + seed + '-' + String(rowIndex + 1) + '-' + String(bump));
          bump += 1;
        }
        usedSkuSet[candidate] = true;
        return candidate;
      }
      function getDefaultImage() {
        return 'https://via.placeholder.com/56x56.png?text=IMG';
      }
      function resetFormState() {
        qs('productForm').reset();
        qs('imagePreview').src = getDefaultImage();
        qs('imageProduct').value = '';
        qs('skuBarCode').value = '';
        qs('holdStock').value = '';
        qs('totalSold').value = '';
        qs('totalHoldStock').value = '';
        qs('addBtn').hidden = false;
        qs('updateBtn').hidden = true;
        qs('name').required = true;
        qs('sku').required = false;
        activeEdit = null;
      }
      function loadEditPayload() {
        try {
          var raw = window.PharmaStore.getItem(EDIT_KEY);
          if (!raw) return null;
          var parsed = JSON.parse(raw);
          if (!parsed || parsed.mode !== 'edit' || !parsed.product) return null;
          return parsed;
        } catch (err) {
          return null;
        }
      }
      function loadEditPayloadFromUrl() {
        try {
          var params = new URLSearchParams(window.location.search || '');
          var edit = Number(params.get('edit'));
          if (!Number.isInteger(edit) || edit < 0 || edit >= products.length) return null;
          var selected = Object.assign({}, products[edit] || {});
          return {
            mode: 'edit',
            sourceIndex: edit,
            sourceSku: String(selected.sku || ''),
            product: selected
          };
        } catch (err) {
          return null;
        }
      }
      function removeEditPayload() {
        window.PharmaStore.removeItem(EDIT_KEY);
      }
      function applyEditToForm(payload) {
        var p = payload.product || {};
        var fields = [
          'imageProduct', 'name', 'composition', 'sku', 'skuBarCode', 'form', 'package', 'indication', 'moa',
          'category', 'fromLabo', 'country', 'schemeSale', 'fullPrice', 'invenroryStock', 'soldOut', 'holdStock',
          'totalSold', 'totalHoldStock', 'importBy', 'importDate', 'expiredDate', 'cambodiaLicience'
        ];
        fields.forEach(function (field) {
          var el = qs(field);
          if (!el) return;
          el.value = (p[field] === null || p[field] === undefined) ? '' : String(p[field]);
        });
        qs('imagePreview').src = p.imageProduct || getDefaultImage();
        qs('addBtn').hidden = true;
        qs('updateBtn').hidden = false;
        qs('name').required = false;
        qs('sku').required = false;
        activeEdit = {
          sourceIndex: Number(payload.sourceIndex),
          sourceSku: normalizeSku(payload.sourceSku || (p.sku || ''))
        };
        if (!Number.isInteger(activeEdit.sourceIndex)) activeEdit.sourceIndex = -1;
        recalcDerivedFields();
      }
      function clearFormForNewProduct() {
        resetFormState();
        removeEditPayload();
        if (window.location.search) {
          window.history.replaceState({}, document.title, 'product_list.html');
        }
        setStatus('Form cleared. Ready to create new product.', false);
      }
      function optimizeImageFile(file, maxSize) {
        return new Promise(function (resolve, reject) {
          var reader = new FileReader();
          reader.onload = function () {
            var img = new Image();
            img.onload = function () {
              var scale = Math.min(1, maxSize / Math.max(img.width, img.height));
              var width = Math.max(1, Math.round(img.width * scale));
              var height = Math.max(1, Math.round(img.height * scale));
              var canvas = document.createElement('canvas');
              canvas.width = width;
              canvas.height = height;
              var ctx = canvas.getContext('2d');
              ctx.drawImage(img, 0, 0, width, height);
              resolve(canvas.toDataURL('image/jpeg', 0.82));
            };
            img.onerror = function () { reject(new Error('Invalid image file.')); };
            img.src = reader.result;
          };
          reader.onerror = function () { reject(new Error('Could not read image file.')); };
          reader.readAsDataURL(file);
        });
      }
      function recalcDerivedFields() {
        var fullPrice = toNumber(qs('fullPrice').value);
        var inventory = toNumber(qs('invenroryStock').value);
        var soldOut = toNumber(qs('soldOut').value);
        var holdStock = Math.max(0, inventory - soldOut);
        var totalSoldDollar = fullPrice * soldOut;
        var totalHoldDollar = holdStock * fullPrice;

        qs('holdStock').value = String(holdStock);
        qs('totalSold').value = format2(totalSoldDollar);
        qs('totalHoldStock').value = format2(totalHoldDollar);
      }
      function recalcDerivedForProduct(product) {
        var fullPrice = toNumber(product.fullPrice);
        var inventory = toNumber(product.invenroryStock);
        var soldOut = toNumber(product.soldOut);
        var holdStock = Math.max(0, inventory - soldOut);
        product.fullPrice = format2(fullPrice);
        product.invenroryStock = String(inventory);
        product.soldOut = String(soldOut);
        product.holdStock = String(holdStock);
        product.totalSold = format2(fullPrice * soldOut);
        product.totalHoldStock = format2(fullPrice * holdStock);
      }
      function normalizeHeader(value) {
        return String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      }
      function readCell(row, aliases) {
        for (var i = 0; i < aliases.length; i++) {
          if (Object.prototype.hasOwnProperty.call(row, aliases[i])) return row[aliases[i]];
        }
        return '';
      }
      function normalizeRowKeys(row) {
        var out = {};
        Object.keys(row || {}).forEach(function (key) {
          out[normalizeHeader(key)] = row[key];
        });
        return out;
      }
      function rowsFromSheet(sheet) {
        var matrix = window.XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '', raw: false, blankrows: false });
        if (!Array.isArray(matrix) || !matrix.length) return [];
        var headerAliases = [
          'name', 'productname', 'composition', 'sku', 'productsku', 'skubarcode', 'barcode', 'form',
          'package', 'indication', 'moa', 'category', 'fromlabo', 'country', 'schemesale', 'fullprice',
          'invenrorystock', 'inventorystock', 'soldout', 'holdstock', 'totalsold', 'totalholdstock',
          'importby', 'importdate', 'expireddate', 'cambodialicience', 'cambodialicence', 'cambodialicense',
          'imageproduct', 'imageurl', 'image'
        ];
        var firstRow = matrix[0] || [];
        var firstNorm = firstRow.map(normalizeHeader);
        var hasHeaderRow = firstNorm.some(function (v) { return headerAliases.indexOf(v) !== -1; });
        var defaultColumns = [
          'imageProduct', 'name', 'composition', 'sku', 'skuBarCode', 'form', 'package', 'indication',
          'moa', 'category', 'fromLabo', 'country', 'schemeSale', 'fullPrice', 'invenroryStock', 'soldOut',
          'holdStock', 'totalSold', 'totalHoldStock', 'importBy', 'importDate', 'expiredDate', 'cambodiaLicience'
        ];
        var headers = hasHeaderRow ? firstRow : defaultColumns;
        var startIndex = hasHeaderRow ? 1 : 0;
        var rows = [];
        for (var i = startIndex; i < matrix.length; i++) {
          var rowVals = matrix[i] || [];
          var obj = {};
          var hasAnyValue = false;
          for (var c = 0; c < headers.length; c++) {
            var key = headers[c];
            if (!key) continue;
            var val = rowVals[c];
            if (val !== '' && val !== null && val !== undefined) hasAnyValue = true;
            obj[String(key)] = val;
          }
          if (hasAnyValue) rows.push(obj);
        }
        return rows;
      }
      function importProductsFromRows(rows) {
        var added = 0;
        var skipped = 0;
        var newRows = [];
        var usedSkuSet = buildExistingSkuSet();

        rows.forEach(function (raw, rowIndex) {
          var row = normalizeRowKeys(raw);
          var product = {
            imageProduct: String(readCell(row, ['imageproduct', 'imageurl', 'image']) || ''),
            name: String(readCell(row, ['name', 'productname']) || '').trim(),
            composition: String(readCell(row, ['composition']) || '').trim(),
            sku: normalizeSku(readCell(row, ['sku', 'productsku'])),
            skuBarCode: String(readCell(row, ['skubarcode', 'barcode']) || '').trim(),
            form: String(readCell(row, ['form']) || '').trim(),
            package: String(readCell(row, ['package']) || '').trim(),
            indication: String(readCell(row, ['indication']) || '').trim(),
            moa: String(readCell(row, ['moa']) || '').trim(),
            category: String(readCell(row, ['category']) || '').trim(),
            fromLabo: String(readCell(row, ['fromlabo']) || '').trim(),
            country: String(readCell(row, ['country']) || '').trim(),
            schemeSale: String(readCell(row, ['schemesale']) || '').trim(),
            fullPrice: readCell(row, ['fullprice']),
            invenroryStock: readCell(row, ['invenrorystock', 'inventorystock']),
            soldOut: readCell(row, ['soldout']),
            holdStock: readCell(row, ['holdstock']),
            totalSold: readCell(row, ['totalsold']),
            totalHoldStock: readCell(row, ['totalholdstock']),
            importBy: String(readCell(row, ['importby']) || '').trim(),
            importDate: String(readCell(row, ['importdate']) || '').trim(),
            expiredDate: String(readCell(row, ['expireddate']) || '').trim(),
            cambodiaLicience: String(readCell(row, ['cambodialicience', 'cambodialicence', 'cambodialicense']) || '').trim()
          };
          if (!product.sku) product.sku = generateImportSku(product.name, usedSkuSet, rowIndex);
          if (usedSkuSet[product.sku]) {
            product.sku = generateImportSku(product.name, usedSkuSet, rowIndex);
          } else {
            usedSkuSet[product.sku] = true;
          }
          if (!product.skuBarCode) product.skuBarCode = skuToBarcode(product.sku);
          recalcDerivedForProduct(product);
          newRows.push(product);
          added += 1;
        });
        if (newRows.length) {
          products = newRows.concat(products);
        }

        return {
          added: added,
          updated: 0,
          skipped: skipped
        };
      }
      function handleExcelImport(file) {
        return new Promise(function (resolve, reject) {
          if (!file) {
            resolve({ added: 0, updated: 0, skipped: 0, rows: 0 });
            return;
          }
          if (!window.XLSX) {
            reject(new Error('Excel parser not loaded. Check internet and reload page.'));
            return;
          }
          var reader = new FileReader();
          reader.onload = function (event) {
            try {
              var workbook = window.XLSX.read(event.target.result, { type: 'array' });
              var sheetNames = Array.isArray(workbook.SheetNames) ? workbook.SheetNames : [];
              if (!sheetNames.length) {
                resolve({ added: 0, updated: 0, skipped: 0, rows: 0 });
                return;
              }
              var allRows = [];
              sheetNames.forEach(function (sheetName) {
                var sheet = workbook.Sheets[sheetName];
                if (!sheet) return;
                var rows = rowsFromSheet(sheet);
                if (rows.length) allRows = allRows.concat(rows);
              });
              if (!allRows.length) {
                resolve({ added: 0, updated: 0, skipped: 0, rows: 0 });
                return;
              }
              var stats = importProductsFromRows(allRows);
              stats.rows = allRows.length;
              resolve(stats);
            } catch (err) {
              reject(err);
            }
          };
          reader.onerror = function () {
            reject(new Error('Could not read file.'));
          };
          reader.readAsArrayBuffer(file);
        });
      }
      function startPendingImport() {
        if (!pendingImportFiles.length) {
          setStatus('Choose file(s) first, then click Start.', true);
          window.alert('No files selected. Please click Upload first.');
          return;
        }
        var startBtn = qs('startImportBtn');
        startBtn.disabled = true;
        setStatus('Import started... please wait.', false);
        var tasks = pendingImportFiles.map(function (file) { return handleExcelImport(file); });
        Promise.all(tasks).then(function (allStats) {
          var totals = allStats.reduce(function (acc, stat) {
            acc.added += stat.added || 0;
            acc.updated += stat.updated || 0;
            acc.skipped += stat.skipped || 0;
            acc.rows += stat.rows || 0;
            return acc;
          }, { added: 0, updated: 0, skipped: 0, rows: 0 });
          if (!totals.added && !totals.updated) {
            var emptyMsg = 'Import finished: no valid rows found in selected files.';
            setStatus(emptyMsg, true);
            window.alert(emptyMsg);
            pendingImportFiles = [];
            return;
          }
          saveProducts();
          var doneMsg = 'Import finished. Files: ' + pendingImportFiles.length + ', Rows: ' + totals.rows + ', Added: ' + totals.added + ', Updated: ' + totals.updated + ', Skipped: ' + totals.skipped;
          setStatus(doneMsg, false);
          window.alert(doneMsg);
          pendingImportFiles = [];
        }).catch(function (err) {
          var failMsg = 'Import failed: ' + err.message;
          setStatus(failMsg, true);
          window.alert(failMsg);
        }).finally(function () {
          qs('excelImportFile').value = '';
          startBtn.disabled = true;
        });
      }
      function saveProducts() {
        window.PharmaStore.setItem(STORAGE_KEY, JSON.stringify(products));
        setStatus('Products saved: ' + products.length, false);
      }

      qs('imagePicker').addEventListener('click', function () {
        qs('imageFile').click();
      });
      qs('imagePicker').addEventListener('keydown', function (event) {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          qs('imageFile').click();
        }
      });
      qs('imageFile').addEventListener('change', function (event) {
        var file = event.target.files && event.target.files[0];
        if (!file) return;
        optimizeImageFile(file, 720).then(function (dataUrl) {
          qs('imagePreview').src = dataUrl;
          qs('imageProduct').value = dataUrl;
          setStatus('Image selected and optimized.', false);
        }).catch(function (err) {
          setStatus('Image error: ' + err.message, true);
        });
      });
      qs('sku').addEventListener('input', function (event) {
        qs('skuBarCode').value = skuToBarcode(event.target.value);
      });
      qs('fullPrice').addEventListener('input', recalcDerivedFields);
      qs('invenroryStock').addEventListener('input', recalcDerivedFields);
      qs('soldOut').addEventListener('input', recalcDerivedFields);
      qs('pickExcelBtn').addEventListener('click', function () {
        qs('excelImportFile').click();
      });
      qs('startImportBtn').addEventListener('click', function () {
        startPendingImport();
      });
      qs('clearColumnsBtn').addEventListener('click', function () {
        clearFormForNewProduct();
      });
      qs('excelImportFile').addEventListener('change', function (event) {
        pendingImportFiles = Array.prototype.slice.call(event.target.files || []);
        if (!pendingImportFiles.length) {
          qs('startImportBtn').disabled = true;
          return;
        }
        qs('startImportBtn').disabled = false;
        setStatus('Selected files: ' + pendingImportFiles.length + '. Click Start to import.', false);
      });

      qs('productForm').addEventListener('submit', function (event) {
        event.preventDefault();
        var data = new FormData(event.target);
        var product = {
          imageProduct: data.get('imageProduct') || '',
          name: data.get('name') || '',
          composition: data.get('composition') || '',
          sku: data.get('sku') || '',
          skuBarCode: data.get('skuBarCode') || '',
          form: data.get('form') || '',
          package: data.get('package') || '',
          indication: data.get('indication') || '',
          moa: data.get('moa') || '',
          category: data.get('category') || '',
          fromLabo: data.get('fromLabo') || '',
          country: data.get('country') || '',
          schemeSale: data.get('schemeSale') || '',
          fullPrice: data.get('fullPrice') || '',
          invenroryStock: data.get('invenroryStock') || '',
          soldOut: data.get('soldOut') || '',
          holdStock: data.get('holdStock') || '',
          totalSold: data.get('totalSold') || '',
          totalHoldStock: data.get('totalHoldStock') || '',
          importBy: data.get('importBy') || '',
          importDate: data.get('importDate') || '',
          expiredDate: data.get('expiredDate') || '',
          cambodiaLicience: data.get('cambodiaLicience') || ''
        };

        product.sku = normalizeSku(product.sku);
        product.name = String(product.name || '').trim();
        if (!activeEdit && !product.name) {
          setStatus('Name is required.', true);
          return;
        }
        recalcDerivedFields();
        product.holdStock = qs('holdStock').value || '0';
        product.totalSold = qs('totalSold').value || '0.00';
        product.totalHoldStock = qs('totalHoldStock').value || '0.00';

        if (!activeEdit) {
          product.skuBarCode = skuToBarcode(product.sku);
        }

        if (!activeEdit && product.sku && products.some(function (p) { return normalizeSku(p.sku) === product.sku; })) {
          setStatus('SKU already exists. Use a unique SKU.', true);
          return;
        }

        if (activeEdit) {
          var targetIndex = activeEdit.sourceIndex;
          if (!(Number.isInteger(targetIndex) && targetIndex >= 0 && targetIndex < products.length)) {
            targetIndex = products.findIndex(function (p) { return normalizeSku(p.sku) === activeEdit.sourceSku; });
          }
          if (targetIndex < 0) {
            setStatus('Edit target not found. Re-open from Saved Products.', true);
            return;
          }
          var currentSku = normalizeSku((products[targetIndex] && products[targetIndex].sku) || activeEdit.sourceSku || '');
          if (!product.sku) product.sku = currentSku;
          if (!product.skuBarCode) product.skuBarCode = skuToBarcode(product.sku);
          var duplicateIndex = products.findIndex(function (p, idx) {
            return idx !== targetIndex && normalizeSku(p.sku) === product.sku;
          });
          if (duplicateIndex >= 0) {
            setStatus('SKU already exists in another row.', true);
            return;
          }
          products[targetIndex] = Object.assign({}, products[targetIndex], product);
          try {
            saveProducts();
            removeEditPayload();
            setStatus('Product updated successfully. Redirecting...', false);
            window.location.href = 'Saved_Products.html';
          } catch (err) {
            setStatus('Update failed: ' + err.message, true);
          }
          return;
        }

        products.unshift(product);
        resetFormState();
        try {
          saveProducts();
          setStatus('Product added and saved. Redirecting...', false);
          window.location.href = 'Saved_Products.html';
        } catch (err) {
          setStatus('Save failed: ' + err.message, true);
        }
      });

      var statusHost = document.createElement('div');
      statusHost.id = 'pageStatus';
      statusHost.className = 'status';
      statusHost.setAttribute('aria-live', 'polite');
      qs('productForm').insertAdjacentElement('afterend', statusHost);

      products = loadProducts();
      var editPayload = loadEditPayload() || loadEditPayloadFromUrl();
      if (editPayload) {
        applyEditToForm(editPayload);
        setStatus('Edit mode: update selected product then click Update Product.', false);
      } else {
        removeEditPayload();
        setStatus('Ready to save product.', false);
      }
    })();




