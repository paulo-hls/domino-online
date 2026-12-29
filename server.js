// Servidor: entrega a página e guarda as salas na memória. As mãos ficam só aqui;
// cada jogador recebe apenas as próprias pedras.
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');
const { Jogo } = require('./jogo');

const PORT = process.env.PORT || 3000;
const RAPIDO = Number(process.env.RITMO || 1);      // só para testes: 0.01 acelera os robôs
const ROBOS = ['Zé Robô', 'Maria Robô', 'Chico Robô', 'Tonha Robô'];
const FALAS = 8;                                    // quantidade de frases prontas na página
const CORES = ['verde', 'azul', 'vinho', 'roxo', 'grafite'];   // as cores em si ficam na página
const salas = new Map();

const pagina = path.join(__dirname, 'index.html');
const server = http.createServer((req, res) => {
  const rota = req.url.split('?')[0];
  if (rota === '/saude') return res.end('ok');
  if (rota !== '/') { res.writeHead(404); return res.end('Não encontrado'); }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
  fs.createReadStream(pagina).pipe(res);
});
const wss = new WebSocketServer({ server, maxPayload: 2048 });

const online = p => !!p && !p.robo && !!p.ws;
const humanos = s => s.lugares.filter(p => p && !p.robo);
const dono = s => s.lugares.findIndex(online);
const limpar = n => String(n || '').replace(/\s+/g, ' ').trim().slice(0, 14) || 'Jogador';

function novoCodigo() {
  const letras = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  let c;
  do c = Array.from({ length: 4 }, () => letras[crypto.randomInt(letras.length)]).join('');
  while (salas.has(c));
  return c;
}

function enviar(ws, dados) {
  if (ws && ws.readyState === 1) ws.send(JSON.stringify(dados));
}

function visao(s, eu) {
  const j = s.jogo;
  return {
    t: 'estado', sala: s.codigo, eu, dono: dono(s), tamanho: s.tamanho, cor: s.cor, evento: s.evento,
    lugares: s.lugares.map(p => p && { nome: p.nome, robo: !!p.robo, online: p.robo || online(p) }),
    jogo: j && {
      mesa: j.mesa, centro: j.centro, vez: j.vez, vezes: j.vezes, mao: j.mao, placar: j.placar,
      paradas: j.paradas, buchudas: j.buchudas, alvo: j.alvo, reembaralhou: j.reembaralhou, monte: j.monte.length,
      fim: j.fim, vencedor: j.vencedor, obrigatoria: j.vez === eu ? j.obrigatoria : null,
      minhas: j.maos[eu],
      cabem: j.maos[eu].map(p => (!j.fim && j.vezes.includes(eu) ? j.cabe(p) : [])),
      comprar: j.podeComprar(eu),
      quantas: j.maos.map(m => m.length),
      abertas: j.fim ? j.maos : null,
    },
  };
}

function difundir(s) {
  s.lugares.forEach((p, i) => { if (online(p)) enviar(p.ws, visao(s, i)); });
  agendar(s);
}

const evento = (s, lugar, tipo) => { s.evento = { n: ++s.contador, lugar, tipo }; };

// Joga pelos robôs, por quem caiu, e bate "passo" sozinho quando não há jogada.
function agendar(s) {
  clearTimeout(s.relogio);
  const j = s.jogo;
  if (!j || j.fim || dono(s) < 0) return;
  let lugar = j.vez;
  if (j.saida) {                                    // saída da dupla: o robô deixa a pessoa escolher
    if (j.saida.some(l => online(s.lugares[l]))) return;
    lugar = j.saida.find(l => s.lugares[l].robo) ?? lugar;
  }
  const p = s.lugares[lugar];
  const travado = !j.jogadas(lugar).length && !j.monte.length;
  if (!travado && online(p)) return;
  const espera = travado ? 1300 : p.robo ? 1100 : 12000;
  s.relogio = setTimeout(() => {
    if (travado) { j.passar(lugar); evento(s, lugar, 'passou'); }
    else if (j.podeComprar(lugar)) { j.comprar(lugar); evento(s, lugar, 'comprou'); }
    else {
      const { i, ponta } = j.sugerir(lugar);
      j.jogar(lugar, i, ponta);
      evento(s, lugar, 'jogou');
    }
    difundir(s);
  }, espera * RAPIDO);
}

function sentar(ws, s, lugar, nome) {
  const p = { nome: limpar(nome), chave: crypto.randomUUID(), ws };
  s.lugares[lugar] = p;
  ws.sala = s; ws.jogador = p;
  enviar(ws, { t: 'entrou', sala: s.codigo, chave: p.chave });
  difundir(s);
}

function sair(ws) {
  const s = ws.sala, p = ws.jogador;
  ws.sala = ws.jogador = null;
  if (!s) return;
  const lugar = s.lugares.indexOf(p);
  if (lugar < 0) return;
  s.lugares[lugar] = s.jogo ? { nome: ROBOS[lugar], robo: true } : null;
  if (!humanos(s).length) { clearTimeout(s.relogio); salas.delete(s.codigo); } else difundir(s);
}

