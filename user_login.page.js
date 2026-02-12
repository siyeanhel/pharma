(function () {
      function qs(id) { return document.getElementById(id); }
      function setStatus(text, isError) {
        var el = qs('authStatus');
        el.textContent = text || '';
        el.className = isError ? 'status error' : 'status';
      }
      function nextPath() {
        var params = new URLSearchParams(window.location.search);
        var next = params.get('next');
        return next || 'index.html';
      }

      var links = document.querySelectorAll('.nav a');
      links.forEach(function (link) {
        if (link.textContent.trim() === 'Login') {
          link.setAttribute('aria-current', 'page');
        }
      });

      (async function () {
        if (!window.PharmaAuth || !window.PharmaAuth.getSession) return;
        var session = await window.PharmaAuth.getSession();
        if (session && session.username) {
          setStatus('Already logged in as ' + session.username + '.', false);
        }
      })();

      (async function () {
        if (!window.PharmaAuth || !window.PharmaAuth.getBootstrap) return;
        var setup = await window.PharmaAuth.getBootstrap();
        if (setup && setup.ok && !setup.allowRegistration) {
          var registerCard = qs('registerCard');
          if (registerCard) {
            registerCard.style.display = 'none';
          }
          setStatus('Registration is closed by server policy. Please login.', false);
        }
      })();

      qs('registerForm').addEventListener('submit', async function (event) {
        event.preventDefault();
        if (!window.PharmaAuth) {
          setStatus('Auth system is not available.', true);
          return;
        }
        var res = await window.PharmaAuth.register(qs('registerUsername').value, qs('registerPassword').value);
        setStatus(res.message, !res.ok);
        if (res.ok) {
          qs('loginUsername').value = qs('registerUsername').value;
          qs('loginPassword').focus();
        }
      });

      qs('loginForm').addEventListener('submit', async function (event) {
        event.preventDefault();
        if (!window.PharmaAuth) {
          setStatus('Auth system is not available.', true);
          return;
        }
        var res = await window.PharmaAuth.login(qs('loginUsername').value, qs('loginPassword').value);
        setStatus(res.message, !res.ok);
        if (res.ok) {
          window.location.href = nextPath();
        }
      });
    })();
