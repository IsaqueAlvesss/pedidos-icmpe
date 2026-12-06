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

  const shell = document.querySelector('[data-shell]');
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

  const currencyInputs = Array.from(document.querySelectorAll('.currency-input, .money-input'));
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

  document.querySelectorAll('[data-template-target]').forEach((button) => {
    button.addEventListener('click', () => {
      const targetName = button.dataset.templateTarget;
      const template = button.dataset.template || '';
      const target = document.querySelector(`[name="${targetName}"]`);
      if (!target) return;
      const separator = target.value.trim() ? '\n\n' : '';
      target.value = `${target.value.trim()}${separator}${template}`.trim();
      target.focus();
    });
  });

  // Código da igreja -> cartão "Esta é a sua igreja?" -> OK preenche o formulário
  const churchLookupButton = document.querySelector('[data-church-lookup]');
  const churchLookupResult = document.querySelector('[data-church-result]');
  const churchCard = document.querySelector('[data-church-card]');
  const churchCodeInput = document.getElementById('church_code');
  const churchConfirmation = document.getElementById('church_confirmed');
  if (churchLookupButton && churchCodeInput && churchCard) {
    let lastCode = '';
    let filledCode = '';
    let lookupVersion = 0;
    let previousCode = churchCodeInput.value.replace(/\D/g, '');
    const setHint = (text) => { if (churchLookupResult) churchLookupResult.textContent = text; };
    const el = (tag, cls, text) => {
      const node = document.createElement(tag);
      if (cls) node.className = cls;
      if (text !== undefined) node.textContent = text;
      return node;
    };
    const fill = (church) => {
      const fields = {
        church_name: church.church_name,
        pastor_name: church.pastor_name,
        district: church.district,
        area: church.area
      };
      Object.entries(fields).forEach(([id, value]) => {
        const input = document.getElementById(id);
        if (input) {
          input.value = value || '';
          input.dispatchEvent(new Event('input', { bubbles: true }));
          input.dispatchEvent(new Event('change', { bubbles: true }));
        }
      });
    };
    const hideCard = () => { churchCard.hidden = true; churchCard.replaceChildren(); };

    const showCard = (church) => {
      if (churchConfirmation) churchConfirmation.checked = false;
      churchCard.replaceChildren();
      churchCard.classList.remove('is-confirmed');
      churchCard.appendChild(el('span', 'pt-church-kicker', 'Esta é a sua igreja?'));
      const body = el('div', 'pt-church-body');
      const name = el('strong', 'pt-church-name', church.church_name);
      const code = el('span', 'pt-church-code', 'Código ' + church.church_code);
      const district = el('span', 'pt-church-pastor', 'Polo: ' + (church.district || 'não informado'));
      const area = el('span', 'pt-church-pastor', 'Área: ' + (church.area || 'não informada'));
      const pastor = el('span', 'pt-church-pastor');
      pastor.append('Pastor: ', el('b', '', church.pastor_name || 'não informado'));
      body.append(name, code, district, area, pastor);
      churchCard.appendChild(body);
      if (church.pastor_incompleto) {
        churchCard.appendChild(el('small', 'pt-church-warn', 'O nome do pastor está incompleto na nossa lista. Depois de confirmar, complete no campo "Pastor responsável".'));
      }
      const actions = el('div', 'pt-church-actions');
      const ok = el('button', 'pt-church-ok', 'OK, é minha igreja');
      ok.type = 'button';
      const no = el('button', 'pt-church-no', 'Não é');
      no.type = 'button';
      actions.append(ok, no);
      churchCard.appendChild(actions);
      churchCard.hidden = false;

      ok.addEventListener('click', () => {
        if (churchCodeInput.value.replace(/\D/g, '') !== church.church_code) return;
        fill(church);
        filledCode = church.church_code;
        if (churchConfirmation) {
          churchConfirmation.checked = true;
          churchConfirmation.dispatchEvent(new Event('change', { bubbles: true }));
        }
        churchCard.replaceChildren();
        churchCard.classList.add('is-confirmed');
        const done = el('div', 'pt-church-done');
        done.append(el('strong', '', '✓ ' + church.church_name), el('span', '', 'Polo ' + (church.district || '-') + ' · ' + (church.area || '') + ' · Pastor ' + (church.pastor_name || '-') + ' · dados preenchidos abaixo'));
        churchCard.appendChild(done);
        const missing = ['district'].find((id) => { const i = document.getElementById(id); return i && !i.value.trim(); });
        setHint(missing ? 'Agora informe o polo da igreja.' : 'Dados confirmados. Continue preenchendo seu nome e o pedido.');
        const next = document.getElementById(missing || 'requester_name');
        if (next) next.focus();
      });
      no.addEventListener('click', () => {
        lastCode = '';
        if (churchConfirmation) churchConfirmation.checked = false;
        hideCard();
        setHint('Confira o código digitado. Se estiver certo, preencha os dados da igreja manualmente.');
        churchCodeInput.focus();
        churchCodeInput.select();
      });
      ok.focus({ preventScroll: true });
    };

    const lookup = async () => {
      const code = churchCodeInput.value.replace(/\D/g, '');
      if (!code) {
        hideCard();
        setHint('Informe o código da igreja para buscar.');
        return;
      }
      if (code === lastCode && (!churchCard.hidden || churchLookupButton.disabled)) return;
      const version = ++lookupVersion;
      lastCode = code;
      churchLookupButton.disabled = true;
      const originalText = churchLookupButton.textContent;
      churchLookupButton.textContent = 'Buscando…';
      try {
        const response = await fetch('/os/igrejas/' + encodeURIComponent(code));
        if (version !== lookupVersion || code !== churchCodeInput.value.replace(/\D/g, '')) return;
        if (response.status === 429) { setHint('Muitas buscas seguidas. Aguarde alguns minutos.'); hideCard(); return; }
        const data = await response.json();
        if (version !== lookupVersion || code !== churchCodeInput.value.replace(/\D/g, '')) return;
        if (!data.found) {
          hideCard();
          setHint('Código não encontrado na lista de igrejas de PE. Confira o número ou preencha os dados manualmente.');
          return;
        }
        setHint('');
        showCard(data.church);
      } catch (err) {
        if (version !== lookupVersion) return;
        hideCard();
        setHint('Não foi possível buscar a igreja agora. Preencha os dados manualmente.');
      } finally {
        if (version === lookupVersion) {
          churchLookupButton.disabled = false;
          churchLookupButton.textContent = originalText;
        }
      }
    };

    churchLookupButton.addEventListener('click', lookup);
    churchCodeInput.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') { event.preventDefault(); lookup(); }
    });
    // códigos de PE têm 6 dígitos: busca sozinho ao completar
    churchCodeInput.addEventListener('input', () => {
      const code = churchCodeInput.value.replace(/\D/g, '');
      if (code === previousCode) return;
      previousCode = code;
      lookupVersion++;
      hideCard();
      if (churchConfirmation) churchConfirmation.checked = false;
      if (filledCode && code !== filledCode) { fill({}); filledCode = ''; }
      churchLookupButton.disabled = false;
      churchLookupButton.textContent = 'Buscar';
      lastCode = '';
      if (code.length === 6 && code !== lastCode) lookup();
      if (code.length < 6) setHint('Digite os 6 números do código da igreja.');
    });
  }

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
  const extraPhotos = document.getElementById('extra-photos');
  if (extraPhotos) {
    let extras = [];
    let urls = [];
    const count = document.getElementById('extra-photos-count');
    const gallery = document.getElementById('extra-photos-preview');
    const syncExtras = () => {
      const transfer = new DataTransfer();
      extras.forEach(file => transfer.items.add(file));
      extraPhotos.files = transfer.files;
      urls.forEach(url => URL.revokeObjectURL(url));
      urls = [];
      gallery.replaceChildren();
      count.textContent = extras.length ? `${extras.length} de 7 fotos extras selecionadas` : '';
      extras.forEach((file, index) => {
        const card = document.createElement('div');
        card.className = 'pt-extra-photo';
        const img = document.createElement('img');
        const url = URL.createObjectURL(file);
        urls.push(url);
        img.src = url;
        img.alt = file.name;
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = '×';
        remove.setAttribute('aria-label', `Remover ${file.name}`);
        remove.addEventListener('click', () => { extras.splice(index, 1); syncExtras(); });
        card.append(img, remove);
        gallery.append(card);
      });
    };
    extraPhotos.addEventListener('change', () => {
      const incoming = Array.from(extraPhotos.files || []);
      const merged = [...extras];
      incoming.forEach(file => {
        if (!merged.some(saved => saved.name === file.name && saved.size === file.size && saved.lastModified === file.lastModified)) merged.push(file);
      });
      const invalid = merged.length > 7 ? 'Você pode adicionar até 7 fotos extras. Remova uma para trocar.' : incoming.some(file => !['image/jpeg', 'image/png'].includes(file.type) || file.size > 10 * 1024 * 1024) ? 'Escolha fotos JPG ou PNG de até 10MB.' : '';
      if (!invalid) extras = merged;
      syncExtras();
      if (invalid) count.textContent = invalid;
    });
  }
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

