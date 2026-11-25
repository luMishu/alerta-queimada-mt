/* ==========================================================
   USER MENU — Alerta Queimada MT
   ----------------------------------------------------------
   Um único arquivo que adiciona, em qualquer página:

   1) Um botão de avatar no header (dentro de #navUserSlot; se
      a página não tiver esse slot, ele se encaixa ao lado do
      botão "Entrar" / #loginBtn).
   2) Um dropdown ao clicar no avatar, com:
        - nome, e-mail e papel do usuário
        - atalhos por perfil (minhas denúncias / painel)
        - "Meu perfil", "Segurança", alternar tema
        - "Sair da conta" (com confirmação)
   3) Um modal completo de configurações de conta, com abas:
        Dados pessoais | Endereço | Segurança | Preferências

   Depende de account-utils.js (máscaras e validações).
   Inclua assim, antes do script principal da página:

     <script src="account-utils.js"></script>
     <script src="session-guard.js"></script>
     <script src="user-menu.js"></script>

   Não usa lucide (ícones são SVG inline), então funciona mesmo
   que a CDN de ícones não carregue.
   ========================================================== */
(function () {
  "use strict";

  const AQ = window.AQ;
  if (!AQ) {
    console.warn("[user-menu] account-utils.js não foi carregado.");
    return;
  }

  const ROLE_INFO = {
    user:     { label: "Cidadão",       lista: "users",          cor: "var(--orange)" },
    operador: { label: "Bombeiro",      lista: "internal_users", cor: "var(--orange)" },
    admin:    { label: "Administrador", lista: "internal_users", cor: "var(--purple, #8b5cf6)" }
  };

  /* ====================== ÍCONES (SVG inline) ====================== */
  const I = {
    chevron: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>',
    user:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
    shield:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>',
    list:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="8" y1="6" x2="21" y2="6"/><line x1="8" y1="12" x2="21" y2="12"/><line x1="8" y1="18" x2="21" y2="18"/><line x1="3" y1="6" x2="3.01" y2="6"/><line x1="3" y1="12" x2="3.01" y2="12"/><line x1="3" y1="18" x2="3.01" y2="18"/></svg>',
    plus:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    gauge:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 14l4-4"/><path d="M3.5 18a9 9 0 1 1 17 0"/></svg>',
    moon:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>',
    sun:     '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    logout:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>',
    close:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>',
    mapPin:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>',
    sliders: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/></svg>',
    check:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>',
    eye:     '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"/><circle cx="12" cy="12" r="3"/></svg>',
    camera:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>',
    trash:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>',
    eyeOff:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.9 17.9A10.7 10.7 0 0 1 12 19c-7 0-11-7-11-7a19.5 19.5 0 0 1 5.1-5.9m3.3-1.7A10.7 10.7 0 0 1 12 5c7 0 11 7 11 7a19.6 19.6 0 0 1-3.2 4.2M1 1l22 22"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>'
  };

  /* ====================== CSS ====================== */
  const CSS = `
  .aq-um-wrap{position:relative;display:inline-flex}
  .aq-avatar-btn{
    display:inline-flex;align-items:center;gap:8px;
    border:1px solid var(--border,#e5e5e5);background:var(--card-bg,#fff);
    color:var(--text,#222);border-radius:999px;padding:5px 10px 5px 5px;
    font:inherit;font-size:13.5px;font-weight:700;cursor:pointer;
    transition:border-color .15s, box-shadow .15s, transform .12s;
  }
  .aq-avatar-btn:hover{border-color:var(--orange,#e8622c);box-shadow:0 4px 14px rgba(0,0,0,.08)}
  .aq-avatar-btn:active{transform:scale(.97)}
  .aq-av{
    width:30px;height:30px;border-radius:50%;flex:none;
    display:grid;place-items:center;font-size:11.5px;font-weight:800;
    color:#fff;letter-spacing:.3px;overflow:hidden;
  }
  .aq-av img,.aq-avatar-img{width:100%;height:100%;object-fit:cover;border-radius:50%;display:block}

  /* --- aba Foto --- */
  .aq-foto-wrap{display:flex;gap:18px;align-items:center;flex-wrap:wrap;margin-bottom:18px}
  .aq-foto-prev{
    width:110px;height:110px;border-radius:50%;flex:none;overflow:hidden;
    border:2px solid var(--border,#e5e5e5);background:var(--card-soft,#f5f5f5);
    display:grid;place-items:center;
  }
  .aq-foto-prev img{width:100%;height:100%;object-fit:cover;display:block}
  .aq-foto-prev .aq-avatar-ini{width:100%!important;height:100%!important;font-size:34px!important;border-radius:0!important}
  .aq-foto-acts{display:flex;flex-direction:column;gap:8px;min-width:190px;flex:1}
  .aq-foto-acts .aq-b{width:100%}
  .aq-foto-info{font-size:11.5px;color:var(--muted,#888);line-height:1.5}
  .aq-foto-erro{color:var(--danger,#dc2626);font-size:12px;font-weight:700;margin-top:8px;display:none}
  .aq-foto-erro.show{display:block}
  .aq-avatar-btn .aq-chev{width:14px;height:14px;color:var(--muted,#888);transition:transform .2s}
  .aq-um-wrap.open .aq-chev{transform:rotate(180deg)}
  .aq-btn-name{max-width:110px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}

  .aq-menu{
    position:absolute;top:calc(100% + 10px);right:0;width:262px;
    background:var(--card-bg,#fff);border:1px solid var(--border,#e5e5e5);
    border-radius:14px;box-shadow:var(--shadow-lg,0 20px 50px rgba(0,0,0,.14));
    padding:6px;z-index:120;
    opacity:0;transform:translateY(-8px) scale(.97);pointer-events:none;
    transition:opacity .16s ease, transform .16s ease;
  }
  .aq-um-wrap.open .aq-menu{opacity:1;transform:none;pointer-events:auto}
  .aq-menu-head{display:grid;grid-template-columns:auto minmax(0,1fr);gap:10px;align-items:start;padding:12px 10px}
  .aq-menu-head .aq-av{width:42px;height:42px;font-size:15px}
  .aq-mh-txt{min-width:0}
  .aq-mh-name{font-weight:800;font-size:14px;line-height:1.35;color:var(--text,#222);overflow-wrap:anywhere}
  .aq-mh-mail{font-size:12px;line-height:1.4;margin-top:3px;color:var(--muted,#888);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .aq-role{
    display:inline-block;margin-top:5px;font-size:10.5px;font-weight:800;
    letter-spacing:.4px;text-transform:uppercase;padding:3px 6px;border-radius:999px;max-width:100%;overflow-wrap:anywhere;line-height:1.35;
  }
  .aq-sep{height:1px;background:var(--border-soft,#eee);margin:4px 6px}
  .aq-item{
    width:100%;min-height:44px;display:flex;align-items:center;gap:8px;
    background:transparent;border:0;border-radius:9px;line-height:1.45;white-space:normal;
    padding:10px;font:inherit;font-size:13.5px;font-weight:600;
    color:var(--text,#222);text-decoration:none;cursor:pointer;text-align:left;
    transition:background .13s, color .13s;
  }
  .aq-item:hover{background:var(--card-soft,#f5f5f5);color:var(--orange,#e8622c)}
  .aq-item-label{min-width:0;overflow-wrap:anywhere}
  .aq-item svg{width:16px;height:16px;flex:none;color:var(--muted,#888)}
  .aq-item:hover svg{color:inherit}
  .aq-item.danger{color:var(--danger,#dc2626)}
  .aq-item.danger:hover{background:var(--danger-soft,#fee2e2)}
  .aq-item.danger svg{color:var(--danger,#dc2626)}
  .aq-item .aq-tail{margin-left:auto;flex:none;font-size:11.5px;color:var(--muted,#888);font-weight:700}

  /* ---------- Modal ---------- */
  .aq-overlay{
    position:fixed;inset:0;background:rgba(15,10,5,.55);backdrop-filter:blur(3px);
    display:none;align-items:center;justify-content:center;padding:16px;z-index:200;
  }
  .aq-overlay.open{display:flex}
  .aq-modal{
    background:var(--card-bg,#fff);border:1px solid var(--border,#e5e5e5);
    border-radius:18px;width:100%;max-width:680px;max-height:92vh;
    display:flex;flex-direction:column;overflow:hidden;
    box-shadow:var(--shadow-lg,0 20px 50px rgba(0,0,0,.2));
    animation:aqPop .2s ease;
  }
  @keyframes aqPop{from{opacity:0;transform:translateY(12px) scale(.98)}to{opacity:1;transform:none}}
  .aq-modal-head{display:flex;align-items:center;gap:12px;padding:18px 20px;border-bottom:1px solid var(--border-soft,#eee)}
  .aq-modal-head .aq-av{width:44px;height:44px;font-size:15px}
  .aq-modal-title{font-size:16.5px;font-weight:800;margin:0;color:var(--text,#222)}
  .aq-modal-sub{font-size:12.5px;color:var(--muted,#888);margin:2px 0 0}
  .aq-x{margin-left:auto;background:transparent;border:0;color:var(--muted,#888);
    padding:8px;border-radius:8px;cursor:pointer;display:grid;place-items:center}
  .aq-x:hover{background:var(--card-soft,#f5f5f5);color:var(--danger,#dc2626)}
  .aq-x svg{width:18px;height:18px}

  .aq-tabs{display:flex;gap:4px;padding:10px 14px 0;border-bottom:1px solid var(--border-soft,#eee);overflow-x:auto}
  .aq-tab{
    background:transparent;border:0;border-bottom:2px solid transparent;
    padding:9px 12px;font:inherit;font-size:13px;font-weight:700;
    color:var(--muted,#888);cursor:pointer;white-space:nowrap;
    display:inline-flex;align-items:center;gap:7px;
  }
  .aq-tab svg{width:15px;height:15px}
  .aq-tab:hover{color:var(--text,#222)}
  .aq-tab.active{color:var(--orange,#e8622c);border-bottom-color:var(--orange,#e8622c)}

  .aq-body{padding:20px;overflow-y:auto;flex:1}
  .aq-pane{display:none}
  .aq-pane.active{display:block;animation:aqFade .2s ease}
  @keyframes aqFade{from{opacity:0}to{opacity:1}}

  .aq-grid{display:grid;grid-template-columns:1fr 1fr;gap:14px}
  .aq-grid .full{grid-column:1 / -1}
  @media (max-width:560px){.aq-grid{grid-template-columns:1fr}}

  .aq-f label{display:block;font-size:12.5px;font-weight:700;margin-bottom:6px;color:var(--text,#222)}
  .aq-f label .opt{font-weight:600;color:var(--muted,#888);font-size:11.5px;margin-left:4px}
  .aq-f input,.aq-f select{
    width:100%;border:1px solid var(--input-border,#ddd);border-radius:10px;
    padding:11px 12px;font:inherit;font-size:14px;outline:none;
    background:var(--input-bg,#fff);color:var(--text,#222);box-sizing:border-box;
    transition:border .15s, box-shadow .15s;
  }
  .aq-f input:focus,.aq-f select:focus{border-color:var(--orange,#e8622c);box-shadow:0 0 0 3px var(--orange-soft,#fdece1)}
  .aq-f input:disabled{opacity:.6;cursor:not-allowed}
  .aq-f.err input,.aq-f.err select{border-color:var(--danger,#dc2626);box-shadow:0 0 0 3px var(--danger-soft,#fee2e2)}
  .aq-msg{display:none;font-size:11.5px;color:var(--danger,#dc2626);font-weight:600;margin-top:5px}
  .aq-f.err .aq-msg{display:block}
  .aq-hint{font-size:11.5px;color:var(--muted,#888);margin-top:5px}

  .aq-pwrap{position:relative}
  .aq-pwrap input{padding-right:42px}
  .aq-peye{position:absolute;right:8px;top:50%;transform:translateY(-50%);
    background:transparent;border:0;color:var(--muted,#888);padding:6px;border-radius:6px;cursor:pointer;display:grid;place-items:center}
  .aq-peye:hover{color:var(--orange,#e8622c)}
  .aq-peye svg{width:16px;height:16px}

  .aq-strength{margin-top:8px}
  .aq-bars{display:flex;gap:4px}
  .aq-bars span{flex:1;height:4px;border-radius:99px;background:var(--border,#e5e5e5);transition:background .2s}
  .aq-strength-label{font-size:11.5px;font-weight:700;margin-top:5px;color:var(--muted,#888)}
  .aq-strength.s1 .aq-bars span:nth-child(-n+1),
  .aq-strength.s2 .aq-bars span:nth-child(-n+2),
  .aq-strength.s3 .aq-bars span:nth-child(-n+3),
  .aq-strength.s4 .aq-bars span{background:currentColor}
  .aq-strength.s0,.aq-strength.s1{color:var(--danger,#dc2626)}
  .aq-strength.s2{color:var(--warning,#f59e0b)}
  .aq-strength.s3{color:var(--info,#3b82f6)}
  .aq-strength.s4{color:var(--success,#22c55e)}
  .aq-strength.s0 .aq-strength-label,.aq-strength.s1 .aq-strength-label,
  .aq-strength.s2 .aq-strength-label,.aq-strength.s3 .aq-strength-label,
  .aq-strength.s4 .aq-strength-label{color:currentColor}

  .aq-switch{display:flex;align-items:flex-start;gap:12px;padding:13px;border:1px solid var(--border-soft,#eee);
    border-radius:12px;margin-bottom:10px;cursor:pointer}
  .aq-switch:hover{border-color:var(--orange,#e8622c)}
  .aq-switch input{display:none}
  .aq-track{width:40px;height:23px;border-radius:99px;background:var(--border,#ddd);flex:none;position:relative;transition:background .2s;margin-top:2px}
  .aq-track::after{content:"";position:absolute;top:3px;left:3px;width:17px;height:17px;border-radius:50%;background:#fff;transition:transform .2s;box-shadow:0 1px 3px rgba(0,0,0,.25)}
  .aq-switch input:checked + .aq-track{background:var(--orange,#e8622c)}
  .aq-switch input:checked + .aq-track::after{transform:translateX(17px)}
  .aq-sw-txt strong{display:block;font-size:13.5px;font-weight:700;color:var(--text,#222)}
  .aq-sw-txt span{font-size:12px;color:var(--muted,#888)}

  .aq-note{display:flex;gap:10px;background:var(--orange-soft,#fdece1);border-radius:11px;padding:12px;
    font-size:12.5px;line-height:1.5;color:var(--text,#222);margin-bottom:18px}
  .aq-note svg{width:16px;height:16px;flex:none;color:var(--orange,#e8622c);margin-top:1px}

  .aq-foot{display:flex;gap:10px;justify-content:flex-end;padding:14px 20px;
    border-top:1px solid var(--border-soft,#eee);background:var(--card-soft,#fafafa);flex-wrap:wrap}
  .aq-b{border-radius:9px;padding:10px 18px;font:inherit;font-size:13.5px;font-weight:700;
    border:1px solid var(--border,#e5e5e5);background:var(--card-bg,#fff);color:var(--text,#222);cursor:pointer}
  .aq-b:hover{border-color:var(--orange,#e8622c);color:var(--orange,#e8622c)}
  .aq-b.primary{background:var(--orange,#e8622c);border-color:var(--orange,#e8622c);color:#fff}
  .aq-b.primary:hover{background:var(--orange-dark,#c94f1f);border-color:var(--orange-dark,#c94f1f);color:#fff}
  .aq-b.danger{color:var(--danger,#dc2626);border-color:var(--danger,#dc2626)}
  .aq-b.danger:hover{background:var(--danger,#dc2626);color:#fff}

  .aq-toast{
    position:fixed;left:16px;right:16px;bottom:16px;max-width:400px;margin-left:auto;
    background:var(--toast-bg,#231c14);color:var(--toast-text,#fff);
    border-radius:10px;padding:13px 16px;font-size:13.5px;z-index:300;
    box-shadow:0 8px 25px rgba(0,0,0,.3);
    opacity:0;transform:translateY(16px);pointer-events:none;transition:.22s ease;
  }
  .aq-toast.show{opacity:1;transform:none}
  @media (min-width:640px){.aq-toast{left:auto;right:20px;bottom:20px}}

  @media (max-width:800px){
    .aq-um-wrap{width:100%}
    .aq-avatar-btn{width:100%;justify-content:center}
    .aq-menu{position:static;width:100%;box-shadow:none;margin-top:8px;
      opacity:1;transform:none;pointer-events:auto;display:none}
    .aq-um-wrap.open .aq-menu{display:block}
  }
  `;

  /* ====================== HELPERS ====================== */
  function el(html) {
    const t = document.createElement("template");
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }

  function injectCSS() {
    if (document.getElementById("aq-user-menu-css")) return;
    const s = document.createElement("style");
    s.id = "aq-user-menu-css";
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  function getSession() {
    const data = AQ.auth.current;
    if (!data) return null;
    return { role: data.perfil === 'admin' ? 'admin' : data.perfil === 'bombeiro' ? 'operador' : 'user', data: data };
  }

  function persist(role, data) {
    // A foto continua sendo uma preferência local do protótipo. CPF, data de
    // nascimento e endereço não são duplicados nas listas locais de usuários.
    if (AQ.auth.current) AQ.auth.current.avatarDataUrl = data.avatarDataUrl || '';
    AQ.auth.saveAvatar(data.id, data.avatarDataUrl || '');
    localStorage.setItem(role, JSON.stringify({ id:data.id, nome:data.nome,
      email:data.email, perfil:data.perfil, ativo:data.ativo }));
  }


  let toastEl = null;
  function toast(msg) {
    if (typeof window.showToast === "function" && window.showToast !== toast) {
      try { window.showToast(msg); return; } catch (e) { /* segue */ }
    }
    if (!toastEl) {
      toastEl = el('<div class="aq-toast"></div>');
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    clearTimeout(toastEl._t);
    toastEl._t = setTimeout(function () { toastEl.classList.remove("show"); }, 3000);
  }

  function currentTheme() {
    return document.documentElement.getAttribute("data-theme") || "light";
  }
  function setTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("theme", theme);
  }

  /* ====================== MODAL DE PERFIL ====================== */
  let modal = null, session = null;

  function ufOptions(sel) {
    return AQ.UFS.map(function (uf) {
      return '<option value="' + uf + '"' + (uf === sel ? " selected" : "") + ">" + uf + "</option>";
    }).join("");
  }

  function buildModal() {
    const u = session.data;
    const end = u.endereco || {};
    const isInterno = session.role !== "user";

    const html = `
    <div class="aq-overlay" id="aqProfileOverlay">
      <div class="aq-modal" role="dialog" aria-modal="true" aria-labelledby="aqModalTitle">
        <div class="aq-modal-head">
          <span class="aq-av" id="aqModalAv"></span>
          <div>
            <h3 class="aq-modal-title" id="aqModalTitle">Configurações da conta</h3>
            <p class="aq-modal-sub" id="aqModalSub"></p>
          </div>
          <button class="aq-x" id="aqModalClose" aria-label="Fechar">${I.close}</button>
        </div>

        <div class="aq-tabs" role="tablist">
          <button class="aq-tab active" data-pane="dados">${I.user} Dados pessoais</button>
          <button class="aq-tab" data-pane="foto">${I.camera} Foto</button>
          <button class="aq-tab" data-pane="endereco">${I.mapPin} Endereço</button>
          <button class="aq-tab" data-pane="seguranca">${I.shield} Segurança</button>
          <button class="aq-tab" data-pane="prefs">${I.sliders} Preferências</button>
        </div>

        <div class="aq-body">

          <!-- DADOS PESSOAIS -->
          <div class="aq-pane active" data-pane="dados">
            <div class="aq-note">
              ${I.shield}
              <span>Seus dados são usados apenas para identificar e dar retorno sobre suas denúncias,
              conforme a <strong>LGPD</strong>. O CPF nunca aparece publicamente.</span>
            </div>
            <div class="aq-grid">
              <div class="aq-f full" id="f_nome">
                <label for="p_nome">Nome completo *</label>
                <input id="p_nome" type="text" value="${esc(u.nome || "")}" placeholder="Ex.: João da Silva" />
                <p class="aq-msg">Informe nome e sobrenome.</p>
              </div>
              <div class="aq-f full" id="f_email">
                <label for="p_email">E-mail *</label>
                <input id="p_email" type="email" value="${esc(u.email || "")}" ${isInterno ? "disabled" : ""} />
                <p class="aq-msg">E-mail inválido ou já usado por outra conta.</p>
                ${isInterno ? '<p class="aq-hint">Contas institucionais só podem ter o e-mail alterado por um administrador.</p>' : ""}
              </div>
              <div class="aq-f" id="f_cpf">
                <label for="p_cpf">CPF *</label>
                <input id="p_cpf" type="text" inputmode="numeric" value="${esc(u.cpf || "")}" placeholder="000.000.000-00" />
                <p class="aq-msg">CPF inválido ou já cadastrado.</p>
              </div>
              <div class="aq-f" id="f_nasc">
                <label for="p_nasc">Data de nascimento *</label>
                <input id="p_nasc" type="text" inputmode="numeric" value="${esc(u.nascimento || "")}" placeholder="dd/mm/aaaa" />
                <p class="aq-msg">Data inválida (mínimo ${AQ.MIN_AGE} anos).</p>
              </div>
              <div class="aq-f" id="f_tel">
                <label for="p_tel">Celular / WhatsApp *</label>
                <input id="p_tel" type="text" inputmode="numeric" value="${esc(u.telefone || "")}" placeholder="(65) 90000-0000" />
                <p class="aq-msg">Informe um número com DDD.</p>
              </div>
              <div class="aq-f" id="f_gen">
                <label for="p_gen">Gênero <span class="opt">(opcional)</span></label>
                <select id="p_gen">
                  ${["", "Feminino", "Masculino", "Outro", "Prefiro não informar"].map(function (g) {
                    return '<option value="' + g + '"' + (g === (u.genero || "") ? " selected" : "") + ">" + (g || "Selecione…") + "</option>";
                  }).join("")}
                </select>
              </div>
            </div>
          </div>

          <!-- FOTO DE PERFIL -->
          <div class="aq-pane" data-pane="foto">
            <div class="aq-note">
              ${I.camera}
              <span>A foto fica salva <strong>apenas neste navegador</strong> (localStorage), só para
              esta conta, e não vai para o servidor. Ela é reduzida para 256×256 px antes de ser guardada.</span>
            </div>

            <div class="aq-foto-wrap">
              <div class="aq-foto-prev" id="aqFotoPrev"></div>
              <div class="aq-foto-acts">
                <input type="file" id="aqFotoInput" accept="image/jpeg,image/png,image/webp" hidden />
                <button type="button" class="aq-b primary" id="aqFotoEscolher">Escolher foto…</button>
                <button type="button" class="aq-b danger" id="aqFotoRemover">Remover foto</button>
                <p class="aq-foto-info">
                  JPG, PNG ou WEBP • máximo ${(AQ.AVATAR_MAX_BYTES / (1024 * 1024))} MB<br />
                  A imagem é cortada no centro, em formato quadrado.
                </p>
                <p class="aq-foto-erro" id="aqFotoErro"></p>
              </div>
            </div>
          </div>

          <!-- ENDEREÇO -->
          <div class="aq-pane" data-pane="endereco">
            <div class="aq-note">
              ${I.mapPin}
              <span>O endereço ajuda a equipe a priorizar ocorrências próximas de você e é
              preenchido automaticamente em novas denúncias.</span>
            </div>
            <div class="aq-grid">
              <div class="aq-f" id="f_cep">
                <label for="p_cep">CEP</label>
                <input id="p_cep" type="text" inputmode="numeric" value="${esc(end.cep || "")}" placeholder="78300-000" />
                <p class="aq-msg">CEP deve ter 8 dígitos.</p>
              </div>
              <div class="aq-f" id="f_cidade">
                <label for="p_cidade">Cidade</label>
                <input id="p_cidade" type="text" value="${esc(end.cidade || "")}" placeholder="Tangará da Serra" />
                <p class="aq-msg">Informe a cidade.</p>
              </div>
              <div class="aq-f full" id="f_log">
                <label for="p_log">Logradouro</label>
                <input id="p_log" type="text" value="${esc(end.logradouro || "")}" placeholder="Rua, avenida, estrada…" />
              </div>
              <div class="aq-f" id="f_num">
                <label for="p_num">Número</label>
                <input id="p_num" type="text" value="${esc(end.numero || "")}" placeholder="123 / s/n" />
              </div>
              <div class="aq-f" id="f_bairro">
                <label for="p_bairro">Bairro</label>
                <input id="p_bairro" type="text" value="${esc(end.bairro || "")}" placeholder="Centro" />
              </div>
              <div class="aq-f" id="f_uf">
                <label for="p_uf">Estado</label>
                <select id="p_uf">${ufOptions(end.uf || "MT")}</select>
              </div>
              <div class="aq-f" id="f_comp">
                <label for="p_comp">Complemento <span class="opt">(opcional)</span></label>
                <input id="p_comp" type="text" value="${esc(end.complemento || "")}" placeholder="Apto, bloco, ponto de referência" />
              </div>
            </div>
          </div>

          <!-- SEGURANÇA -->
          <div class="aq-pane" data-pane="seguranca">
            <div class="aq-grid">
              <div class="aq-f full" id="f_atual">
                <label for="p_atual">Senha atual *</label>
                <div class="aq-pwrap">
                  <input id="p_atual" type="password" placeholder="Digite sua senha atual" autocomplete="current-password" />
                  <button type="button" class="aq-peye" data-target="p_atual" aria-label="Mostrar senha">${I.eye}</button>
                </div>
                <p class="aq-msg">Senha atual incorreta.</p>
              </div>
              <div class="aq-f full" id="f_nova">
                <label for="p_nova">Nova senha *</label>
                <div class="aq-pwrap">
                  <input id="p_nova" type="password" placeholder="Mínimo 8 caracteres" autocomplete="new-password" />
                  <button type="button" class="aq-peye" data-target="p_nova" aria-label="Mostrar senha">${I.eye}</button>
                </div>
                <div class="aq-strength s0" id="p_forca">
                  <div class="aq-bars"><span></span><span></span><span></span><span></span></div>
                  <div class="aq-strength-label">Use letras, números e símbolos</div>
                </div>
                <p class="aq-msg">A nova senha precisa ter pelo menos 8 caracteres.</p>
              </div>
              <div class="aq-f full" id="f_conf">
                <label for="p_conf">Confirmar nova senha *</label>
                <div class="aq-pwrap">
                  <input id="p_conf" type="password" placeholder="Repita a nova senha" autocomplete="new-password" />
                  <button type="button" class="aq-peye" data-target="p_conf" aria-label="Mostrar senha">${I.eye}</button>
                </div>
                <p class="aq-msg">As senhas não conferem.</p>
              </div>
            </div>
            <button class="aq-b primary" id="aqSavePass" style="margin-top:4px">Alterar senha</button>
            <div class="aq-sep" style="margin:20px 0"></div>
            <button class="aq-b danger" id="aqLogoutAll">Sair da conta neste dispositivo</button>
          </div>

          <!-- PREFERÊNCIAS -->
          <div class="aq-pane" data-pane="prefs">
            <label class="aq-switch">
              <input type="checkbox" id="p_notifEmail" ${u.notifEmail !== false ? "checked" : ""} />
              <span class="aq-track"></span>
              <span class="aq-sw-txt">
                <strong>Avisos por e-mail</strong>
                <span>Receber atualizações quando o status de uma denúncia mudar.</span>
              </span>
            </label>
            <label class="aq-switch">
              <input type="checkbox" id="p_notifSMS" ${u.notifSMS ? "checked" : ""} />
              <span class="aq-track"></span>
              <span class="aq-sw-txt">
                <strong>Avisos por SMS / WhatsApp</strong>
                <span>Alertas urgentes no celular cadastrado.</span>
              </span>
            </label>
            <label class="aq-switch">
              <input type="checkbox" id="p_anonimo" ${u.anonimoPadrao ? "checked" : ""} />
              <span class="aq-track"></span>
              <span class="aq-sw-txt">
                <strong>Denunciar anonimamente por padrão</strong>
                <span>Suas denúncias não ficam vinculadas ao seu nome, a menos que você mude na hora.</span>
              </span>
            </label>
            <label class="aq-switch">
              <input type="checkbox" id="p_temaDark" ${currentTheme() === "dark" ? "checked" : ""} />
              <span class="aq-track"></span>
              <span class="aq-sw-txt">
                <strong>Tema escuro</strong>
                <span>Melhor para uso noturno e em campo.</span>
              </span>
            </label>
          </div>

        </div>

        <div class="aq-foot">
          <button class="aq-b" id="aqCancel">Cancelar</button>
          <button class="aq-b primary" id="aqSave">Salvar alterações</button>
        </div>
      </div>
    </div>`;

    const overlay = el(html);
    document.body.appendChild(overlay);
    wireModal(overlay);
    return overlay;
  }

  /* Escape único, vindo de account-utils.js */
  function esc(s) { return AQ.escapeHtml(s); }


  function wireModal(overlay) {
    const q = function (sel) { return overlay.querySelector(sel); };

    AQ.prefillCidades?.(q("#p_uf"), q("#p_cidade"));

    /* Abas */
    overlay.querySelectorAll(".aq-tab").forEach(function (tab) {
      tab.addEventListener("click", function () {
        overlay.querySelectorAll(".aq-tab").forEach(function (t) { t.classList.remove("active"); });
        overlay.querySelectorAll(".aq-pane").forEach(function (p) { p.classList.remove("active"); });
        tab.classList.add("active");
        overlay.querySelector('.aq-pane[data-pane="' + tab.dataset.pane + '"]').classList.add("active");
      });
    });

    /* Máscaras */
    AQ.bindMask(q("#p_cpf"), AQ.maskCPF);
    AQ.bindMask(q("#p_nasc"), AQ.maskDate);
    AQ.bindMask(q("#p_tel"), AQ.maskPhone);
    AQ.bindMask(q("#p_cep"), AQ.maskCEP);

    /* Limpa erro ao digitar */
    overlay.querySelectorAll(".aq-f input, .aq-f select").forEach(function (inp) {
      inp.addEventListener("input", function () {
        const f = inp.closest(".aq-f");
        if (f) f.classList.remove("err");
      });
    });

    /* Mostrar/ocultar senha */
    overlay.querySelectorAll(".aq-peye").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const inp = q("#" + btn.dataset.target);
        const isPass = inp.type === "password";
        inp.type = isPass ? "text" : "password";
        btn.innerHTML = isPass ? I.eyeOff : I.eye;
      });
    });

    /* Força da senha */
    const nova = q("#p_nova"), forca = q("#p_forca");
    nova.addEventListener("input", function () {
      const r = AQ.passwordStrength(nova.value);
      forca.className = "aq-strength " + r.cls;
      forca.querySelector(".aq-strength-label").textContent =
        nova.value ? r.label : "Use letras, números e símbolos";
    });

    /* Tema em tempo real */
    q("#p_temaDark").addEventListener("change", function (e) {
      setTheme(e.target.checked ? "dark" : "light");
      renderButton();
    });

    /* ---------- Foto de perfil ---------- */
    const fotoPrev  = q("#aqFotoPrev");
    const fotoInput = q("#aqFotoInput");
    const fotoErro  = q("#aqFotoErro");

    function pintarFoto() {
      fotoPrev.innerHTML = AQ.renderAvatar(session.data, 110, 34, ROLE_INFO[session.role].cor);
      q("#aqFotoRemover").disabled = !session.data.avatarDataUrl;
    }
    function erroFoto(msg) {
      fotoErro.textContent = msg || "";
      fotoErro.classList.toggle("show", !!msg);
    }

    pintarFoto();

    q("#aqFotoEscolher").addEventListener("click", function () {
      erroFoto("");
      fotoInput.click();
    });

    fotoInput.addEventListener("change", function () {
      const file = fotoInput.files && fotoInput.files[0];
      if (!file) return;
      erroFoto("");

      AQ.redimensionarAvatar(file, 256, 0.85).then(function (dataUrl) {
        const novo = Object.assign({}, session.data, {
          avatarDataUrl: dataUrl,
          avatarAtualizadoEm: Date.now()
        });
        persist(session.role, novo);
        session.data = novo;
        pintarFoto();
        renderButton();          // header atualiza na hora
        atualizarAvatarModal();
        toast("Foto de perfil atualizada!");
      }).catch(function (err) {
        erroFoto(err.message || "Não foi possível usar esta imagem.");
      }).then(function () {
        fotoInput.value = "";    // permite escolher o mesmo arquivo de novo
      });
    });

    q("#aqFotoRemover").addEventListener("click", function () {
      if (!session.data.avatarDataUrl) return;
      AQ.confirm({
        titulo: "Remover foto",
        mensagem: "Sua foto será apagada e voltaremos a mostrar suas iniciais.",
        confirmar: "Remover",
        perigo: true
      }).then(function (ok) {
        if (!ok) return;
        const novo = Object.assign({}, session.data, { avatarDataUrl: "", avatarAtualizadoEm: Date.now() });
        persist(session.role, novo);
        session.data = novo;
        pintarFoto();
        renderButton();
        atualizarAvatarModal();
        toast("Foto removida.");
      });
    });

    /* Fechar */
    q("#aqModalClose").addEventListener("click", closeModal);
    q("#aqCancel").addEventListener("click", closeModal);
    overlay.addEventListener("click", function (e) { if (e.target === overlay) closeModal(); });

    /* Salvar dados/endereço/preferências */
    q("#aqSave").addEventListener("click", function () { salvarDados(overlay); });

    ['#p_email','#p_cpf','#p_nasc','#p_log','#p_num','#p_comp','#p_bairro','#p_notifSMS','#p_anonimo'].forEach(sel => { const input = q(sel); if (input) { input.disabled = true; input.title = 'Alteração indisponível neste momento.'; } });
    /* Alterar senha */
    q("#aqSavePass").addEventListener("click", function () { salvarSenha(overlay); });

    /* Sair */
    q("#aqLogoutAll").addEventListener("click", function () { logout(); });
  }

  function mark(overlay, id, erro, msg) {
    const f = overlay.querySelector("#" + id);
    if (!f) return;
    f.classList.toggle("err", !!erro);
    if (msg) {
      const p = f.querySelector(".aq-msg");
      if (p) p.textContent = msg;
    }
  }

  async function salvarDados(overlay) {
    const q = function (sel) { return overlay.querySelector(sel).value.trim(); };
    const u = session.data;
    let ok = true;

    const nome = q("#p_nome");
    const email = overlay.querySelector("#p_email").disabled ? (u.email || "") : q("#p_email");
    const cpf = q("#p_cpf");
    const nasc = q("#p_nasc");
    const tel = q("#p_tel");

    if (nome.split(/\s+/).filter(Boolean).length < 2) { mark(overlay, "f_nome", true); ok = false; }
    else mark(overlay, "f_nome", false);

    if (!overlay.querySelector("#p_email").disabled) {
      if (!AQ.isValidEmail(email)) { mark(overlay, "f_email", true, "E-mail inválido."); ok = false; }
      else if (AQ.emailEmUso(email, u.id)) { mark(overlay, "f_email", true, "Este e-mail já está em uso."); ok = false; }
      else mark(overlay, "f_email", false);
    }

    if (cpf && !AQ.isValidCPF(cpf)) { mark(overlay, "f_cpf", true, "CPF inválido."); ok = false; }
    else if (AQ.cpfEmUso(cpf, u.id)) { mark(overlay, "f_cpf", true, "Este CPF já está cadastrado."); ok = false; }
    else mark(overlay, "f_cpf", false);

    const nb = AQ.parseBirthDate(nasc);
    if (nasc && (!nb.ok || nb.idade < AQ.MIN_AGE)) { mark(overlay, "f_nasc", true); ok = false; }
    else mark(overlay, "f_nasc", false);

    if (tel && !AQ.isValidPhone(tel)) { mark(overlay, "f_tel", true); ok = false; }
    else mark(overlay, "f_tel", false);

    const cep = q("#p_cep");
    if (cep && !AQ.isValidCEP(cep)) { mark(overlay, "f_cep", true); ok = false; }
    else mark(overlay, "f_cep", false);

    if (!ok) {
      toast("Verifique os campos destacados.");
      const primeiroErro = overlay.querySelector(".aq-f.err");
      if (primeiroErro) {
        const pane = primeiroErro.closest(".aq-pane");
        overlay.querySelector('.aq-tab[data-pane="' + pane.dataset.pane + '"]').click();
        primeiroErro.querySelector("input, select").focus();
      }
      return;
    }

    const novo = Object.assign({}, u, {
      nome: nome,
      email: email,
      cpf: cpf,
      nascimento: nasc,
      idade: nb.idade,
      telefone: tel,
      genero: overlay.querySelector("#p_gen").value,
      endereco: {
        cep: cep,
        logradouro: q("#p_log"),
        numero: q("#p_num"),
        complemento: q("#p_comp"),
        bairro: q("#p_bairro"),
        cidade: q("#p_cidade"),
        uf: overlay.querySelector("#p_uf").value
      },
      notifEmail: overlay.querySelector("#p_notifEmail").checked,
      notifSMS: overlay.querySelector("#p_notifSMS").checked,
      anonimoPadrao: overlay.querySelector("#p_anonimo").checked,
      atualizadoEm: Date.now()
    });

    try { session.data = await AQ.auth.updateProfile(novo); }
    catch (error) { toast(AQ.auth.message(error)); return; }
    AQ.log(novo.email, "Atualizou perfil", "Dados cadastrais alterados pelo próprio usuário");
    renderButton();
    toast("Perfil atualizado com sucesso!");
    closeModal();
  }

  async function salvarSenha(overlay) {
    const atual = overlay.querySelector('#p_atual').value;
    const nova = overlay.querySelector('#p_nova').value;
    const conf = overlay.querySelector('#p_conf').value;
    if (nova.length < 8 || nova !== conf) { toast('Informe uma senha de 8 caracteres e confirme.'); return; }
    const button = overlay.querySelector('#aqSavePass'); button.disabled = true;
    try { await AQ.auth.changePassword(atual, nova); overlay.querySelector('#p_atual').value = ''; overlay.querySelector('#p_nova').value = ''; overlay.querySelector('#p_conf').value = ''; toast('Senha alterada com sucesso!'); }
    catch (error) { toast(AQ.auth.message(error)); }
    finally { button.disabled = false; }
  }

  function atualizarAvatarModal() {
    if (!modal) return;
    const av = modal.querySelector("#aqModalAv");
    if (!av) return;
    if (session.data.avatarDataUrl) {
      av.style.background = "transparent";
      av.innerHTML = AQ.renderAvatar(session.data, 44, 15, ROLE_INFO[session.role].cor);
    } else {
      av.style.background = ROLE_INFO[session.role].cor;
      av.textContent = AQ.iniciais(session.data.nome, session.data.email);
    }
  }

  function openModal(pane) {
    if (!session) return;
    if (!modal) modal = buildModal();
    atualizarAvatarModal();
    modal.querySelector("#aqModalSub").textContent =
      ROLE_INFO[session.role].label + " • " + (session.data.email || "");
    if (pane) {
      const tab = modal.querySelector('.aq-tab[data-pane="' + pane + '"]');
      if (tab) tab.click();
    }
    modal.classList.add("open");
    document.body.style.overflow = "hidden";
  }

  function closeModal() {
    if (!modal) return;
    modal.classList.remove("open");
    document.body.style.overflow = "";
  }

  /* ====================== LOGOUT ====================== */
  async function logout() {
    try { await AQ.auth.logout(); } catch (error) { toast(AQ.auth.message(error)); return; }
    toast("Sessão encerrada.");
    setTimeout(function () { window.location.href = "entrar.html"; }, 700);
  }

  /* ====================== BOTÃO + DROPDOWN ====================== */
  let wrap = null;

  function menuLinks() {
    if (session.role === "admin") {
      return `<a class="aq-item" href="painel-admin.html">${I.gauge} <span class="aq-item-label">Painel administrativo</span></a>`;
    }
    if (session.role === "operador") {
      return `<a class="aq-item" href="painel-bombeiro.html">${I.gauge} <span class="aq-item-label">Painel operacional</span></a>`;
    }
    return `<a class="aq-item" href="minhas-denuncias.html">${I.list} <span class="aq-item-label">Minhas denúncias</span></a>
            <a class="aq-item" href="denuncia.html">${I.plus} <span class="aq-item-label">Nova denúncia</span></a>`;
  }

  function posicionarMenuDaConta() {
    if (!wrap?.classList.contains("open") || !document.body.classList.contains("admin-explorer") ||
        !window.matchMedia("(min-width: 1025px)").matches) return;
    const botao = wrap.querySelector("#aqAvatarBtn");
    const menu = wrap.querySelector(".aq-menu");
    const topo = Math.min(botao.getBoundingClientRect().top, window.innerHeight - menu.offsetHeight - 12);
    menu.style.setProperty("--topo-menu-conta", Math.max(12, topo) + "px");
  }

  function setMenuOpen(open) {
    if (!wrap) return;
    wrap.classList.toggle("open", open);
    if (open) posicionarMenuDaConta();
    wrap.querySelector("#aqAvatarBtn")?.setAttribute("aria-expanded", String(open));
  }

  function renderButton() {
    if (!wrap) return;
    const u = session.data;
    const info = ROLE_INFO[session.role];
    const primeiro = (u.nome || "Conta").split(" ")[0];
    const dark = currentTheme() === "dark";

    wrap.innerHTML = `
      <button class="aq-avatar-btn" id="aqAvatarBtn" aria-haspopup="menu" aria-expanded="false" title="Sua conta">
        ${AQ.renderAvatar(u, 30, 11.5, info.cor)}
        <span class="aq-btn-name">${esc(primeiro)}</span>
        <span class="aq-chev">${I.chevron}</span>
      </button>
      <div class="aq-menu" role="menu">
        <div class="aq-menu-head">
          ${AQ.renderAvatar(u, 42, 15, info.cor)}
          <div class="aq-mh-txt">
            <div class="aq-mh-name">${esc(u.nome || "Conta")}</div>
            <div class="aq-mh-mail" title="${esc(u.email || "")}">${esc(u.email || "")}</div>
            <span class="aq-role" style="background:var(--orange-soft,#fdece1);color:${info.cor}">${info.label}</span>
          </div>
        </div>
        <div class="aq-sep"></div>
        ${menuLinks()}
        <div class="aq-sep"></div>
        <button class="aq-item" data-act="perfil">${I.user} <span class="aq-item-label">Meu perfil</span></button>
        <button class="aq-item" data-act="seguranca">${I.shield} <span class="aq-item-label">Segurança e senha</span></button>
        <button class="aq-item" data-act="tema">
          ${dark ? I.sun : I.moon} <span class="aq-item-label">Tema</span> <span class="aq-tail">${dark ? "Escuro" : "Claro"}</span>
        </button>
        <div class="aq-sep"></div>
        <button class="aq-item danger" data-act="sair">${I.logout} <span class="aq-item-label">Sair da conta</span></button>
      </div>`;

    const btn = wrap.querySelector("#aqAvatarBtn");
    btn.addEventListener("click", function (e) {
      e.preventDefault();
      e.stopPropagation();
      setMenuOpen(!wrap.classList.contains("open"));
    });

    wrap.querySelectorAll("[data-act]").forEach(function (item) {
      item.addEventListener("click", function (e) {
        e.preventDefault();
        const act = item.dataset.act;
        if (act === "perfil") { setMenuOpen(false); openModal("dados"); }
        else if (act === "seguranca") { setMenuOpen(false); openModal("seguranca"); }
        else if (act === "tema") {
          setTheme(currentTheme() === "dark" ? "light" : "dark");
          renderButton();
          setMenuOpen(true);
        }
        else if (act === "sair") {
          setMenuOpen(false);
          AQ.confirm({
            titulo: "Sair da conta",
            mensagem: "Você precisará entrar de novo para acompanhar suas denúncias.",
            confirmar: "Sair",
            perigo: true
          }).then(function (ok) { if (ok) logout(); });
        }
      });
    });
  }

  function findSlot() {
    /* 1) Slot padrão das páginas internas */
    let slot = document.getElementById("navUserSlot");
    if (slot) return { node: slot, mode: "slot" };

    /* 2) index.html: usa o botão "Entrar" como âncora */
    const loginBtn = document.getElementById("loginBtn");
    if (loginBtn) return { node: loginBtn, mode: "replace" };

    /* 3) Último recurso: joga no fim do nav */
    const nav = document.getElementById("mainNav") || document.querySelector("header nav");
    if (nav) {
      const s = document.createElement("span");
      nav.appendChild(s);
      return { node: s, mode: "slot" };
    }
    return null;
  }

  async function mount() {
    try { await AQ.authReady; } catch (_) { return; }
    session = getSession();
    if (!session || !session.data) return; // deslogado: mantém o header original

    injectCSS();

    const target = findSlot();
    if (!target) return;

    wrap = document.createElement("div");
    wrap.className = "aq-um-wrap";

    if (target.mode === "replace") {
      target.node.parentNode.insertBefore(wrap, target.node);
      target.node.remove();
    } else {
      target.node.innerHTML = "";
      target.node.appendChild(wrap);
    }

    renderButton();

    /* Fecha ao clicar fora / ESC */
    window.addEventListener("resize", posicionarMenuDaConta);
    document.addEventListener("scroll", posicionarMenuDaConta, { capture: true, passive: true });
    document.addEventListener("click", function (e) {
      if (wrap && !wrap.contains(e.target)) setMenuOpen(false);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key !== "Escape") return;
      if (modal && modal.classList.contains("open")) closeModal();
      else if (wrap?.classList.contains("open")) {
        setMenuOpen(false);
        wrap.querySelector("#aqAvatarBtn")?.focus();
      }
    });

    /* Se outra aba alterar os dados do usuário, atualiza o botão */
    window.addEventListener("storage", function (e) {
      if (["users", "internal_users", "user", "operador", "admin"].indexOf(e.key) === -1) return;
      const s = getSession();
      if (s && s.data) { session = s; renderButton(); }
    });

    /* API pública, caso a página queira abrir o modal por conta própria */
    window.AQUserMenu = {
      open: openModal,
      close: closeModal,
      logout: logout,
      session: function () { return session; }
    };
  }

  /* O script principal das páginas roda inline no fim do body e
     preenche #navUserSlot; por isso montamos depois do DOM pronto. */
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", function () { setTimeout(mount, 0); });
  } else {
    setTimeout(mount, 0);
  }
})();
