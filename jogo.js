// Regras do dominó. Não sabe nada de rede: só recebe jogadas e atualiza o estado.
const crypto = require('crypto');

const ALVO = 5;                     // pontos para ganhar uma parada
const PONTOS = { simples: 1, carroca: 2, laelo: 3, cruzada: 4, fechado: 1 };
const soma = mao => mao.reduce((s, [a, b]) => s + a + b, 0);

function embaralhar(v) {
  for (let i = v.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [v[i], v[j]] = [v[j], v[i]];
  }
  return v;
}

class Jogo {
  // `paradas` e `buchudas` são contagens por lado; a sala passa as mesmas listas na revanche.
  constructor(n, paradas = [], buchudas = []) {
    this.n = n;                     // 2, 3 ou 4 lugares
    this.alvo = ALVO;
    this.placar = Array(n === 4 ? 2 : n).fill(0);
    this.paradas = paradas;
    this.buchudas = buchudas;       // paradas ganhas sem o adversário pontuar
    this.placar.forEach((_, l) => { paradas[l] = paradas[l] || 0; buchudas[l] = buchudas[l] || 0; });
    this.mao = 0;
    this.vencedor = null;           // lado que ganhou a parada
    this.novaMao(null);
  }

  // Com 4 jogadores são duplas (0 e 2 contra 1 e 3); senão, cada um por si.
  lado(lugar) { return this.n === 4 ? lugar % 2 : lugar; }

  distribuir() {
    const pedras = [];
    for (let a = 0; a <= 6; a++) for (let b = a; b <= 6; b++) pedras.push([a, b]);
    embaralhar(pedras);
    this.maos = Array.from({ length: this.n }, () => pedras.splice(0, 7));
    this.monte = pedras;
  }

  novaMao(quemSai, duplaSai = false) {
    this.distribuir();
    // Alguém com 5 bombas ou mais: embaralha de novo e quem sai é a bomba de 6.
    this.reembaralhou = null;
    for (let l; (l = this.maos.findIndex(m => m.filter(([a, b]) => a === b).length >= 5)) >= 0;) {
      this.reembaralhou = l;
      quemSai = null;
      this.distribuir();
    }
    this.mesa = [];                 // pedras já viradas: [ponta esquerda, ponta direita]
    this.centro = 0;                // índice da primeira pedra jogada
    this.fim = null;
    this.passes = 0;
    this.mao++;
    this.obrigatoria = null;
    this.saida = null;              // dupla que pode sair: quem jogar primeiro começa
    if (quemSai === null) {
      // Primeira mão: sai a maior carroça (ou, sem carroça na mesa, a maior pedra).
      const peso = ([a, b]) => (a === b ? 1000 : 0) + (a + b) * 10 + b;
      let melhor = -1;
      this.maos.forEach((m, lugar) => m.forEach(p => {
        if (peso(p) > melhor) { melhor = peso(p); this.vez = lugar; this.obrigatoria = p; }
      }));
    } else this.vez = quemSai;
    if (quemSai !== null && duplaSai && this.n === 4) this.saida = [quemSai, (quemSai + 2) % 4];
    this.saiu = this.vez;
  }

  // Lugares que podem agir agora: um só, ou os dois da dupla na saída.
  get vezes() { return this.saida || [this.vez]; }

  get pontas() {
    return this.mesa.length ? [this.mesa[0][0], this.mesa[this.mesa.length - 1][1]] : null;
  }

  // Pontas onde a pedra cabe: 'e' (esquerda) e/ou 'd' (direita)
  cabe([a, b]) {
    if (!this.mesa.length) {
      const o = this.obrigatoria;
      return !o || (o[0] === a && o[1] === b) ? ['d'] : [];
    }
    const [e, d] = this.pontas, r = [];
    if (a === e || b === e) r.push('e');
    if (a === d || b === d) r.push('d');
    return r;
  }

  jogadas(lugar) {
    return this.maos[lugar].flatMap((p, i) => this.cabe(p).map(ponta => ({ i, ponta })));
  }

