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

    // Rascunho recuperado: mostra a igreja já confirmada sem refazer a busca (e sem apagar o que foi corrigido à mão).
    if (churchCodeInput.form) churchCodeInput.form.addEventListener('pt:draft-restored', () => {
      const code = churchCodeInput.value.replace(/\D/g, '');
      previousCode = code;
      if (!code) return;
      if (!churchConfirmation || !churchConfirmation.checked) {
        if (code.length === 6) lookup();
        return;
      }
      const value = (id) => { const input = document.getElementById(id); return input ? input.value.trim() : ''; };
      filledCode = code;
      lastCode = code;
      churchCard.replaceChildren();
      churchCard.classList.add('is-confirmed');
      const done = el('div', 'pt-church-done');
      done.append(
        el('strong', '', '✓ ' + (value('church_name') || 'Igreja ' + code)),
        el('span', '', 'Polo ' + (value('district') || '-') + ' · ' + (value('area') || '') + ' · Pastor ' + (value('pastor_name') || '-') + ' · dados recuperados')
      );
      churchCard.appendChild(done);
      churchCard.hidden = false;
      setHint('Dados da igreja recuperados. Confira e continue.');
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
      if (extraPhotos.form) extraPhotos.form.dispatchEvent(new CustomEvent('pt:files-changed'));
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
    const filesChanged = () => { if (videoInput.form) videoInput.form.dispatchEvent(new CustomEvent('pt:files-changed')); };
    videoInput.addEventListener('change', () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
      videoPreview.innerHTML = '';
      videoPreview.hidden = true;
      ptVideoCover = null;
      ptVideoCoverPending = null;
      const file = videoInput.files && videoInput.files[0];
      if (!file) { filesChanged(); return; }

      if (file.size > VIDEO_MAX) {
        videoInput.value = '';
        videoPreview.hidden = false;
        videoPreview.innerHTML = '<div class="alert alert-warning mb-0">Este vídeo tem mais de 100MB. Grave um trecho mais curto ou envie pelo link (YouTube/Drive).</div>';
        filesChanged();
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
      filesChanged();

      // Um quadro do vídeo vira a capa no painel e no relatório em PDF.
      ptVideoCoverPending = captureVideoFrame(file).then((shot) => {
        if (!shot || !videoInput.files || videoInput.files[0] !== file) return null;
        ptVideoCover = { source: file, file: new File([shot.blob], 'capa-do-video.jpg', { type: 'image/jpeg', lastModified: Date.now() }), duration: shot.duration };
        return ptVideoCover;
      }).catch(() => null);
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

// ---- Capa do vídeo: um quadro do começo do vídeo, em JPEG (painel e relatório em PDF) ----
// captureVideoFrame(arquivo ou endereço) → { blob, duration } ou null
let ptVideoCover = null; // { source: File do vídeo, file: File da capa, duration }
let ptVideoCoverPending = null;

function captureVideoFrame(source, options = {}) {
  const maxSide = options.maxSide || 1280;
  return new Promise((resolve) => {
    const video = document.createElement('video');
    const url = typeof source === 'string' ? null : URL.createObjectURL(source);
    const marks = [];
    let settled = false;
    const finish = (blob) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
      video.removeAttribute('src');
      try { video.load(); } catch (e) { /* ignora */ }
      if (url) URL.revokeObjectURL(url);
      resolve(blob ? { blob, duration } : null);
    };
    const timer = setTimeout(() => finish(null), options.timeout || 20000);
    // Quadro quase todo preto não serve de capa: tenta mais adiante no vídeo.
    const isDark = (canvas) => {
      try {
        const probe = document.createElement('canvas');
        probe.width = 24; probe.height = 24;
        const pctx = probe.getContext('2d');
        pctx.drawImage(canvas, 0, 0, 24, 24);
        const px = pctx.getImageData(0, 0, 24, 24).data;
        let bright = 0;
        for (let i = 0; i < px.length; i += 4) if (Math.max(px[i], px[i + 1], px[i + 2]) > 40) bright += 1;
        return bright < 24;
      } catch (e) { return false; }
    };
    const grab = () => {
      const w = video.videoWidth;
      const h = video.videoHeight;
      if (!w || !h) return finish(null);
      const scale = Math.min(1, maxSide / Math.max(w, h));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(w * scale);
      canvas.height = Math.round(h * scale);
      try { canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height); } catch (e) { return finish(null); }
      if (isDark(canvas) && marks.length) { video.currentTime = marks.shift(); return; }
      try { canvas.toBlob((blob) => finish(isDark(canvas) ? null : blob), 'image/jpeg', 0.82); } catch (e) { finish(null); }
    };
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.addEventListener('loadedmetadata', () => {
      const d = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
      if (d) marks.push(Math.min(d * 0.5, 4), d * 0.8);
      try { video.currentTime = d ? Math.min(1, d / 3) : 0.1; } catch (e) { finish(null); }
    });
    video.addEventListener('seeked', grab);
    video.addEventListener('error', () => finish(null));
    video.src = url || source;
  });
}

document.addEventListener('submit', (event) => {
  // O formulário do pedido espera as fotos sozinho, dentro do envio em partes.
  if (event.target.dataset && event.target.dataset.osSender === 'on') return;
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
      if (input.form) input.form.dispatchEvent(new CustomEvent('pt:files-changed'));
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

// ---- Formulário do pedido: rascunho no próprio aparelho (texto, fotos e vídeo) ----
// O texto fica no localStorage; fotos e vídeo no IndexedDB. Tudo é apagado quando o pedido é recebido.
const PT_DRAFT_KEY = 'icmpe-os-rascunho-v1';
const PT_SEND_KEY = 'icmpe-os-envio-id';

const ptFileStore = (() => {
  const DB_NAME = 'icmpe-os-rascunho';
  const STORE = 'arquivos';
  const KEY = 'atual';
  let opening = null;
  const open = () => {
    if (!opening) {
      opening = new Promise((resolve, reject) => {
        let request;
        try { request = window.indexedDB.open(DB_NAME, 1); } catch (err) { reject(err); return; }
        request.onupgradeneeded = () => {
          if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error || new Error('indexedDB'));
        request.onblocked = () => reject(new Error('indexedDB bloqueado'));
      });
      opening.catch(() => { opening = null; });
    }
    return opening;
  };
  const run = (mode, action) => {
    if (!window.indexedDB) return Promise.reject(new Error('sem indexedDB'));
    return open().then((db) => new Promise((resolve, reject) => {
      let request = null;
      const tx = db.transaction(STORE, mode);
      tx.oncomplete = () => resolve(request ? request.result : undefined);
      tx.onerror = () => reject(tx.error || new Error('indexedDB'));
      tx.onabort = () => reject(tx.error || new Error('indexedDB'));
      request = action(tx.objectStore(STORE));
    }));
  };
  return {
    read: () => run('readonly', (store) => store.get(KEY)),
    write: (value) => run('readwrite', (store) => store.put(value, KEY)),
    clear: () => run('readwrite', (store) => store.delete(KEY)).catch(() => {})
  };
})();

function ptClearDraft() {
  try {
    window.localStorage.removeItem(PT_DRAFT_KEY);
    window.localStorage.removeItem(PT_SEND_KEY);
  } catch (err) { /* sem acesso */ }
  return ptFileStore.clear();
}

const ptPackFile = (file) => (file ? { name: file.name, type: file.type, lastModified: file.lastModified, blob: file } : null);
const ptPackBuffer = async (file) => {
  if (!file) return null;
  const buffer = file.arrayBuffer ? await file.arrayBuffer() : await new Response(file).arrayBuffer();
  return { name: file.name, type: file.type, lastModified: file.lastModified, buffer };
};
function ptUnpackFile(entry) {
  if (!entry) return null;
  const data = entry.blob || (entry.buffer ? new Blob([entry.buffer], { type: entry.type || '' }) : null);
  if (!data) return null;
  try {
    return new File([data], entry.name || 'arquivo', { type: entry.type || data.type || '', lastModified: entry.lastModified || Date.now() });
  } catch (err) {
    return null;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  if (document.querySelector('[data-clear-draft]')) { ptClearDraft(); return; }
  const form = document.querySelector('form[data-os-form]');
  if (!form) return;
  let store = null;
  try { store = window.localStorage; store.getItem(PT_DRAFT_KEY); } catch (e) { store = null; }

  const shotInputs = Array.from(form.querySelectorAll('.pt-shot input[type="file"]'));
  const extraInput = form.querySelector('#extra-photos');
  const videoInput = form.querySelector('#video-file');
  const canSetFiles = (() => { try { return !!new DataTransfer().files; } catch (e) { return false; } })();
  const fields = () => Array.from(form.elements).filter((el) => el.name && el.name !== '_csrf' && el.type !== 'file' && el.type !== 'submit' && el.type !== 'button');
  // Página que voltou do servidor já preenchida (envio sem JavaScript): o texto de lá vale mais que o rascunho.
  const serverFilled = fields().some((el) => el.type !== 'radio' && el.type !== 'checkbox' && el.tagName !== 'SELECT' && String(el.value || '').trim() !== '');
  let restoring = true;

  let textTimer = null;
  const saveText = () => {
    if (!store) return;
    const data = {};
    fields().forEach((el) => {
      if (el.type === 'radio' || el.type === 'checkbox') { if (el.checked) data[el.name] = el.value; } else { data[el.name] = el.value; }
    });
    try { store.setItem(PT_DRAFT_KEY, JSON.stringify({ at: Date.now(), data })); } catch (e) { /* sem espaço */ }
  };
  const scheduleText = () => { if (restoring) return; clearTimeout(textTimer); textTimer = setTimeout(saveText, 400); };

  let fileTimer = null;
  let fileQueue = Promise.resolve();
  const saveFiles = () => {
    const files = {
      shots: shotInputs.map((input) => (input.files && input.files[0]) || null),
      extras: extraInput ? Array.from(extraInput.files || []) : [],
      video: (videoInput && videoInput.files && videoInput.files[0]) || null
    };
    const hasAny = files.shots.some(Boolean) || files.extras.length > 0 || !!files.video;
    // Tenta guardar tudo; sem espaço, guarda só as fotos; por último, as fotos como dados simples.
    const versions = [
      async () => ({ shots: files.shots.map(ptPackFile), extras: files.extras.map(ptPackFile), video: ptPackFile(files.video) }),
      async () => ({ shots: files.shots.map(ptPackFile), extras: files.extras.map(ptPackFile), video: null, videoSkipped: !!files.video }),
      async () => ({ shots: await Promise.all(files.shots.map(ptPackBuffer)), extras: await Promise.all(files.extras.map(ptPackBuffer)), video: null, videoSkipped: !!files.video })
    ];
    fileQueue = fileQueue.then(async () => {
      if (!hasAny) { await ptFileStore.clear(); return; }
      for (const build of versions) {
        try { await ptFileStore.write({ at: Date.now(), ...(await build()) }); return; } catch (err) { /* próxima forma */ }
      }
    }).catch(() => {});
  };
  const scheduleFiles = () => { if (restoring) return; clearTimeout(fileTimer); fileTimer = setTimeout(saveFiles, 300); };

  const restoreText = (saved) => {
    let count = 0;
    fields().forEach((el) => {
      if (!(el.name in saved.data)) return;
      const value = saved.data[el.name];
      if (el.type === 'radio' || el.type === 'checkbox') {
        el.checked = el.value === value;
      } else {
        if (!value) return;
        el.value = value;
        count += 1;
      }
      if (el.id === 'church_code') return; // a igreja volta já confirmada, sem refazer a busca
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const optional = form.querySelector('.pt-optional');
    if (optional && ['equipment_console', 'equipment_speakers', 'equipment_microphones', 'previous_attempts'].some((name) => saved.data[name])) optional.open = true;
    return count;
  };

  const restoreFiles = async () => {
    const none = { photos: 0, video: false, missing: false };
    let record = null;
    try { record = await ptFileStore.read(); } catch (err) { return none; }
    if (!record) return none;
    const shots = (record.shots || []).map(ptUnpackFile);
    const extras = (record.extras || []).map(ptUnpackFile).filter(Boolean);
    const video = ptUnpackFile(record.video);
    const wantedPhotos = shots.filter(Boolean).length + extras.length;
    if (!canSetFiles) return { photos: 0, video: false, missing: wantedPhotos > 0 || !!video || !!record.videoSkipped };
    let photos = 0;
    let videoBack = false;
    const put = (input, files) => {
      if (!input || !files.length) return false;
      try {
        const transfer = new DataTransfer();
        files.forEach((file) => transfer.items.add(file));
        input.files = transfer.files;
        input.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      } catch (err) {
        return false;
      }
    };
    shotInputs.forEach((input, index) => { if (shots[index] && put(input, [shots[index]])) photos += 1; });
    if (put(extraInput, extras)) photos += extras.length;
    if (video) videoBack = put(videoInput, [video]);
    return { photos, video: videoBack, missing: photos < wantedPhotos || (!!video && !videoBack) || !!record.videoSkipped };
  };

  const when = (at) => {
    if (!at) return '';
    const d = new Date(at);
    const pad = (n) => String(n).padStart(2, '0');
    return ` (${pad(d.getDate())}/${pad(d.getMonth() + 1)} às ${pad(d.getHours())}:${pad(d.getMinutes())})`;
  };
  const showBar = (at, files) => {
    const bar = document.createElement('div');
    bar.className = 'pt-draft-bar';
    bar.setAttribute('role', 'status');
    const text = document.createElement('span');
    let message = 'Continuamos de onde você parou' + when(at);
    if (files.photos && files.video) message += ', com as fotos e o vídeo.';
    else if (files.photos) message += ', com as fotos.';
    else if (files.video) message += ', com o vídeo.';
    else message += '.';
    message += files.missing ? ' Escolha de novo as fotos ou o vídeo que faltarem.' : ' Confira e toque em Enviar.';
    text.textContent = message;
    const clear = document.createElement('button');
    clear.type = 'button';
    clear.textContent = 'Começar do zero';
    clear.addEventListener('click', () => {
      clear.disabled = true;
      restoring = true; // não grava nada enquanto apaga
      Promise.race([ptClearDraft(), new Promise((resolve) => setTimeout(resolve, 1500))]).then(() => window.location.reload());
    });
    bar.append(text, clear);
    form.prepend(bar);
  };

  form.addEventListener('input', scheduleText);
  form.addEventListener('change', scheduleText);
  form.addEventListener('pt:files-changed', scheduleFiles);
  // Ao trocar de aplicativo (câmera, WhatsApp), grava na hora: o celular pode fechar a página.
  const flush = () => { if (restoring) return; clearTimeout(textTimer); saveText(); };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); });
  window.addEventListener('pagehide', flush);

  (async () => {
    let saved = null;
    if (store) { try { saved = JSON.parse(store.getItem(PT_DRAFT_KEY) || 'null'); } catch (e) { saved = null; } }
    const textCount = !serverFilled && saved && saved.data ? restoreText(saved) : 0;
    const files = await restoreFiles();
    restoring = false;
    if (textCount) form.dispatchEvent(new CustomEvent('pt:draft-restored'));
    if (textCount || files.photos || files.video) showBar(saved && saved.at, files);
    if (files.photos || files.video) scheduleFiles();
  })();
});

// ---- Envio em partes (pedido novo e resposta no acompanhamento) ----
// Cada parte é uma requisição curta, então a internet fraca não derruba o envio: se cair, ele tenta de novo
// e continua de onde parou. Se não der, nada do que foi preenchido se perde.
const ptWait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function ptRandomId() {
  const bytes = new Uint8Array(16);
  if (window.crypto && window.crypto.getRandomValues) window.crypto.getRandomValues(bytes);
  else for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

// O mesmo código de envio vale até o pedido ser recebido, mesmo se a página for fechada e aberta de novo.
function ptStoredId(key) {
  let id = '';
  try { id = window.localStorage.getItem(key) || ''; } catch (err) { id = ''; }
  if (!/^[a-f0-9]{32}$/.test(id)) {
    id = ptRandomId();
    try { window.localStorage.setItem(key, id); } catch (err) { /* sem acesso */ }
  }
  return id;
}

// config: button, collect() → [{ field, file }], buildData(ids, itens) → FormData, onSuccess(resposta do servidor)
// e os textos netError, pausedDetail, finalizing, done e serverError(status).
// Opcionais: prepare(), validate() → { message, code } ou null, titleFor(item, n, total)
// e fieldByCode (código do erro → id do campo que recebe o aviso).
function ptCreateSender(form, config) {
  const button = config.button;
  const supported = !!(window.FormData && FormData.prototype.delete && window.XMLHttpRequest && window.Promise && window.WeakMap && window.Blob && Blob.prototype.slice);
  if (!supported) {
    form.addEventListener('submit', () => { if (button) { button.disabled = true; button.textContent = 'Enviando… não feche a página'; } });
    return;
  }
  form.dataset.osSender = 'on';

  const panel = form.querySelector('[data-send-panel]');
  const bar = form.querySelector('[data-send-bar]');
  const track = form.querySelector('[data-send-track]');
  const titleEl = form.querySelector('[data-send-title]');
  const percentEl = form.querySelector('[data-send-percent]');
  const sizeEl = form.querySelector('[data-send-size]');
  const detailEl = form.querySelector('[data-send-detail]');
  const errorEl = form.querySelector('[data-send-error]');
  const DETAIL = 'Não feche esta página. Se a internet cair, o envio continua de onde parou.';
  const NET_ERROR = config.netError;
  const CHUNK_MAX = 1024 * 1024;
  const CHUNK_MIN = 128 * 1024;
  const TYPES = { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', pdf: 'application/pdf', mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', '3gp': 'video/3gpp' };
  let uploaded = new WeakMap(); // arquivo -> { id, received, done }: na nova tentativa, só manda o que falta
  let chunkSize = 512 * 1024;
  let token = '';
  let sending = false;
  let wakeLock = null;

  // Espera o tempo pedido, ou menos se a internet voltar antes.
  const pause = (ms) => new Promise((resolve) => {
    const done = () => { clearTimeout(timer); window.removeEventListener('online', done); resolve(); };
    const timer = setTimeout(done, ms);
    if (navigator.onLine === false) window.addEventListener('online', done);
  });
  const backoff = (n) => Math.min(15000, 1000 * 2 ** Math.min(n, 4));
  const userError = (message, code) => Object.assign(new Error(message), { userMessage: message, code });
  const mb = (bytes) => (bytes / (1024 * 1024)).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const setTitle = (text) => { if (titleEl) titleEl.textContent = text; };
  const setDetail = (text) => { if (detailEl) detailEl.textContent = text; };

  const request = (method, url, options = {}) => new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url, true);
    xhr.setRequestHeader('X-Requested-With', 'XMLHttpRequest');
    xhr.setRequestHeader('Accept', 'application/json');
    if (token) xhr.setRequestHeader('CSRF-Token', token);
    Object.keys(options.headers || {}).forEach((key) => xhr.setRequestHeader(key, options.headers[key]));
    xhr.timeout = options.timeout || 60000;
    if (options.onProgress && xhr.upload) xhr.upload.onprogress = (event) => { if (event.lengthComputable) options.onProgress(event.loaded); };
    xhr.onload = () => {
      let data = null;
      try { data = JSON.parse(xhr.responseText); } catch (err) { data = null; }
      resolve({ status: xhr.status, data });
    };
    const broken = (timeout) => () => reject(Object.assign(new Error('rede'), { network: true, timeout }));
    xhr.onerror = broken(false);
    xhr.onabort = broken(false);
    xhr.ontimeout = broken(true);
    xhr.send(options.body === undefined ? null : options.body);
  });
  // Sem JSON (página de erro do proxy, servidor reiniciando) ou erro 5xx passageiro: vale tentar de novo.
  const retryable = (res) => !res.data || (res.status >= 500 && res.data.code !== 'busy');

  const refreshToken = async () => {
    for (let attempt = 1; attempt <= 4; attempt += 1) {
      try {
        const res = await request('GET', '/os/envio/token', { timeout: 20000 });
        if (res.status === 200 && res.data && res.data.token) {
          token = res.data.token;
          const hidden = form.querySelector('input[name="_csrf"]');
          if (hidden) hidden.value = token;
          return token;
        }
      } catch (err) { /* tenta de novo */ }
      setDetail('Conectando ao servidor…');
      await pause(1500 * attempt);
    }
    throw userError(NET_ERROR, 'network');
  };

  const startFile = async (item) => {
    for (let attempt = 1; ; attempt += 1) {
      let res;
      try {
        res = await request('POST', '/os/envio/arquivo', {
          body: JSON.stringify({ field: item.field, name: item.name, type: item.type, size: item.file.size }),
          headers: { 'Content-Type': 'application/json' },
          timeout: 30000
        });
      } catch (err) {
        if (attempt >= 6) throw userError(NET_ERROR, 'network');
        setDetail('A internet oscilou. Tentando de novo…');
        await pause(backoff(attempt));
        continue;
      }
      if (res.status === 200 && res.data && res.data.id) return { id: res.data.id, received: 0, done: false };
      if (res.status === 403 && res.data && res.data.code === 'csrf' && attempt < 3) { await refreshToken(); continue; }
      if (retryable(res) && attempt < 6) { await pause(backoff(attempt)); continue; }
      throw userError((res.data && res.data.error) || 'Não foi possível começar o envio de um arquivo. Tente de novo.', res.data && res.data.code);
    }
  };

  const uploadFile = async (item, report) => {
    let state = uploaded.get(item.file);
    if (state && state.done) { report(item.file.size); return state.id; }
    if (!state) { state = await startFile(item); uploaded.set(item.file, state); }
    const size = item.file.size;
    let failures = 0;
    let conflicts = 0;
    let restarts = 0;
    while (state.received < size) {
      const start = state.received;
      const end = Math.min(size, start + chunkSize);
      const began = Date.now();
      let res;
      try {
        res = await request('POST', '/os/envio/arquivo/' + state.id, {
          body: item.file.slice(start, end),
          headers: { 'Content-Type': 'application/octet-stream', 'X-Upload-Offset': String(start) },
          timeout: 45000,
          onProgress: (loaded) => report(start + Math.min(loaded, end - start))
        });
      } catch (err) {
        failures += 1;
        if (err.timeout) chunkSize = Math.max(CHUNK_MIN, Math.floor(chunkSize / 2));
        if (failures >= 8) throw userError(NET_ERROR, 'network');
        setDetail('A internet oscilou. Tentando de novo…');
        await pause(backoff(failures));
        continue;
      }
      const data = res.data || {};
      if (res.status === 200 && typeof data.received === 'number') {
        state.received = data.received;
        failures = 0;
        conflicts = 0;
        report(state.received);
        setDetail(DETAIL);
        if (Date.now() - began < 5000 && chunkSize < CHUNK_MAX) chunkSize = Math.min(CHUNK_MAX, chunkSize * 2);
        continue;
      }
      // A parte já tinha chegado (a resposta é que se perdeu): continua de onde o servidor está.
      if (res.status === 409 && typeof data.received === 'number' && conflicts < 20) { conflicts += 1; state.received = data.received; report(state.received); continue; }
      // O servidor não tem mais este arquivo (passou muito tempo): manda o arquivo de novo.
      if (res.status === 404 && restarts < 2) {
        restarts += 1;
        state = await startFile(item);
        uploaded.set(item.file, state);
        report(0);
        continue;
      }
      if (res.status === 403 && data.code === 'csrf' && failures < 3) { failures += 1; await refreshToken(); continue; }
      if (res.status === 413 && chunkSize > CHUNK_MIN) { chunkSize = Math.max(CHUNK_MIN, Math.floor(chunkSize / 2)); continue; }
      if (retryable(res) && failures < 8) {
        failures += 1;
        setDetail('O servidor demorou a responder. Tentando de novo…');
        await pause(backoff(failures));
        continue;
      }
      throw userError(data.error || 'Não foi possível enviar um dos arquivos. Tente de novo.', data.code);
    }
    state.done = true;
    return state.id;
  };

  const typeOf = (file) => file.type || TYPES[String(file.name || '').split('.').pop().toLowerCase()] || '';

  const showProgress = (done, total) => {
    // Resposta só com texto: não há arquivo para medir, e a barra fica cheia enquanto o envio é registrado.
    const pct = total ? Math.max(0, Math.min(100, Math.floor((done / total) * 100))) : 100;
    if (bar) bar.style.width = pct + '%';
    if (track) track.setAttribute('aria-valuenow', String(pct));
    if (percentEl) percentEl.textContent = pct + '%';
    if (sizeEl) sizeEl.textContent = total ? `${mb(done)} de ${mb(total)} MB` : '';
    if (button) button.textContent = 'Enviando… ' + pct + '%';
  };

  // Registra o envio. Repetir é seguro: o servidor reconhece o mesmo envio e não grava de novo.
  const finalize = async (data) => {
    for (let attempt = 1; ; attempt += 1) {
      let res;
      try {
        res = await request('POST', form.getAttribute('action'), { body: data, timeout: 180000 });
      } catch (err) {
        if (attempt >= 4) throw userError(NET_ERROR, 'network');
        setDetail('A internet oscilou. Tentando de novo…');
        await pause(backoff(attempt));
        continue;
      }
      if (res.status === 403 && res.data && res.data.code === 'csrf' && attempt < 3) { await refreshToken(); data.set('_csrf', token); continue; }
      if (retryable(res) && attempt < 4) { await pause(backoff(attempt)); continue; }
      return res;
    }
  };

  const keepAwake = async () => {
    try { if (navigator.wakeLock && document.visibilityState === 'visible') wakeLock = await navigator.wakeLock.request('screen'); } catch (err) { wakeLock = null; }
  };
  const letSleep = () => { if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; } };
  document.addEventListener('visibilitychange', () => { if (sending && document.visibilityState === 'visible') keepAwake(); });
  window.addEventListener('beforeunload', (event) => {
    if (!sending) return;
    event.preventDefault();
    event.returnValue = '';
  });

  // Erros que apontam um campo: o aviso aparece no próprio campo, que fica marcado até ser corrigido.
  const markField = (message, code) => {
    const id = config.fieldByCode && config.fieldByCode[code];
    const field = id ? document.getElementById(id) : null;
    if (!field || typeof field.setCustomValidity !== 'function') return false;
    field.setCustomValidity(message);
    const clear = () => {
      field.setCustomValidity('');
      field.removeEventListener('input', clear);
      field.removeEventListener('change', clear);
    };
    field.addEventListener('input', clear);
    field.addEventListener('change', clear);
    field.reportValidity();
    return true;
  };
  const scrollToNotice = () => {
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const target = errorEl || panel;
    if (target) target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
  };
  const showError = (message, code) => {
    if (errorEl) { errorEl.textContent = message; errorEl.hidden = false; }
    if (panel) panel.classList.add('is-paused');
    setTitle('Envio pausado');
    setDetail(config.pausedDetail);
    if (button) { button.disabled = false; button.textContent = 'Tentar enviar de novo'; }
    form.removeAttribute('aria-busy');
    if (!markField(message, code)) scrollToNotice();
  };

  const send = async () => {
    if (sending) return;
    sending = true;
    if (errorEl) errorEl.hidden = true;
    if (panel) { panel.hidden = false; panel.classList.remove('is-paused'); }
    if (button) { button.disabled = true; button.textContent = 'Enviando…'; }
    form.setAttribute('aria-busy', 'true');
    setTitle('Preparando o envio…');
    setDetail(DETAIL);
    keepAwake();
    try {
      if (config.prepare) await config.prepare();
      await refreshToken();
      for (let round = 1; ; round += 1) {
        const items = (await config.collect()).map((item) => ({ field: item.field, file: item.file, name: item.file.name, type: typeOf(item.file) }));
        const total = items.reduce((sum, item) => sum + item.file.size, 0);
        const progress = items.map(() => 0);
        const counts = {};
        items.forEach((item) => { counts[item.field] = (counts[item.field] || 0) + 1; });
        const seen = {};
        const ids = [];
        showProgress(0, total);
        for (let i = 0; i < items.length; i += 1) {
          const field = items[i].field;
          seen[field] = (seen[field] || 0) + 1;
          const title = config.titleFor ? config.titleFor(items[i], seen[field], counts[field]) : '';
          if (title) setTitle(title);
          ids.push(await uploadFile(items[i], (bytes) => {
            progress[i] = bytes;
            showProgress(progress.reduce((a, b) => a + b, 0), total);
          }));
          progress[i] = items[i].file.size;
        }
        showProgress(total, total);
        setTitle(config.finalizing);
        const data = config.buildData(ids, items);
        data.set('_csrf', token);
        const res = await finalize(data);
        if (res.status === 200 && res.data && res.data.ok) {
          sending = false;
          setTitle(config.done);
          await config.onSuccess(res.data);
          return;
        }
        const info = res.data || {};
        // Os arquivos expiraram no servidor: manda tudo de novo uma vez, sem a pessoa precisar fazer nada.
        if (info.code === 'uploads_missing' && round < 2) { uploaded = new WeakMap(); continue; }
        throw userError(info.error || config.serverError(res.status), info.code);
      }
    } catch (err) {
      if (!err.userMessage) console.error(err);
      sending = false;
      showError(err.userMessage || NET_ERROR, err.code);
    } finally {
      sending = false;
      letSleep();
    }
  };

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (sending) return;
    const problem = config.validate ? config.validate() : null;
    if (problem) {
      if (errorEl) errorEl.hidden = true;
      if (!markField(problem.message, problem.code) && errorEl) {
        errorEl.textContent = problem.message;
        errorEl.hidden = false;
        scrollToNotice();
      }
      return;
    }
    send();
  });
}

