// Atualizador do Painel de Certames EEAR
// Roda na aba da Área de Trabalho do Compras.gov.br (já logada), aberto pelo favorito "Atualizar certames".
// Lê os certames do ano, completa objeto e itens, atende a fila de pedidos de biblioteca e publica o painel no GitHub
// (a Vercel publica sozinha em https://paineldecertameseear.vercel.app).
// Só conduz as telas do Compras com o login de quem clicou; não guarda nem envia credenciais do Compras.
(async () => {
  'use strict';
  const CFG = {repo: 'fredericolff13-cell/paineldecertameseear', branch: 'main', arquivo: 'index.html', site: 'https://paineldecertameseear.vercel.app',
    tokenKey: 'painelCertamesEEAR_token', uasg: '120064', ano: String(window.__CERT_ANO || new Date().getFullYear())};
  const BASE = location.origin;
  if (window.__CERT_RODANDO) { alert('O atualizador do painel de certames já está rodando nesta aba.'); return; }
  window.__CERT_RODANDO = true;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  let T0 = Date.now();
  const seg0 = () => { const s = Math.round((Date.now() - T0) / 1000); return Math.floor(s / 60) + ' min ' + (s % 60) + ' s'; };
  const TESTE = !!window.__CERT_TESTE; // modo de teste: não publica, só mostra o resultado no console

  // ---------- quadro de acompanhamento ----------
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;top:12px;right:12px;width:460px;max-height:86vh;overflow:auto;z-index:2147483647;background:#fff;border:1px solid #0b2f63;border-top:6px solid #c9a13b;border-radius:8px;box-shadow:0 8px 28px rgba(0,0,0,.35);font:13px/1.45 "Segoe UI",Arial,sans-serif;color:#14213d';
  box.innerHTML = '<div style="background:#0b2f63;color:#fff;padding:10px 14px;font-weight:700;letter-spacing:.06em">ATUALIZAR PAINEL DE CERTAMES EEAR</div>' +
    '<div style="padding:10px 14px"><div id="ct-fase" style="font-weight:600;margin-bottom:6px">Iniciando…</div>' +
    '<div style="height:8px;background:#e3e8f0;border-radius:4px;overflow:hidden"><div id="ct-bar" style="height:8px;width:0;background:#0b2f63;transition:width .3s"></div></div>' +
    '<div id="ct-log" style="margin-top:8px;font-size:12px;color:#536077;white-space:pre-wrap"></div><div id="ct-acao" style="margin-top:10px"></div></div>';
  document.body.appendChild(box);
  const $ = (id) => box.querySelector('#' + id);
  const fase = (t, pct) => { $('ct-fase').textContent = t; if (pct != null) $('ct-bar').style.width = Math.max(0, Math.min(100, pct)) + '%'; };
  const log = (t) => { $('ct-log').textContent += t + '\n'; };
  const fim = (html) => { $('ct-acao').innerHTML = html; window.__CERT_RODANDO = false; };
  let pop = null;
  let caiu = false; // sessão do Compras expirou durante a rodada
  const MSG_SESSAO = 'Sua sessão do Compras.gov.br expirou.';
  const erro = (t) => { try { if (pop) pop.close(); } catch (e) { /* ok */ } fase('Não foi possível concluir', null); $('ct-bar').style.background = '#c2372f'; log('ERRO: ' + t); fim('<button id="ct-fechar" style="padding:6px 14px">Fechar</button>'); $('ct-fechar').onclick = () => box.remove(); };

  // ---------- utilidades de tela ----------
  const hook = (w) => {
    if (w.__ctCap) return;
    w.__ctCap = [];
    const A = w.HTMLAnchorElement.prototype, ac = A.click;
    A.click = function () { if (this.download && /^blob:/.test(this.href || '')) return; return ac.apply(this, arguments); };
    const X = w.XMLHttpRequest.prototype, o = X.open, s = X.send;
    X.open = function (m, u) { this.__ctU = String(u); return o.apply(this, arguments); };
    X.send = function () {
      this.addEventListener('load', () => { try { if (this.__ctU.includes('/api')) w.__ctCap.push({u: this.__ctU, st: this.status, b: typeof this.response === 'string' ? this.response : (this.responseType === 'json' ? JSON.stringify(this.response) : '')}); } catch (e) { /* ok */ } });
      return s.apply(this, arguments);
    };
  };
  const esperar = async (fn, ms = 30000, passo = 300) => { const t = Date.now(); while (Date.now() - t < ms) { try { const v = fn(); if (v) return v; } catch (e) { /* carregando */ } await wait(passo); } return null; };
  const novasResp = async (w, n, ms = 12000) => { await esperar(() => w.__ctCap.length > n, ms, 250); await wait(500); };
  const abrir = async (url, pronto, ms = 40000) => {
    pop.location.href = url;
    await wait(1200);
    const ok = await esperar(() => pop.document && pop.document.readyState === 'complete' && pop.location.href !== 'about:blank' && pronto(pop.document), ms, 400);
    await wait(600);
    return ok;
  };
  const texto = (d) => (d.body ? d.body.innerText : '');
  const btnAria = (d, nome) => [...d.querySelectorAll('button')].filter((b) => (b.getAttribute('aria-label') || '') === nome);
  const linhas = (d) => texto(d).split('\n').map((s) => s.trim()).filter(Boolean);
  const naoAutorizado = (w) => /acesso-nao-autorizado|compra-nao-encontrada|situacao-compra-nao-permite/.test(w.location.pathname);
  const semSessao = (w) => { try { if (/acesso-nao-autorizado/.test(w.location.pathname)) { caiu = true; return true; } } catch (e) { /* ok */ } return false; };

  try {
    // ---------- conferências ----------
    if (!/estaleiro\.serpro\.gov\.br$/.test(location.hostname) || !/comprasnet-area-trabalho-web\/seguro\/governo\/area-trabalho\/?$/.test(location.pathname)) {
      throw new Error('Abra a Área de Trabalho do Compras.gov.br (perfil Governo, já logado) e clique de novo no favorito.');
    }
    const token = localStorage.getItem(CFG.tokenKey);
    if (!token && !TESTE) throw new Error('Token do GitHub não encontrado. Use o favorito "Atualizar certames" para iniciar.');
    const GH = async (path, opt = {}) => {
      const r = await fetch('https://api.github.com/repos/' + CFG.repo + path, {...opt, headers: {...(token ? {Authorization: 'Bearer ' + token} : {}), Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28', ...(opt.headers || {})}});
      if (!r.ok) { if (r.status === 401) localStorage.removeItem(CFG.tokenKey); throw new Error('GitHub respondeu ' + r.status + ' em ' + path.split('?')[0] + ': ' + (await r.text()).slice(0, 160)); }
      return r;
    };

    // A janela de apoio nasce de um botão "Julgar" (ou similar) da Área de Trabalho, para herdar o acesso aos módulos do Compras.
    fase('Preparando…', 1);
    const atalhos = () => [...document.querySelectorAll('[role=link],a')].filter((e) => /^(Julgar|Habilitar|Decidir recurso|Adjudicar|Homologar)$/.test(e.textContent.trim()));
    await esperar(() => atalhos().length > 0, 20000);
    // ---------- painel atual ----------
    fase('Lendo o painel publicado…', 3);
    const meta = await (await GH('/contents/' + CFG.arquivo + '?ref=' + CFG.branch)).json();
    const html = new TextDecoder('utf-8').decode(Uint8Array.from(atob(String(meta.content || '').replace(/\s/g, '')), (ch) => ch.charCodeAt(0)));
    const mJ = html.match(/<script type="application\/json" id="dados">([\s\S]*?)<\/script>/);
    if (!mJ) throw new Error('não encontrei os dados dentro do index.html do repositório.');
    const D = JSON.parse(mJ[1]);
    const antigos = {}; (D.estado.certames || []).forEach((c) => { antigos[c.id] = c; });
    D.atendidos = D.atendidos || {}; D.bibliotecas = D.bibliotecas || [];
    log('Painel publicado: ' + Object.keys(antigos).length + ' certames.');

    let nFila = '?';
    try { const r = await fetch(CFG.site + '/api/pedidos', {cache: 'no-store'}); if (r.ok) { const L = await r.json(); nFila = L.filter((p) => p && p.uid && !(D.atendidos || {})[p.uid]).length; } } catch (e) { /* ok */ }
    fase('O que você quer atualizar?', 1);
    log('• Atualizar certames: situação, objeto e certames novos (poucos minutos).');
    log('• Organizar bibliotecas: atende a fila de pedidos e copia os documentos (alguns minutos por item).');
    log('Uma janela do Compras vai abrir: não feche nem ela nem esta aba.');
    let modo = '';
    await new Promise((resolve) => {
      const est = 'padding:8px 14px;background:#0b2f63;color:#fff;border:2px solid #c9a13b;border-radius:6px;font-weight:700;cursor:pointer;margin:0 8px 8px 0';
      $('ct-acao').innerHTML = '<button id="ct-cert" style="' + est + '">Atualizar certames</button><button id="ct-bib" style="' + est + '">Organizar bibliotecas</button><div style="font-size:12px;color:#536077">Pedidos aguardando na fila do site: ' + nFila + '</div>';
      const comecar = (m) => {
        modo = m;
        const orig = window.open;
        window.open = function () { pop = orig.apply(window, arguments); window.open = orig; return pop; };
        setTimeout(() => { if (window.open !== orig) window.open = orig; }, 8000);
        const a = atalhos()[0];
        if (a) a.click(); else { window.open = orig; pop = orig.call(window, 'about:blank', 'certames_apoio', 'width=1100,height=700'); }
        $('ct-acao').innerHTML = '';
        resolve();
      };
      $('ct-cert').onclick = () => comecar('certames');
      $('ct-bib').onclick = () => comecar('bibliotecas');
    });
    T0 = Date.now();
    await esperar(() => pop, 9000);
    if (!pop) throw new Error('a janela do Compras não abriu. Se o Chrome bloqueou um pop-up, escolha "Sempre permitir" para o Compras.gov.br e clique de novo no favorito.');
    await esperar(() => pop.document && pop.document.readyState === 'complete' && /comprasnet-web/.test(pop.location.pathname), 30000);
    await wait(1500);
    if (semSessao(pop)) throw new Error(MSG_SESSAO + ' Entre de novo no Compras (gov.br), volte à página inicial da Área de Trabalho e clique no favorito. Nada foi alterado.');
    try { window.focus(); } catch (e) { /* ok */ }

    let lista = (D.estado.certames || []).map((c) => ({...c}));
    if (modo === 'certames') {
    // ---------- 1. lista de certames na Área de Trabalho ----------
    fase('Buscando os certames de ' + CFG.ano + ' na Área de Trabalho…', 6);
    hook(window);
    const inp = document.querySelector('input[placeholder*="Ano"]');
    if (!inp) throw new Error('não achei a busca "Ano, Número ou UASG" na Área de Trabalho.');
    let n0 = window.__ctCap.length;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(inp, CFG.ano); inp.dispatchEvent(new Event('input', {bubbles: true}));
    inp.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true}));
    inp.dispatchEvent(new KeyboardEvent('keyup', {key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true}));
    await novasResp(window, n0, 15000);
    if (window.__ctCap.length === n0) { const b = inp.parentElement && inp.parentElement.parentElement && inp.parentElement.parentElement.querySelector('button'); if (b) { b.click(); await novasResp(window, n0, 15000); } }
    const itens = {};
    const junta = () => window.__ctCap.filter((c) => /\/api\/v1\/itemtrabalho/.test(c.u) && c.st < 300).forEach((c) => { try { JSON.parse(c.b).forEach((x) => { itens[x.idItemTrabalho] = x; }); } catch (e) { /* ok */ } });
    await esperar(() => /pesquisa-rapida/.test(location.pathname), 15000);
    await wait(1500); junta();
    for (let p = 0; p < 60; p++) {
      const nb = [...document.querySelectorAll('button')].find((b) => /Próxima/i.test(b.getAttribute('aria-label') || b.title || ''));
      if (!nb || nb.disabled) break;
      n0 = window.__ctCap.length; nb.click(); await novasResp(window, n0, 10000);
      if (window.__ctCap.length === n0) break;
      junta(); fase('Buscando os certames… página ' + (p + 2), 6 + Math.min(p, 20) * 0.5);
    }
    const TIPOS = [['Pregão Eletrônico', 'PE', '05'], ['Dispensa Eletrônica', 'DE', '06'], ['Dispensa de Licitação', 'DL', ''], ['Inexigibilidade', 'IN', ''], ['Credenciamento', 'CR', ''], ['Concorrência Eletrônica', 'CE', '03']];
    lista = [];
    Object.values(itens).forEach((x) => {
      const idt = String(x.identificacao || '');
      const m = idt.match(/^(.*?) (\d{6}) - (\d+)\/(\d{4})$/);
      if (!m || m[4] !== CFG.ano || m[2] !== CFG.uasg) return;
      const t = TIPOS.find((t) => t[0] === m[1]); if (!t) return;
      const n = +m[3], id = t[2] ? CFG.uasg + t[2] + String(n).padStart(5, '0') + CFG.ano : t[1] + '-' + n + '-' + CFG.ano;
      const ant = antigos[id] || {};
      const c = {...ant, n, sit: x.situacao || ant.sit || '', proc: String(x.numeroProcesso || ant.proc || '').replace(/\s+/g, ''), id, sigla: t[1]};
      if (t[1] !== 'PE') c.tipo = t[0]; else delete c.tipo;
      if (ant.sit && ant.sit !== c.sit) c.__mudou = true;
      if (!antigos[id]) c.__novo = true;
      lista.push(c);
    });
    if (lista.length < Object.keys(antigos).length * 0.8) throw new Error('a busca trouxe só ' + lista.length + ' certames (o painel tem ' + Object.keys(antigos).length + '). Nada foi publicado; tente de novo.');
    log('Certames de ' + CFG.ano + ': ' + lista.length + ' (' + lista.filter((c) => c.__novo).length + ' novos, ' + lista.filter((c) => c.__mudou).length + ' com mudança de situação).');

    // ---------- 2. objeto, abertura e itens na seleção de fornecedores ----------
    const SEL = ['Em Julgamento', 'Em Habilitação', 'Decidindo Recursos (pelo agente de contratação)', 'Homologado', 'Adjudicado', 'Em Recurso'];
    const lerSelecao = async (c) => {
      const ok = await abrir(BASE + '/comprasnet-web/seguro/governo/selecao-fornecedores?etapa=JP&identificador=' + c.id,
        (d) => naoAutorizado(pop) || btnAria(d, 'Informações adicionais da compra').length > 0, 30000);
      if (semSessao(pop)) return false;
      if (!ok || naoAutorizado(pop)) return false;
      const reg = texto(pop.document).match(/de (\d+) registro/);
      btnAria(pop.document, 'Informações adicionais da compra')[0].click();
      await esperar(() => linhas(pop.document).includes('Objeto'), 8000);
      const L = linhas(pop.document), i = L.indexOf('Objeto'), j = L.indexOf('Data abertura da sessão pública');
      if (i >= 0 && L[i + 1]) { c.obj = L[i + 1]; delete c.objFonte; }
      if (j >= 0 && /\d{2}\/\d{2}\/\d{4}/.test(L[j + 1])) c.abertura = L[j + 1].slice(0, 10);
      if (reg) c.itens = +reg[1];
      c.det = true;
      return true;
    };
    const precisaSel = lista.filter((c) => ['PE', 'DE', 'CE'].includes(c.sigla) && SEL.includes(c.sit) && (!c.det || c.__mudou || c.__novo || !c.obj || c.objFonte));
    log('Detalhes a ler na seleção de fornecedores: ' + precisaSel.length + '.');
    for (let k = 0; k < precisaSel.length; k++) {
      if (caiu) break;
      const c = precisaSel[k];
      fase('Lendo objeto e itens: ' + c.sigla + ' ' + c.n + '/' + CFG.ano + ' (' + (k + 1) + ' de ' + precisaSel.length + ')', 22 + 30 * k / Math.max(1, precisaSel.length));
      try { if (!(await lerSelecao(c))) log('  ' + c.sigla + ' ' + c.n + ': tela não abriu.'); } catch (e) { log('  ' + c.sigla + ' ' + c.n + ': ' + e.message); }
    }

    // ---------- 3. Divulgação de Compras (contratações diretas e títulos de preparação) ----------
    // div = já procurado na Divulgação sem sucesso; só tenta de novo se a situação mudar
    const precisaDiv = lista.filter((c) => !(c.div && !c.__mudou) && ((!c.obj || c.objFonte) || (['IN', 'DL', 'CR', 'DE'].includes(c.sigla) && !c.exec)));
    if (precisaDiv.length && !caiu) {
      fase('Lendo a Divulgação de Compras…', 55);
      await abrir(BASE + '/comprasnet-artefatos-web/execucao', (d) => [...d.querySelectorAll('button')].some((b) => b.innerText.trim() === 'Contratações Minhas UASG'), 40000);
      hook(pop);
      const CE = {};
      const juntaCE = () => pop.__ctCap.filter((c) => /contratacaoexecucao$/.test(new URL(c.u, BASE).pathname) && c.st < 300).forEach((c) => { try { JSON.parse(c.b).forEach((x) => { CE[x.idContratacaoExecucao] = {mod: x.nomeModalidade || '', num: x.numeroProcesso || '', tit: x.titulo || ''}; }); } catch (e) { /* ok */ } });
      for (const aba of ['Contratações Minhas UASG', 'Contratações em Andamento', 'Contratações Encerradas']) {
        const b = [...pop.document.querySelectorAll('button')].find((e) => e.innerText.trim() === aba); if (!b) continue;
        let n1 = pop.__ctCap.length; b.click(); await novasResp(pop, n1, 12000); juntaCE();
        for (let p = 0; p < 40; p++) {
          const nb = [...pop.document.querySelectorAll('button')].find((x) => x.getAttribute('aria-label') === 'Próxima página');
          if (!nb || nb.disabled || nb.getAttribute('aria-disabled') === 'true') break;
          n1 = pop.__ctCap.length; nb.click(); await novasResp(pop, n1, 10000); if (pop.__ctCap.length === n1) break; juntaCE();
        }
      }
      const MOD = {'Pregão - Eletrônico': ['PE'], 'Inexigibilidade de licitação': ['IN'], 'Dispensa de licitação': ['DE', 'DL'], 'Credenciamento': ['CR'], 'Concorrência - Eletrônica': ['CE']};
      const porNum = {};
      Object.entries(CE).forEach(([exec, x]) => { const m = x.num.match(/^(\d+)\/(\d{4})$/); if (!m || m[2] !== CFG.ano) return; (porNum[+m[1]] = porNum[+m[1]] || []).push({exec, ...x}); });
      log('Divulgação de Compras: ' + Object.keys(CE).length + ' contratações lidas.');
      const acha = (c) => { const L = porNum[c.n] || []; return L.find((x) => (MOD[x.mod] || []).includes(c.sigla)) || (L.length === 1 && !x_mod(L[0]) ? L[0] : null); };
      const x_mod = (x) => x.mod && MOD[x.mod];
      const resumo = lista.filter((c) => ['IN', 'DL', 'CR', 'DE'].includes(c.sigla) && (!c.obj || c.objFonte || !c.exec));
      lista.filter((c) => c.sigla === 'PE' && (!c.obj || c.objFonte)).forEach((c) => { const x = acha(c); if (x && x.tit) { c.obj = x.tit.replace(/\s+/g, ' ').trim(); c.objFonte = 'titulo'; } });
      for (let k = 0; k < resumo.length; k++) {
        if (caiu || semSessao(pop)) break;
        const c = resumo[k]; const x = acha(c); if (x) c.exec = String(x.exec);
        if (!c.exec) continue;
        fase('Lendo objeto: ' + c.sigla + ' ' + c.n + '/' + CFG.ano + ' (' + (k + 1) + ' de ' + resumo.length + ')', 58 + 12 * k / Math.max(1, resumo.length));
        const ok = await abrir(BASE + '/comprasnet-artefatos-web/execucao/resume?id=' + encodeURIComponent(c.exec), (d) => linhas(d).includes('Objeto'), 25000);
        if (ok) { const L = linhas(pop.document), i = L.indexOf('Objeto'); if (i >= 0 && L[i + 1]) { c.obj = L[i + 1]; delete c.objFonte; } }
      }
      if (!caiu) precisaDiv.forEach((c) => { if (!c.obj || c.objFonte || (['IN', 'DL', 'CR', 'DE'].includes(c.sigla) && !c.exec)) c.div = 1; else delete c.div; });
    }

    log('Certames lidos em ' + seg0() + '.');
    }

    if (modo === 'bibliotecas') {
    // ---------- 4. fila de pedidos de biblioteca ----------
    fase('Lendo a fila de pedidos…', 72);
    let fila = [];
    try { const r = await fetch(CFG.site + '/api/pedidos', {cache: 'no-store'}); if (r.ok) fila = await r.json(); } catch (e) { log('Aviso: não consegui ler a fila (' + e.message + ').'); }
    const pend = (Array.isArray(fila) ? fila : []).filter((p) => p && p.uid && !D.atendidos[p.uid]);
    log('Pedidos pendentes: ' + pend.length + '.');
    const numeros = (s) => { const out = new Set(); String(s).split(/[,;\s]+/).forEach((t) => { const r = t.match(/^(\d+)(?:-(\d+))?$/); if (!r) return; const a = +r[1], b = r[2] ? +r[2] : a; for (let i = Math.min(a, b); i <= Math.max(a, b) && out.size < 60; i++) out.add(i); }); return [...out]; };
    let blobCli = null;
    const enviarAnexo = async (cert, n, cnpj, nome, url) => {
      if (TESTE || !token) return '';
      if (!blobCli) blobCli = await import('https://esm.sh/@vercel/blob@1/client');
      const arq = await fetch(url).then((r) => { if (!r.ok) throw new Error('arquivo ' + r.status); return r.blob(); });
      const limpo = String(nome).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w.\- ]+/g, '_').replace(/\s+/g, ' ').trim().slice(0, 150) || 'anexo';
      const r = await blobCli.upload('anexos/' + cert.id + '/' + n + '/' + cnpj + '/' + limpo, arq, {access: 'public', handleUploadUrl: CFG.site + '/api/anexos', clientPayload: JSON.stringify({gh: token}), multipart: arq.size > 8 * 1024 * 1024});
      return r.url;
    };
    const INFO = {};
    const listarItens = async (cert) => {
      const ok = await abrir(BASE + '/comprasnet-web/seguro/governo/selecao-fornecedores?etapa=JP&identificador=' + cert.id,
        (d) => naoAutorizado(pop) || [...d.querySelectorAll('button')].some((b) => /^Página \d+$/.test(b.getAttribute('aria-label') || '')) || btnAria(d, 'Mostrar detalhes do item').length > 0, 30000);
      if (semSessao(pop)) throw new Error(MSG_SESSAO);
      if (!ok || naoAutorizado(pop)) throw new Error('a lista de itens não abriu');
      hook(pop);
      const nums = new Set(); let maxN = 0;
      const junta = () => pop.__ctCap.filter((c) => /\/itens\/em-selecao-fornecedores/.test(c.u) && c.st < 300).forEach((c) => { try { JSON.parse(c.b).forEach((x) => { if (x.numero > maxN) maxN = x.numero; if (x.tipo === 'I') { nums.add(x.numero); INFO[cert.id + ':' + x.numero] = x; } }); } catch (e) { /* ok */ } });
      const p1 = [...pop.document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') || '') === 'Página 1');
      let n1 = pop.__ctCap.length;
      if (p1) { const p2 = [...pop.document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') || '') === 'Página 2'); if (p2) { p2.click(); await novasResp(pop, n1, 8000); n1 = pop.__ctCap.length; } p1.click(); await novasResp(pop, n1, 8000); }
      junta();
      for (let p = 0; p < 60; p++) {
        const nb = [...pop.document.querySelectorAll('button')].find((b) => /Próxima/i.test(b.getAttribute('aria-label') || '') && !b.disabled);
        if (!nb) break;
        n1 = pop.__ctCap.length; nb.click(); await novasResp(pop, n1, 8000); if (pop.__ctCap.length === n1) break; junta();
      }
      // itens que estão dentro de grupos não aparecem soltos na lista: tenta os números que faltam
      for (let i = 1; i <= Math.max(maxN, ...nums, 0); i++) nums.add(i);
      return [...nums].sort((a, b) => a - b).slice(0, 120);
    };
    const seg = (t) => ((Date.now() - t) / 1000).toFixed(0) + 's';
    const umCnpj = (x) => ((x.innerText || '').match(/\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}/g) || []).length === 1;
    const cartao = (b) => {
      let el = b; for (let k = 0; k < 8 && !/\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}/.test(el.innerText); k++) el = el.parentElement;
      for (let k = 0; k < 6 && el.parentElement && umCnpj(el.parentElement); k++) el = el.parentElement;
      return el;
    };
    const brl = (s) => { const m = String(s || '').match(/R\$\s*([\d.]+,\d+)/); return m ? +m[1].replace(/\./g, '').replace(',', '.') : null; };
    // anexos já copiados em leituras anteriores (por CNPJ + nome) não são copiados de novo
    const urlsAntigas = (prev) => { const m = {}; ((prev && prev.fornecedores) || []).forEach((f) => (f.anexos || []).forEach((a) => { if (a.url) m[String(f.cnpj).replace(/\D/g, '') + '|' + a.nome] = a.url; })); return m; };
    const emLotes = async (tarefas, n) => { let i = 0; const corre = async () => { while (i < tarefas.length) { const t = tarefas[i++]; await t(); } }; await Promise.all(Array.from({length: Math.min(n, tarefas.length)}, corre)); };
    const lerItem = async (cert, n, prev) => {
      const t0 = Date.now();
      const ok = await abrir(BASE + '/comprasnet-web/seguro/governo/selecao-fornecedores/item/' + n + '?identificador=' + cert.id + '&etapa=JP',
        (d) => naoAutorizado(pop) || btnAria(d, 'Mostrar proposta do item').length > 0 || /Nenhuma proposta|não há propostas/i.test(texto(d)), 35000);
      if (semSessao(pop)) throw new Error(MSG_SESSAO);
      if (!ok || naoAutorizado(pop)) throw new Error('item ' + n + ' não abriu');
      hook(pop);
      const d = pop.document;
      const tCarga = seg(t0); const t1 = Date.now();
      const cab = linhas(d); const iN = cab.findIndex((s) => new RegExp('^' + n + '\\s+\\S').test(s));
      const descricao = iN >= 0 ? cab[iN].replace(new RegExp('^' + n + '\\s+'), '') : '';
      const vNum = (rot) => { const i = cab.indexOf(rot); return i >= 0 ? cab[i + 1] : ''; };
      for (const b of btnAria(d, 'Mostrar proposta do item')) { b.click(); await wait(120); }
      await esperar(() => btnAria(d, 'Mostrar proposta do item').length === 0, 6000, 200);
      await wait(500);
      // lê a aba PROPOSTA (marca, modelo, situação) antes de trocar para ANEXOS, que a esconde
      const forn = btnAria(d, 'Ocultar proposta do item').map((b, i) => {
        const t = cartao(b).innerText.split('\n').map((x) => x.trim()).filter(Boolean);
        const cnpj = t.find((x) => /\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}/.test(x)) || '';
        const iv = t.indexOf('Valor ofertado (unitário)');
        const sit = ['Aceita e habilitada', 'Aceita', 'Recusada', 'Desclassificada', 'Inabilitada', 'Habilitada'].find((x) => t.includes(x)) || '';
        const pega = (rot) => { const j = t.findIndex((x) => x === rot || x.startsWith(rot)); return j >= 0 ? (t[j + 1] || '') : ''; };
        return {pos: i + 1, cnpj, nome: iv >= 2 ? t[iv - 2] : '', uf: iv >= 1 ? t[iv - 1] : '', valor: brl(t.find((x) => /^R\$/.test(x))), situacao: sit, marca: pega('Marca/Fabricante'), modelo: pega('Modelo/Versão'), anexos: []};
      });
      const tProp = seg(t1); const t2 = Date.now();
      const abas = [...d.querySelectorAll('p-tab')].filter((e) => /^anexos$/i.test(e.innerText.trim()));
      const antes = pop.__ctCap.filter((c) => /participacao\/\d+\/anexos$/.test(c.u.split('?')[0])).length;
      for (const t of abas) { t.click(); await wait(120); }
      await esperar(() => pop.__ctCap.filter((c) => /participacao\/\d+\/anexos$/.test(c.u.split('?')[0])).length >= antes + abas.length, 15000, 250);
      await wait(300);
      const anex = {};
      pop.__ctCap.forEach((c) => { const m = c.u.split('?')[0].match(/participacao\/(\d+)\/anexos$/); if (m && c.st < 300) { try { anex[m[1]] = JSON.parse(c.b).map((a) => ({nome: a.nomeOriginal, data: String(a.dataHora || '').slice(0, 16).replace('T', ' ')})); } catch (e) { /* ok */ } } });
      const velhas = urlsAntigas(prev);
      Object.entries(anex).forEach(([cn, lst]) => lst.forEach((a) => { if (velhas[cn + '|' + a.nome]) a.url = velhas[cn + '|' + a.nome]; }));
      forn.forEach((f) => { f.anexos = anex[f.cnpj.replace(/\D/g, '')] || []; });
      const tLista = seg(t2); const t3 = Date.now();
      // pede ao Compras os links dos anexos ainda não copiados (um clique por vez), e copia até 4 ao mesmo tempo
      const falta = (b) => { const nome = (b.getAttribute('aria-label') || '').replace(/^Fazer download do arquivo /, ''); return Object.values(anex).some((l) => l.some((a) => a.nome === nome && !a.url)); };
      const botoes = [...d.querySelectorAll('button')].filter((b) => /^Fazer download do arquivo /.test(b.getAttribute('aria-label') || '') && falta(b));
      const fila = [];
      for (const b of botoes) {
        const n3 = pop.__ctCap.length; b.click();
        await esperar(() => pop.__ctCap.slice(n3).some((c) => /\/v2\/.*participacao\/\d+\/anexos\//.test(c.u)), 15000, 150);
        const resp = pop.__ctCap.slice(n3).find((c) => /\/v2\/.*participacao\/\d+\/anexos\//.test(c.u));
        if (!resp || resp.st >= 300) continue;
        try { const j = JSON.parse(resp.b); const cn = (resp.u.match(/participacao\/(\d+)\/anexos/) || [])[1]; const alvo = (anex[cn] || []).find((a) => a.nome === j.nomeOriginal && !a.url); if (alvo && j.url) fila.push({alvo, cn, j}); } catch (e) { /* ok */ }
      }
      const tLinks = seg(t3); const t4 = Date.now();
      let enviados = 0;
      await emLotes(fila.map(({alvo, cn, j}) => async () => { try { const u = await enviarAnexo(cert, n, cn, j.nomeOriginal, j.url); if (u) { alvo.url = u; enviados++; } } catch (e) { log('    anexo não copiado (' + j.nomeOriginal + '): ' + e.message); } }), 4);
      const tCopia = seg(t4);
      const total = Object.values(anex).reduce((s, l) => s + l.length, 0), comLink = Object.values(anex).reduce((s, l) => s + l.filter((a) => a.url).length, 0);
      log('    ' + forn.length + ' fornecedores, ' + comLink + ' de ' + total + ' anexos com link (' + enviados + ' copiados agora) · tempo: abrir ' + tCarga + ', propostas ' + tProp + ', anexos ' + tLista + ', links ' + tLinks + ', cópia ' + tCopia + ', total ' + seg(t0));
      if (!forn.length && !descricao) throw new Error('item ' + n + ' sem propostas visíveis');
      const inf = INFO[cert.id + ':' + n] || {};
      return {numero: n, lidoEm: new Date().toISOString(), descricao: inf.descricao || descricao || (prev && prev.descricao) || '', situacao: '', qtd: inf.quantidadeSolicitada || +(vNum('Qtde solicitada') || 0) || (prev && prev.qtd) || null, valorEstimadoUnit: inf.valorEstimadoUnitario != null ? inf.valorEstimadoUnitario : (brl(vNum('Valor estimado (unitário)')) ?? (prev && prev.valorEstimadoUnit) ?? null), detalhe: '', fornecedores: forn};
    };
    for (let k = 0; k < pend.length; k++) {
      if (caiu) break;
      const p = pend[k];
      const cert = lista.find((c) => c.id === p.id);
      const rot = (p.sigla || 'PE') + ' ' + p.pregao + '/' + CFG.ano;
      if (!cert) { D.atendidos[p.uid] = {status: 'Erro', resposta: 'Certame não encontrado na busca do ano.'}; continue; }
      let nums = numeros(p.itens);
      if (!nums.length && /todos|tudo|todas/i.test(p.itens || '')) { try { fase('Pedido ' + (k + 1) + ': listando os itens de ' + rot, null); nums = await listarItens(cert); log('  ' + rot + ': ' + nums.length + ' itens a ler.'); } catch (e) { log('  ' + rot + ': ' + e.message); } }
      if (!nums.length) { D.atendidos[p.uid] = {status: 'Erro', resposta: 'Informe números de itens (ex.: 8, 9, 12-14) ou "Todos".'}; continue; }
      let lib = D.bibliotecas.find((l) => l.id === cert.id);
      if (!lib) { lib = {pregao: cert.n, ano: +CFG.ano, id: cert.id, itens: []}; D.bibliotecas.push(lib); }
      const feitos = [], falhas = [];
      for (const n of nums) {
        if (caiu) break;
        // item já lido depois do pedido (rodada anterior interrompida) e com todos os documentos: não refaz
        const ja = lib.itens.find((x) => x.numero === n);
        if (ja && ja.lidoEm && p.criadoEm && ja.lidoEm >= p.criadoEm && (ja.fornecedores || []).every((f) => (f.anexos || []).every((a) => a.url))) { feitos.push(n); continue; }
        fase('Pedido ' + (k + 1) + ' de ' + pend.length + ': ' + rot + ', item ' + n, 74 + 18 * k / Math.max(1, pend.length));
        log('  ' + rot + ' item ' + n + ':'); try { const it = await lerItem(cert, n, lib.itens.find((x) => x.numero === n)); lib.itens = lib.itens.filter((x) => x.numero !== n).concat(it).sort((a, b) => a.numero - b.numero); feitos.push(n); } catch (e) { falhas.push(n); log('  ' + rot + ' item ' + n + ': ' + e.message); }
      }
      lib.atualizadoEm = new Date().toISOString();
      if (caiu) { log('  ' + rot + ': interrompido pela sessão; continua na próxima rodada (' + feitos.length + ' itens já prontos).'); break; }
      D.atendidos[p.uid] = feitos.length ? {status: 'Pronto', resposta: 'Itens organizados: ' + feitos.join(', ') + (falhas.length ? '. Não abriram: ' + falhas.join(', ') : '') + '.'} : {status: 'Erro', resposta: 'Nenhum item abriu: ' + falhas.join(', ') + '.'};
    }

    // ---------- 4b. documentos das bibliotecas antigas ainda sem link ----------
    if (token && !TESTE && !caiu) {
      const faltam = [];
      D.bibliotecas.forEach((lib) => (lib.itens || []).forEach((it) => { if ((it.fornecedores || []).some((f) => (f.anexos || []).some((a) => !a.url))) faltam.push([lib, it.numero]); }));
      if (faltam.length) log('Itens com documentos ainda sem link: ' + faltam.length + '.');
      for (let k = 0; k < faltam.length; k++) {
        if (caiu) break;
        const [lib, n] = faltam[k]; const cert = lista.find((c) => c.id === lib.id); if (!cert) continue;
        fase('Copiando documentos: ' + cert.sigla + ' ' + cert.n + '/' + CFG.ano + ', item ' + n + ' (' + (k + 1) + ' de ' + faltam.length + ')', 92 + 3 * k / faltam.length);
        log('  ' + cert.sigla + ' ' + cert.n + ' item ' + n + ':'); try { const it = await lerItem(cert, n, lib.itens.find((x) => x.numero === n)); lib.itens = lib.itens.filter((x) => x.numero !== n).concat(it).sort((a, b) => a.numero - b.numero); } catch (e) { log('    ' + e.message); }
      }
    }

    }

    // ---------- 5. publicar ----------
    lista.forEach((c) => { delete c.__mudou; delete c.__novo; });
    D.estado.certames = lista;
    if (modo === 'certames') D.estado.atualizadoEm = new Date().toISOString();
    const dados = JSON.stringify(D).replace(/</g, '\\u003c');
    const novo = html.slice(0, mJ.index) + '<script type="application/json" id="dados">' + dados + '</script>' + html.slice(mJ.index + mJ[0].length);
    try { pop.close(); } catch (e) { /* ok */ }
    if (TESTE) { window.__CERT_RESULTADO = D; fase('Teste concluído (nada publicado)', 100); log('Resultado em window.__CERT_RESULTADO.'); fim(''); return; }
    fase('Publicando o painel…', 95);
    const b64 = btoa(unescape(encodeURIComponent(novo)));
    const agora = new Date(), dd = (x) => String(x).padStart(2, '0');
    const quando = dd(agora.getDate()) + '/' + dd(agora.getMonth() + 1) + '/' + agora.getFullYear() + ' - ' + dd(agora.getHours()) + ':' + dd(agora.getMinutes()) + 'h';
    await GH('/contents/' + CFG.arquivo, {method: 'PUT', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({message: (modo === 'bibliotecas' ? 'Organiza bibliotecas: ' : 'Atualiza painel: dados do Compras de ') + quando, content: b64, sha: meta.sha, branch: CFG.branch})});
    fase(caiu ? 'Sessão expirou: publiquei o que ficou pronto' : 'Painel atualizado', 100);
    if (caiu) { $('ct-bar').style.background = '#c9a13b'; log(MSG_SESSAO + ' O que já estava pronto foi publicado. Entre de novo no Compras e rode o mesmo botão para continuar de onde parou.'); }
    log('Publicado em ' + seg0() + '. O site atualiza em cerca de 1 minuto: ' + CFG.site);
    fim('<a href="' + CFG.site + '" target="_blank" style="display:inline-block;padding:6px 14px;background:#0b2f63;color:#fff;border-radius:4px;text-decoration:none">Abrir o painel</a> <button id="ct-fechar" style="padding:6px 14px">Fechar</button>');
    $('ct-fechar').onclick = () => box.remove();
  } catch (e) {
    erro(e && e.message ? e.message : String(e));
  }
})();