  podeComprar(lugar) {
    return !this.fim && lugar === this.vez && this.monte.length > 0 && !this.jogadas(lugar).length;
  }

  jogar(lugar, i, ponta) {
    if (this.fim || !this.vezes.includes(lugar)) return false;
    const mao = this.maos[lugar];
    if (!Number.isInteger(i) || !mao[i] || !this.cabe(mao[i]).includes(ponta)) return false;
    const [a, b] = mao[i], pontas = this.pontas;
    mao.splice(i, 1);
    if (this.saida) { this.vez = this.saiu = lugar; this.saida = null; }
    if (!pontas) this.mesa.push([a, b]);
    else if (ponta === 'd') this.mesa.push(a === pontas[1] ? [a, b] : [b, a]);
    else { this.mesa.unshift(b === pontas[0] ? [a, b] : [b, a]); this.centro++; }
    this.obrigatoria = null;
    this.passes = 0;

    if (!mao.length) {
      const [e, d] = pontas;
      let tipo = 'simples';
      if (a === b) tipo = e === d ? 'cruzada' : 'carroca';
      else if (e !== d && (a === e || a === d) && (b === e || b === d)) tipo = 'laelo';
      this.encerrar(tipo, lugar, [a, b]);
    } else this.vez = (this.vez + 1) % this.n;
    return true;
  }

  comprar(lugar) {
    if (!this.podeComprar(lugar)) return false;
    this.maos[lugar].push(this.monte.pop());
    return true;
  }

  passar(lugar) {
    if (this.fim || lugar !== this.vez || this.monte.length || this.jogadas(lugar).length) return false;
    this.vez = (this.vez + 1) % this.n;
    if (++this.passes >= this.n) this.fechar();
    return true;
  }

  // Jogo fechado: a contagem é individual. Ganha o lado de quem tem menos pontos na mão.
  // Se o menor valor se repete em lados diferentes, ninguém pontua.
  fechar() {
    const total = this.maos.map(soma), menor = Math.min(...total);
    const lugares = total.flatMap((t, l) => (t === menor ? [l] : []));
    if (new Set(lugares.map(l => this.lado(l))).size > 1) {
      this.fim = { tipo: 'empate', lugar: null, lado: null, pontos: 0, pedra: null };
    } else this.encerrar('fechado', lugares[0]);
  }

  encerrar(tipo, lugar, pedra = null) {
    const lado = this.lado(lugar), pontos = PONTOS[tipo];
    this.placar[lado] += pontos;
    this.fim = { tipo, lugar, lado, pontos, pedra };
    if (this.placar[lado] < this.alvo) return;
    this.vencedor = lado;
    this.paradas[lado]++;
    this.fim.buchuda = this.placar.every((p, l) => l === lado || p === 0);
    if (this.fim.buchuda) this.buchudas[lado]++;
  }

  proximaMao() {
    if (!this.fim || this.vencedor !== null) return false;
    if (this.fim.lugar === null) this.novaMao(this.saiu);
    else this.novaMao(this.fim.lugar, true);
    return true;
  }

  // Robô simples: solta carroça e pedra pesada, e prefere pontas que ainda consegue jogar.
  sugerir(lugar) {
    const mao = this.maos[lugar];
    let melhor = null, nota = -1;
    for (const j of this.jogadas(lugar)) {
      const [a, b] = mao[j.i];
      let abre = [a, b];
      if (this.mesa.length) {
        const [e, d] = this.pontas, casa = j.ponta === 'e' ? e : d;
        abre = [a === casa ? b : a, j.ponta === 'e' ? d : e];
      }
      const segue = mao.filter((p, k) => k !== j.i && (abre.includes(p[0]) || abre.includes(p[1]))).length;
      const v = a + b + (a === b ? 6 : 0) + segue * 3;
      if (v > nota) { nota = v; melhor = j; }
    }
    return melhor;
  }
}

module.exports = { Jogo, soma };