// Formulário do pedido: fotos, vídeo e capa do vídeo.
document.addEventListener('DOMContentLoaded', () => {
  const form = document.querySelector('form[data-os-form]');
  if (!form) return;
  ptCreateSender(form, {
    button: form.querySelector('[data-submit-os]'),
    netError: 'A internet caiu durante o envio. O que você preencheu, as fotos e o vídeo continuam salvos neste aparelho. Quando a conexão melhorar, toque em "Tentar enviar de novo": o envio continua de onde parou.',
    pausedDetail: 'Nada se perdeu: o que você preencheu continua salvo neste aparelho.',
    finalizing: 'Registrando o pedido…',
    done: 'Pedido recebido! Abrindo o código de acompanhamento…',
    serverError: (status) => `O servidor não conseguiu registrar o pedido (erro ${status}). O que você preencheu continua salvo. Tente de novo em alguns minutos.`,
    fieldByCode: { contact: 'contact', church: 'church_code' },
    prepare: async () => {
      while (typeof pendingPhotos === 'number' && pendingPhotos > 0) await ptWait(200);
      if (ptVideoCoverPending) await Promise.race([ptVideoCoverPending, ptWait(4000)]);
    },
    collect: () => {
      const items = [];
      const add = (field, file) => { if (file) items.push({ field, file }); };
      form.querySelectorAll('.pt-shot input[type="file"]').forEach((input) => add('fotos', input.files && input.files[0]));
      const extra = form.querySelector('#extra-photos');
      if (extra) Array.from(extra.files || []).forEach((file) => add('fotos', file));
      const videoInput = form.querySelector('#video-file');
      const video = videoInput && videoInput.files && videoInput.files[0];
      add('video', video);
      if (video && ptVideoCover && ptVideoCover.source === video) add('capa', ptVideoCover.file);
      return items;
    },
    titleFor: (item, n, total) => {
      if (item.field === 'fotos') return `Enviando as fotos (${n} de ${total})…`;
      if (item.field === 'video') return 'Enviando o vídeo…';
      return '';
    },
    buildData: (ids, items) => {
      const data = new FormData(form);
      data.delete('fotos');
      data.delete('video');
      data.set('submission_id', ptStoredId(PT_SEND_KEY));
      ids.forEach((id) => data.append('upload_ids', id));
      const sentVideo = items.find((item) => item.field === 'video');
      if (sentVideo && ptVideoCover && ptVideoCover.source === sentVideo.file && ptVideoCover.duration) data.set('video_duration', String(Math.round(ptVideoCover.duration)));
      return data;
    },
    onSuccess: async (data) => {
      await Promise.race([ptClearDraft(), ptWait(1500)]);
      window.location.assign(data.redirect || '/os/enviada');
    }
  });
});