// ---- Vídeo no formulário público + galeria de evidências no painel ----
document.addEventListener('DOMContentLoaded', () => {
  const VIDEO_MAX = 100 * 1024 * 1024;
  const videoInput = document.getElementById('video-file');
  const videoPreview = document.querySelector('[data-video-preview]');
  let videoUrl = null;

  if (videoInput && videoPreview) {
    videoInput.addEventListener('change', () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      videoPreview.innerHTML = '';
      videoPreview.hidden = true;
      const file = videoInput.files && videoInput.files[0];
      if (!file) return;

      if (file.size > VIDEO_MAX) {
        videoInput.value = '';
        videoPreview.hidden = false;
        videoPreview.innerHTML = '<div class="alert alert-warning mb-0">Este vídeo tem mais de 100MB. Grave um trecho mais curto ou envie pelo link (YouTube/Drive).</div>';
        return;
      }

      videoUrl = URL.createObjectURL(file);
      const video = document.createElement('video');
      video.src = videoUrl;
      video.controls = true;
      video.muted = true;
      video.playsInline = true;
      const info = document.createElement('small');
      info.className = 'os-inline-help';
      info.textContent = `${file.name} · ${(file.size / (1024 * 1024)).toFixed(1)} MB`;
      videoPreview.append(video, info);
      videoPreview.hidden = false;
    });
  }

  const submitButton = document.querySelector('[data-submit-os]');
  if (submitButton) {
    submitButton.closest('form').addEventListener('submit', () => {
      submitButton.disabled = true;
      submitButton.textContent = 'Enviando… não feche a página';
    });
  }

  // Galeria em tela cheia (painel de análise)
  const thumbs = Array.from(document.querySelectorAll('[data-lightbox]'));
  if (!thumbs.length) return;

  const overlay = document.createElement('div');
  overlay.className = 'evidence-lightbox';
  overlay.hidden = true;
  overlay.innerHTML = `
    <button type="button" class="lb-close" aria-label="Fechar">×</button>
    <button type="button" class="lb-prev" aria-label="Anterior">‹</button>
    <figure><img alt=""><figcaption></figcaption></figure>
    <button type="button" class="lb-next" aria-label="Próxima">›</button>
    <div class="lb-tools">
      <button type="button" data-lb-rotate>Girar</button>
      <a data-lb-open target="_blank" rel="noopener">Abrir original</a>
    </div>`;
  document.body.appendChild(overlay);

  const img = overlay.querySelector('img');
  const caption = overlay.querySelector('figcaption');
  const openLink = overlay.querySelector('[data-lb-open]');
  let index = 0;
  let rotation = 0;
  let zoomed = false;

  const show = (i) => {
    index = (i + thumbs.length) % thumbs.length;
    const el = thumbs[index];
    rotation = 0;
    zoomed = false;
    img.style.transform = '';
    img.classList.remove('is-zoomed');
    img.src = el.dataset.full || el.getAttribute('href');
    caption.textContent = `${index + 1}/${thumbs.length} · ${el.dataset.caption || ''}`;
    openLink.href = img.src;
    overlay.hidden = false;
    document.body.style.overflow = 'hidden';
  };
  const close = () => {
    overlay.hidden = true;
    document.body.style.overflow = '';
  };
  const applyTransform = () => {
    img.style.transform = `rotate(${rotation}deg)${zoomed ? ' scale(2)' : ''}`;
  };

  thumbs.forEach((el, i) => {
    el.addEventListener('click', (event) => {
      event.preventDefault();
      show(i);
    });
  });
  overlay.querySelector('.lb-close').addEventListener('click', close);
  overlay.querySelector('.lb-prev').addEventListener('click', () => show(index - 1));
  overlay.querySelector('.lb-next').addEventListener('click', () => show(index + 1));
  overlay.querySelector('[data-lb-rotate]').addEventListener('click', () => {
    rotation = (rotation + 90) % 360;
    applyTransform();
  });
  img.addEventListener('click', () => {
    zoomed = !zoomed;
    img.classList.toggle('is-zoomed', zoomed);
    applyTransform();
  });
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) close();
  });
  document.addEventListener('keydown', (event) => {
    if (overlay.hidden) return;
    if (event.key === 'Escape') close();
    if (event.key === 'ArrowLeft') show(index - 1);
    if (event.key === 'ArrowRight') show(index + 1);
  });
});

