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
- A primeira mão sai com a maior carroça. Depois, sai a dupla que ganhou a mão anterior: qualquer um dos dois pode começar, e a vez segue em sentido horário a partir de quem jogou. Sem duplas, sai quem ganhou.
- Se alguém receber 5 bombas (carroças) ou mais, embaralha de novo e sai a bomba de 6/6. Com 2 ou 3 pessoas, se ela ficar no monte, sai a maior bomba.
- Batida simples 1, bomba 2, lailô 3, rajada (bomba cruzada, nas duas pontas) 4.
- Jogo fechado: ganha 1 ponto o lado da pessoa com menos pontos na mão. A contagem é individual. Empate entre lados diferentes não pontua.
- A parada vai até 5 pontos. Quem ganha soma 1 no placar de paradas, que zera se mudarem as duplas ou o número de jogadores.
- Buchuda: ganhar a parada sem o adversário fazer ponto (5x0) também soma 1 no contador de buchudas.

Os valores ficam em `PONTOS` e `ALVO`, no começo de `jogo.js`.

## Arquivos

- `server.js`: salas, conexões e robôs
- `jogo.js`: regras
- `index.html`: a tela do jogo

As salas ficam na memória: se o servidor reiniciar, as partidas em andamento somem.