// Resposta do pastor no acompanhamento: texto e até 5 fotos ou PDFs, com as fotos reduzidas antes de subir.
document.addEventListener('DOMContentLoaded', () => {
  const form = document.querySelector('form[data-reply-form]');
  if (!form) return;
  const MAX_FILES = 5;
  const MAX_BYTES = 10 * 1024 * 1024;
  const input = form.querySelector('input[type="file"][name="complementos"]');
  const message = form.querySelector('textarea[name="message"]');
  const chosen = () => (input ? Array.from(input.files || []) : []);
  // Cada foto é reduzida uma vez só: na nova tentativa, o arquivo é o mesmo e o envio continua de onde parou.
  const reduced = new WeakMap();
  const prepared = (file) => {
    if (!reduced.has(file)) reduced.set(file, compressPhoto(file));
    return reduced.get(file);
  };
  const replyId = ptRandomId();
  ptCreateSender(form, {
    button: form.querySelector('[data-send-button]'),
    netError: 'A internet caiu durante o envio. Sua resposta e os arquivos continuam nesta página. Quando a conexão melhorar, toque em "Tentar enviar de novo": o envio continua de onde parou.',
    pausedDetail: 'Nada se perdeu: sua resposta e os arquivos continuam nesta página.',
    finalizing: 'Registrando a resposta…',
    done: 'Resposta enviada! Atualizando o pedido…',
    serverError: (status) => `O servidor não conseguiu registrar a resposta (erro ${status}). Tente de novo em alguns minutos.`,
    fieldByCode: { contact: 'r-contact', required: 'r-message', files: 'r-files' },
    validate: () => {
      const files = chosen();
      if (files.length > MAX_FILES) return { message: `Escolha no máximo ${MAX_FILES} arquivos.`, code: 'files' };
      const big = files.find((file) => !/^image\//.test(file.type) && file.size > MAX_BYTES);
      if (big) return { message: `O arquivo "${big.name}" passa de 10MB. Escolha um arquivo menor.`, code: 'files' };
      if (!files.length && !(message && message.value.trim())) return { message: 'Escreva uma resposta ou escolha fotos ou arquivos para enviar.', code: 'required' };
      return null;
    },
    collect: async () => {
      const files = await Promise.all(chosen().map(prepared));
      return files.map((file) => ({ field: 'complementos', file }));
    },
    titleFor: (item, n, total) => (total > 1 ? `Enviando os arquivos (${n} de ${total})…` : 'Enviando o arquivo…'),
    buildData: (ids) => {
      const data = new FormData(form);
      data.delete('complementos');
      data.set('submission_id', replyId);
      ids.forEach((id) => data.append('upload_ids', id));
      return data;
    },
    onSuccess: (data) => { window.location.assign(data.redirect || '/os/acompanhar/respondido'); }
  });
});

// ---- Relatório para o pastor (painel): capa do vídeo, PDF e compartilhar pelo WhatsApp ----
(() => {
  const button = document.querySelector('[data-report-button]');
  const panel = document.querySelector('[data-report-panel]');
  if (!button || !panel || !window.fetch) return;
  const title = panel.querySelector('[data-report-title]');
  const meta = panel.querySelector('[data-report-meta]');
  const actions = panel.querySelector('[data-report-actions]');
  const shareButton = panel.querySelector('[data-report-share]');
  const download = panel.querySelector('[data-report-download]');
  const hint = panel.querySelector('[data-report-hint]');
  const label = button.textContent;
  let file = null;
  let blobUrl = null;
  let busy = false;

  // Vídeo sem capa (pedidos antigos): tira um quadro aqui mesmo e guarda no servidor, uma vez por vídeo.
  const ensureCovers = async () => {
    const videos = Array.from(document.querySelectorAll('video[data-cover-missing]'));
    for (const video of videos) {
      title.textContent = 'Preparando a prévia do vídeo…';
      const shot = await captureVideoFrame(video.currentSrc || video.getAttribute('src'), { timeout: 15000 });
      if (!shot) continue;
      try {
        const query = shot.duration ? `?duracao=${Math.round(shot.duration)}` : '';
        const res = await fetch(video.dataset.coverUpload + query, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'image/jpeg', 'CSRF-Token': button.dataset.csrf || '', 'X-Requested-With': 'XMLHttpRequest', Accept: 'application/json' },
          body: shot.blob
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.ok) {
          video.removeAttribute('data-cover-missing');
          if (!video.poster) video.poster = URL.createObjectURL(shot.blob);
        }
      } catch (err) {
        // sem capa: o relatório usa a arte padrão no lugar da prévia
      }
    }
  };

  button.addEventListener('click', async (event) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.button === 1) return;
    event.preventDefault();
    if (busy) return;
    busy = true;
    panel.hidden = false;
    panel.setAttribute('aria-busy', 'true');
    actions.hidden = true;
    meta.textContent = '';
    hint.textContent = '';
    title.textContent = 'Gerando o relatório…';
    button.textContent = 'Gerando relatório…';
    try {
      await ensureCovers();
      title.textContent = 'Gerando o relatório…';
      const res = await fetch(button.href, { credentials: 'same-origin' });
      if (!res.ok || !(res.headers.get('Content-Type') || '').includes('application/pdf')) throw new Error('relatorio');
      const blob = await res.blob();
      const name = button.dataset.reportName || 'relatorio.pdf';
      if (blobUrl) URL.revokeObjectURL(blobUrl);
      blobUrl = URL.createObjectURL(blob);
      file = new File([blob], name, { type: 'application/pdf' });
      download.href = blobUrl;
      download.download = name;
      download.hidden = false;
      let canShare = false;
      try { canShare = !!(navigator.share && navigator.canShare && navigator.canShare({ files: [file] })); } catch (err) { canShare = false; }
      shareButton.hidden = !canShare;
      // Sem Compartilhar (computador), o botão principal passa a ser o de baixar.
      download.classList.toggle('btn-primary', !canShare);
      download.classList.toggle('btn-light', canShare);
      title.textContent = 'Relatório pronto';
      meta.textContent = `${name} · ${(blob.size / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
      hint.textContent = canShare
        ? 'Toque em Compartilhar e escolha o WhatsApp e a conversa do pastor.'
        : 'Baixe o PDF e arraste para a conversa do pastor no WhatsApp Web.';
    } catch (err) {
      file = null;
      shareButton.hidden = true;
      download.hidden = true;
      title.textContent = 'Não foi possível gerar o relatório';
      hint.textContent = 'Tente de novo em instantes. Se continuar, use Abrir para ver o PDF em outra aba.';
    } finally {
      actions.hidden = false;
      panel.removeAttribute('aria-busy');
      button.textContent = label;
      busy = false;
    }
  });

  shareButton.addEventListener('click', async () => {
    if (!file) return;
    try {
      await navigator.share({ files: [file], text: button.dataset.shareText || '' });
    } catch (err) {
      if (err && err.name === 'AbortError') return;
      try {
        await navigator.share({ files: [file] });
      } catch (again) {
        if (again && again.name === 'AbortError') return;
        hint.textContent = 'O compartilhamento não abriu neste aparelho. Baixe o PDF e envie pelo WhatsApp.';
      }
    }
  });
})();

// Confirmação antes de enviar formulários marcados com data-confirm
document.addEventListener('submit', (event) => {
  const form = event.target.closest('form[data-confirm]');
  if (form && !window.confirm(form.getAttribute('data-confirm'))) event.preventDefault();
});
