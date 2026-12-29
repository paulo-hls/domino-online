# Dominó de Calçada

Dominó online para 2, 3 ou 4 pessoas. Lugar vazio vira robô.

## Colocar no ar (Render, plano grátis)

1. Crie um repositório no GitHub e envie os arquivos desta pasta (Add file > Upload files).
2. No Render: New > Web Service > conecte o repositório.
3. Build Command: `npm install`. Start Command: `npm start`. Plano: Free.
4. Abra o endereço que o Render gerar, crie uma mesa e mande o link.

## Rodar no computador

Com o Node 18 ou mais novo: `npm install`, `npm start` e abra http://localhost:3000

## Regras

- 7 pedras para cada um. Com 4 pessoas, duplas de frente; com 2 ou 3, cada um por si e compra do monte.
- A primeira mão sai com a maior carroça. Depois, sai quem ganhou a mão anterior.
- Batida simples 1, carroça 2, lá e lô 3, cruzada 4.
- Jogo fechado: ganha 1 ponto quem tem menos pontos na mão (na dupla, soma dos dois). Empate não pontua.
- A partida vai até 3, 6 ou 10 pontos.

Os valores ficam em `PONTOS`, no começo de `jogo.js`.

## Arquivos

- `server.js`: salas, conexões e robôs
- `jogo.js`: regras
- `index.html`: a tela do jogo

As salas ficam na memória: se o servidor reiniciar, as partidas em andamento somem.