// ---- Portal público: reduz fotos grandes antes de enviar (internet fraca) ----
let pendingPhotos = 0;
const PHOTO_MAX_SIDE = 1920;
const PHOTO_MIN_BYTES = 900 * 1024; // abaixo disso, envia como está

function compressPhoto(file) {
  return new Promise((resolve) => {
    if (!['image/jpeg', 'image/png'].includes(file.type) || file.size < PHOTO_MIN_BYTES) return resolve(file);
    const img = new Image();
    const src = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(src);
      const scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.naturalWidth * scale);
      canvas.height = Math.round(img.naturalHeight * scale);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => {
        if (!blob || blob.size >= file.size) return resolve(file);
        const name = file.name.replace(/\.[^.]+$/, '') + '.jpg';
        resolve(new File([blob], name, { type: 'image/jpeg', lastModified: Date.now() }));
      }, 'image/jpeg', 0.82);
    };
    img.onerror = () => { URL.revokeObjectURL(src); resolve(file); };
    img.src = src;
  });
}

document.addEventListener('submit', (event) => {
  if (pendingPhotos > 0) {
    event.preventDefault();
    event.stopImmediatePropagation();
    const btn = event.target.querySelector('[type="submit"]');
    if (btn) { btn.disabled = true; btn.textContent = 'Preparando fotos…'; }
    const wait = setInterval(() => {
      if (pendingPhotos === 0) { clearInterval(wait); if (btn) btn.disabled = false; event.target.requestSubmit ? event.target.requestSubmit() : event.target.submit(); }
    }, 200);
  }
}, true);

