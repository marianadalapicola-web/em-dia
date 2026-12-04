// Conta por e-mail, cópia dos dados na planilha e avisos.
(() => {
  const ler = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } };
  const gravar = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  let sessao = ler('emdia-sessao'), avisos = false, espera, sincronizado = false;

  const box = document.createElement('section');
  box.className = 'bloco am';
  box.innerHTML = '<h3>Avisos por e-mail</h3><p id="msg" role="status"></p>' +
    '<div id="fora"><label>Seu e-mail<input id="em" type="email" autocomplete="email"></label><div class="acoes"><button type="button" id="pedir">Receber código</button></div>' +
    '<label style="margin-top:10px">Código recebido<input id="cod" inputmode="numeric" maxlength="6"></label><div class="acoes"><button type="button" id="entrar">Entrar</button></div>' +
    '<small>Ao entrar, seus dados (menos a foto) ficam guardados na planilha de quem criou o app, que consegue vê-los.</small></div>' +
    '<div id="dentro" class="acoes"><button type="button" id="liga"></button><button type="button" id="teste">Enviar e-mail de teste</button><button type="button" id="sair">Sair</button></div>';
  document.querySelector('#v5 h2').after(box);

  const dizer = t => { $('msg').textContent = t; };
  function tela() {
    $('fora').hidden = !!sessao;
    $('dentro').hidden = !sessao;
    $('liga').textContent = avisos ? 'Desativar avisos' : 'Ativar avisos';
  }

  async function chamar(acao, extra) {
    if (!window.API_URL) throw new Error('Falta colocar o link do Apps Script no config.js.');
    let r;
    try {
      const resp = await fetch(API_URL, { method: 'POST', body: JSON.stringify(Object.assign({ acao }, sessao, extra)) });
      r = await resp.json();
    } catch (e) { throw new Error('Sem conexão com o servidor. Tente de novo.'); }
    if (r.sair) { sessao = null; gravar('emdia-sessao', null); tela(); }
    if (r.erro) throw new Error(r.erro);
    return r;
  }

  const semFoto = () => Object.assign({}, s, { foto: undefined });
  async function enviarDados() {
    if (!sessao || !sincronizado) return;
    try { await chamar('salvar', { dados: semFoto() }); gravar('emdia-pendente', null); }
    catch (e) { dizer('Salvo no aparelho. ' + e.message); }
  }
  const salvarLocal = salvar;
  salvar = () => {
    salvarLocal();
    if (!sessao) return;
    gravar('emdia-pendente', 1);
    clearTimeout(espera);
    espera = setTimeout(enviarDados, 1200);
  };

  function aplicar(d) {
    const foto = s.foto;
    s = Object.assign({ sal: 0, contas: [], guardado: 0, objetivo: 500 }, d, { foto });
    salvarLocal();
    $('sal').value = s.sal; $('pnome').value = s.nome || ''; $('inome').value = s.nome || ''; $('obj').value = s.objetivo;
    render();
  }

  const acao = (id, f) => { $(id).onclick = async () => { $(id).disabled = true; try { await f(); } catch (e) { dizer(e.message); } $(id).disabled = false; }; };
  let email = '';
  acao('pedir', async () => {
    email = $('em').value.trim();
    dizer('Enviando...');
    await chamar('codigo', { email });
    dizer('Código enviado. Olhe também a caixa de spam.');
  });
  acao('entrar', async () => {
    email = $('em').value.trim();
    const r = await chamar('entrar', { email, codigo: $('cod').value });
    sessao = { email, chave: r.chave };
    gravar('emdia-sessao', sessao);
    avisos = r.avisos; sincronizado = true;
    if (r.dados) aplicar(r.dados); else await enviarDados();
    $('cod').value = '';
    tela(); dizer('Conectado como ' + email);
  });
  acao('liga', async () => {
    await enviarDados();
    avisos = (await chamar('avisos', { ligar: !avisos })).avisos;
    tela(); dizer(avisos ? 'Avisos ativados. Chegam por volta das 8h.' : 'Avisos desativados.');
  });
  acao('teste', async () => { await enviarDados(); await chamar('teste'); dizer('E-mail de teste enviado.'); });
  const limpar = () => { clearTimeout(espera); sessao = null; ['emdia-sessao', 'emdia-pendente', 'emdia-v1'].forEach(k => gravar(k, null)); location.reload(); };
  acao('sair', async () => {
    if (ler('emdia-pendente')) await chamar('salvar', { dados: semFoto() });
    limpar();
  });
  // "Apagar meus dados" apaga também a cópia na planilha
  const z = $('zerar');
  z.onclick = async () => {
    if (!z.dataset.sim) { z.dataset.sim = 1; z.textContent = 'Toque de novo para apagar tudo'; setTimeout(() => { delete z.dataset.sim; z.textContent = 'Apagar meus dados'; }, 4000); return; }
    try { if (sessao) await chamar('apagar'); limpar(); } catch (e) { dizer(e.message); }
  };

  tela();
  async function sincronizar() {
    if (!sessao) return;
    try {
      const pendente = ler('emdia-pendente');
      const r = await chamar('carregar');
      avisos = r.avisos; sincronizado = true;
      if (pendente || !r.dados) await enviarDados(); else aplicar(r.dados);
      tela(); dizer('Conectado como ' + sessao.email);
    } catch (e) { dizer(e.message); }
  }
  sincronizar();
  addEventListener('online', sincronizar);
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
