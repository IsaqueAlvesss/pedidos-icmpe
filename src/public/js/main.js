document.addEventListener('DOMContentLoaded', () => {
  const alerts = document.querySelectorAll('.alert');
  if (alerts.length) {
    setTimeout(() => {
      alerts.forEach((alert) => {
        alert.classList.remove('show');
        alert.classList.add('fade');
        setTimeout(() => alert.remove(), 400);
      });
    }, 4000);
  }

  const shell = document.querySelector('.app-shell');
  const toggle = document.querySelector('[data-sidebar-toggle]');
  const overlay = document.querySelector('[data-sidebar-overlay]');

  if (toggle && shell) {
    toggle.addEventListener('click', () => {
      shell.classList.toggle('sidebar-open');
      toggle.classList.toggle('is-open');
    });
  }

  if (overlay && shell) {
    overlay.addEventListener('click', () => {
      shell.classList.remove('sidebar-open');
      if (toggle) toggle.classList.remove('is-open');
    });
  }

  const currencyInputs = Array.from(document.querySelectorAll('.currency-input'));
  if (currencyInputs.length) {
    const formatCurrencyBRL = (raw) => {
      const digits = String(raw || '').replace(/\D/g, '');
      if (!digits) return '';
      const value = Number(digits) / 100;
      return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
    };

    currencyInputs.forEach((input) => {
      input.addEventListener('input', () => {
        const formatted = formatCurrencyBRL(input.value);
        input.value = formatted;
      });

      input.addEventListener('blur', () => {
        const formatted = formatCurrencyBRL(input.value);
        input.value = formatted;
      });
    });
  }

  const links = Array.from(document.querySelectorAll('.app-sidebar .nav-link'));
  const currentPath = window.location.pathname;
  let activeLink = null;
  let longestMatch = 0;

  links.forEach((link) => {
    const href = link.getAttribute('href');
    if (!href || href === '#' || link.dataset.disabled === 'true') return;
    if (currentPath === href || (href !== '/' && currentPath.startsWith(href))) {
      if (href.length > longestMatch) {
        longestMatch = href.length;
        activeLink = link;
      }
    }
  });

  if (activeLink) {
    activeLink.classList.add('is-active');
  }

  links.forEach((link) => {
    if (link.dataset.disabled === 'true') {
      link.addEventListener('click', (event) => {
        event.preventDefault();
      });
    }
  });

  const preview = document.getElementById('orcamentos-preview');

  let previewObjectUrls = [];

  const resetPreview = () => {
    previewObjectUrls.forEach((url) => {
      try {
        URL.revokeObjectURL(url);
      } catch (err) {
        // ignore
      }
    });
    previewObjectUrls = [];
    if (preview) preview.innerHTML = '';
  };

  const buildPreviewItem = (file) => {
    const item = document.createElement('div');
    item.className = 'upload-item';

    if (file.type.startsWith('image/')) {
      const img = document.createElement('img');
      img.className = 'upload-thumb';
      const url = URL.createObjectURL(file);
      previewObjectUrls.push(url);
      img.src = url;
      img.alt = file.name;
      img.loading = 'lazy';
      img.decoding = 'async';
      item.appendChild(img);
    } else {
      const badge = document.createElement('div');
      badge.className = 'upload-badge';
      badge.textContent = 'PDF';
      item.appendChild(badge);
    }

    const info = document.createElement('div');
    info.className = 'upload-info';

    const name = document.createElement('div');
    name.className = 'upload-name';
    name.textContent = file.name;

    const meta = document.createElement('div');
    meta.className = 'upload-meta';
    meta.textContent = `${Math.round(file.size / 1024)} KB`;

    info.appendChild(name);
    info.appendChild(meta);
    item.appendChild(info);

    return item;
  };

  const renderPreview = (files) => {
    if (!preview) return;
    resetPreview();
    files.forEach((file) => {
      preview.appendChild(buildPreviewItem(file));
    });
  };

  const uploadInput = document.getElementById('orcamentos-input');
  if (uploadInput && preview) {
    let storedFiles = [];

    uploadInput.addEventListener('change', () => {
      const incoming = Array.from(uploadInput.files || []);
      if (incoming.length === 0) return;

      if (incoming.length >= 3) {
        storedFiles = incoming.slice(0, 3);
      } else {
        const merged = [...storedFiles, ...incoming];
        const seen = new Set();
        const unique = [];
        merged.forEach((file) => {
          const key = `${file.name}-${file.size}-${file.lastModified}`;
          if (!seen.has(key)) {
            seen.add(key);
            unique.push(file);
          }
        });
        storedFiles = unique.slice(0, 3);
      }

      const dt = new DataTransfer();
      storedFiles.forEach((file) => dt.items.add(file));
      uploadInput.files = dt.files;

      if (storedFiles.length !== 3) {
        uploadInput.setCustomValidity('Selecione exatamente 3 arquivos.');
      } else {
        uploadInput.setCustomValidity('');
      }

      renderPreview(storedFiles);
    });
  } else {
    const uploadInputs = Array.from(document.querySelectorAll('.orcamento-file'));
    if (uploadInputs.length && preview) {
      const refresh = () => {
        const files = uploadInputs
          .map((input) => (input.files && input.files[0] ? input.files[0] : null))
          .filter(Boolean);
        renderPreview(files);
      };

      uploadInputs.forEach((input) => {
        input.addEventListener('change', refresh);
      });
    }
  }
});