// ---- Portal público: miniaturas das fotos e LEDs dos canais ----
document.addEventListener('DOMContentLoaded', () => {
  document.querySelectorAll('.pt-shot input[type="file"]').forEach((input) => {
    let url = null;
    input.addEventListener('change', async () => {
      const shot = input.closest('.pt-shot');
      const frame = shot.querySelector('.pt-shot-frame');
      if (url) URL.revokeObjectURL(url);
      let file = input.files && input.files[0];
      if (file && !input.dataset.compressed) {
        shot.classList.add('is-busy');
        pendingPhotos += 1;
        try {
          const smaller = await compressPhoto(file);
          if (smaller !== file && window.DataTransfer) {
            const dt = new DataTransfer();
            dt.items.add(smaller);
            input.files = dt.files;
            file = smaller;
          }
        } catch (e) { /* mantém a foto original */ }
        pendingPhotos -= 1;
        shot.classList.remove('is-busy');
      }
      if (!file) {
        frame.style.backgroundImage = '';
        shot.classList.remove('has-file');
        return;
      }
      url = URL.createObjectURL(file);
      frame.style.backgroundImage = `url("${url}")`;
      shot.classList.add('has-file');
    });
  });

  const form = document.querySelector('[data-channel-form]');
  if (!form) return;

  const isFilled = (el) => {
    if (el.type === 'radio') return !!form.querySelector(`input[name="${el.name}"]:checked`);
    if (el.type === 'checkbox') return el.checked;
    if (el.type === 'file') return el.files && el.files.length > 0;
    return String(el.value || '').trim() !== '';
  };

  const update = () => {
    form.querySelectorAll('[data-channel]').forEach((channel) => {
      const required = Array.from(channel.querySelectorAll('[required]'));
      const seen = new Set();
      const unique = required.filter((el) => {
        const key = el.type === 'radio' ? `r:${el.name}` : el;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      const done = unique.filter(isFilled).length;
      const state = done === 0 ? 'off' : (done === unique.length ? 'ok' : 'partial');
      const meter = form.querySelector(`[data-meter="${channel.dataset.channel}"]`);
      if (meter) meter.dataset.state = state;
      channel.dataset.state = state;
    });
  };

  form.addEventListener('input', update);
  form.addEventListener('change', update);
  update();

  form.querySelectorAll('[data-meter]').forEach((meter) => {
    meter.addEventListener('click', () => {
      const target = form.querySelector(`[data-channel="${meter.dataset.meter}"]`);
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });
});

// Linhas de tabela clicáveis
document.addEventListener('click', (event) => {
  const row = event.target.closest('tr[data-href]');
  if (!row || event.target.closest('a, button, input, select, label')) return;
  window.location.href = row.dataset.href;
});

// Aprovar só libera com a conferência completa
document.addEventListener('DOMContentLoaded', () => {
  const box = document.querySelector('[data-approve-checks]');
  const btn = document.querySelector('[data-approve-btn]');
  if (!box || !btn) return;
  const sync = () => {
    const checks = Array.from(box.querySelectorAll('input[type="checkbox"]'));
    btn.disabled = !checks.every((c) => c.checked);
  };
  box.addEventListener('change', sync);
  sync();
});

// Filtros que aplicam ao mudar
document.addEventListener('change', (event) => {
  const el = event.target.closest('[data-autosubmit]');
  if (el && el.form) el.form.submit();
});

// "Voltar à lista" volta para a lista de onde veio (mantém filtros)
document.addEventListener('click', (event) => {
  const link = event.target.closest('[data-back]');
  if (!link) return;
  try {
    const ref = new URL(document.referrer);
    if (ref.origin === location.origin && ref.pathname === '/admin/requests') {
      event.preventDefault();
      history.back();
    }
  } catch (err) {
    // sem referer: segue o link normal
  }
});

// ---- Copiar texto (resumo para o COMBENS) ----
document.addEventListener('click', async (event) => {
  const button = event.target.closest('[data-copy-target]');
  if (!button) return;
  const source = document.querySelector(button.dataset.copyTarget);
  if (!source) return;
  const text = source.value || source.textContent || '';
  let ok = false;
  try {
    await navigator.clipboard.writeText(text);
    ok = true;
  } catch (err) {
    const fallback = document.createElement('textarea');
    fallback.value = text;
    fallback.style.position = 'fixed';
    fallback.style.opacity = '0';
    document.body.appendChild(fallback);
    fallback.select();
    try { ok = !!(document.execCommand && document.execCommand('copy')); } catch (copyError) { ok = false; }
    fallback.remove();
    button.focus();
  }
  const original = button.dataset.copyLabel || button.textContent;
  button.dataset.copyLabel = original;
  button.textContent = ok ? (button.dataset.copyDone || 'Copiado!') : 'Não foi possível copiar';
  setTimeout(() => { button.textContent = original; }, 2200);
});

// ---- Rascunho automático do formulário do pastor (só texto; fotos não ficam salvas) ----
document.addEventListener('DOMContentLoaded', () => {
  const KEY = 'icmpe-os-rascunho-v1';
  if (document.querySelector('[data-clear-draft]')) {
    try { localStorage.removeItem(KEY); } catch (e) { /* sem acesso */ }
    return;
  }
  const form = document.querySelector('[data-channel-form]');
  if (!form) return;
  let store;
  try { store = window.localStorage; store.getItem(KEY); } catch (e) { return; }

  const fields = () => Array.from(form.elements).filter((el) => el.name && el.name !== '_csrf' && el.type !== 'file' && el.type !== 'submit' && el.type !== 'button');
  const serverFilled = fields().some((el) => (el.type === 'radio' || el.type === 'checkbox') ? false : String(el.value || '').trim() !== '' && el.tagName !== 'SELECT');

  // restaura (se a página não voltou do servidor já preenchida)
  let saved = null;
  try { saved = JSON.parse(store.getItem(KEY) || 'null'); } catch (e) { saved = null; }
  if (saved && saved.data && !serverFilled) {
    let restored = 0;
    fields().forEach((el) => {
      if (!(el.name in saved.data)) return;
      const v = saved.data[el.name];
      if (el.type === 'radio' || el.type === 'checkbox') { el.checked = el.value === v; } else if (v) { el.value = v; restored += 1; }
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    if (restored) {
      const bar = document.createElement('div');
      bar.className = 'pt-draft-bar';
      const txt = document.createElement('span');
      txt.textContent = 'Recuperamos o que você já tinha digitado. As fotos precisam ser escolhidas de novo.';
      const clear = document.createElement('button');
      clear.type = 'button';
      clear.textContent = 'Começar do zero';
      clear.addEventListener('click', () => { store.removeItem(KEY); window.location.reload(); });
      bar.append(txt, clear);
      form.prepend(bar);
    }
  }

  let timer = null;
  const save = () => {
    const data = {};
    fields().forEach((el) => {
      if (el.type === 'radio' || el.type === 'checkbox') { if (el.checked) data[el.name] = el.value; } else { data[el.name] = el.value; }
    });
    try { store.setItem(KEY, JSON.stringify({ at: Date.now(), data })); } catch (e) { /* cheio */ }
  };
  form.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(save, 400); });
  form.addEventListener('change', () => { clearTimeout(timer); timer = setTimeout(save, 400); });
});

// Confirmação antes de enviar formulários marcados com data-confirm
document.addEventListener('submit', (event) => {
  const form = event.target.closest('form[data-confirm]');
  if (form && !window.confirm(form.getAttribute('data-confirm'))) event.preventDefault();
});