const acoes = {
  criar(ws, m) {
    if (salas.size >= 500) return enviar(ws, { t: 'erro', msg: 'O servidor está cheio. Tente mais tarde.' });
    sair(ws);
    const s = { codigo: novoCodigo(), lugares: [null, null, null, null], tamanho: 4, cor: CORES[0], paradas: [], buchudas: [], jogo: null,
      evento: null, contador: 0, vazia: 0 };
    salas.set(s.codigo, s);
    sentar(ws, s, 0, m.nome);
  },
  entrar(ws, m) {
    const s = salas.get(String(m.sala || '').toUpperCase());
    if (!s) return enviar(ws, { t: 'erro', msg: 'Essa sala não existe mais. Confira o código ou crie outra.', sumiu: true });
    if (ws.sala === s) return;
    const antigo = m.chave && s.lugares.find(p => p && p.chave === m.chave);
    if (!antigo && m.volta) return enviar(ws, { t: 'erro', msg: 'Seu lugar nessa sala foi liberado. Entre de novo.', sumiu: true });
    sair(ws);
    if (antigo) {                                   // voltou depois de cair
      const velho = antigo.ws;
      antigo.ws = ws; ws.sala = s; ws.jogador = antigo;
      if (velho && velho !== ws) { velho.sala = velho.jogador = null; enviar(velho, { t: 'outra' }); velho.close(); }
      enviar(ws, { t: 'entrou', sala: s.codigo, chave: antigo.chave });
      return difundir(s);
    }
    const lugar = s.lugares.findIndex((p, i) => i < s.tamanho && (!p || p.robo));
    if (lugar < 0) return enviar(ws, { t: 'erro', msg: 'Essa mesa já está cheia.' });
    sentar(ws, s, lugar, m.nome);
  },
  sair(ws) { sair(ws); enviar(ws, { t: 'saiu' }); },
};

// Ações de quem já está numa sala
const naSala = {
  tamanho(s, eu, m) {
    const gente = humanos(s);
    if (s.jogo || eu !== dono(s) || ![2, 3, 4].includes(m.n) || m.n < gente.length) return;
    if (s.tamanho !== m.n) { s.paradas = []; s.buchudas = []; }
    s.tamanho = m.n;
    if (s.lugares.some((p, i) => p && i >= m.n)) s.lugares = [...gente, null, null, null, null].slice(0, 4);
  },
  cor(s, eu, m) { if (eu === dono(s) && CORES.includes(m.n)) s.cor = m.n; },
  duplas(s, eu) {                                   // gira os três outros lugares: passa por todas as duplas
    if (s.jogo || eu !== dono(s) || s.tamanho !== 4) return;
    const [a, b, c, d] = s.lugares;
    s.lugares = [a, d, b, c];
    s.paradas = []; s.buchudas = [];
  },
  comecar(s, eu) {
    if (s.jogo || eu !== dono(s)) return;
    for (let i = 0; i < 4; i++) {
      if (i >= s.tamanho) s.lugares[i] = null;
      else if (!s.lugares[i]) s.lugares[i] = { nome: ROBOS[i], robo: true };
    }
    s.jogo = new Jogo(s.tamanho, s.paradas, s.buchudas);
    s.evento = null;
  },
  jogar(s, eu, m) { if (s.jogo && s.jogo.jogar(eu, m.i, m.ponta)) evento(s, eu, 'jogou'); },
  comprar(s, eu) { if (s.jogo && s.jogo.comprar(eu)) evento(s, eu, 'comprou'); },
  proxima(s) { if (s.jogo) s.jogo.proximaMao(); },
  revanche(s) { if (s.jogo && s.jogo.vencedor !== null) s.jogo = new Jogo(s.tamanho, s.paradas, s.buchudas); },
  mesa(s) {                                         // volta para a sala de espera
    if (!s.jogo || s.jogo.vencedor === null) return;
    s.jogo = null;
    s.lugares = s.lugares.map(p => (p && p.robo ? null : p));
  },
};

wss.on('connection', ws => {
  ws.vivo = true; ws.creditos = 20;
  ws.on('pong', () => { ws.vivo = true; });
  ws.on('error', () => {});
  ws.on('message', bruto => {
    if (--ws.creditos < 0) return;                  // limite simples contra spam
    let m;
    try { m = JSON.parse(bruto); } catch { return; }
    if (!m || typeof m.t !== 'string') return;
    if (Object.hasOwn(acoes, m.t)) return acoes[m.t](ws, m);
    const s = ws.sala;
    if (!s) return;
    const eu = s.lugares.indexOf(ws.jogador);
    if (m.t === 'fala' && Number.isInteger(m.n) && m.n >= 0 && m.n < FALAS) {
      return s.lugares.forEach(p => { if (online(p)) enviar(p.ws, { t: 'fala', lugar: eu, n: m.n }); });
    }
    if (Object.hasOwn(naSala, m.t)) { naSala[m.t](s, eu, m); difundir(s); }
  });
  ws.on('close', () => {
    const s = ws.sala;
    if (!s || ws.jogador.ws !== ws) return;
    ws.jogador.ws = null;
    ws.jogador.caiu = Date.now();
    difundir(s);
  });
});

setInterval(() => { for (const ws of wss.clients) ws.creditos = Math.min(20, ws.creditos + 5); }, 1000);
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.vivo) { ws.terminate(); continue; }
    ws.vivo = false; ws.ping();
  }
  const agora = Date.now();
  for (const s of salas.values()) {
    if (dono(s) < 0) {                              // ninguém conectado: a sala dura mais 30 minutos
      s.vazia = s.vazia || agora;
      if (agora - s.vazia > 30 * 60e3) { clearTimeout(s.relogio); salas.delete(s.codigo); }
      continue;
    }
    s.vazia = 0;
    if (!s.jogo) {                                  // na espera, quem caiu há 2 minutos perde o lugar
      const antes = humanos(s).length;
      s.lugares = s.lugares.map(p => (p && !p.ws && agora - p.caiu > 120e3 ? null : p));
      if (humanos(s).length !== antes) difundir(s);
    }
  }
}, 25e3);

server.listen(PORT, () => console.log(`Dominó no ar: http://localhost:${PORT}`));
