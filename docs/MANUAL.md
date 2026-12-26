# Manual do Fronteiras por Hex

Fronteiras coloridas, destaque ao passar o mouse, card com imagem, tabelas de hexcrawl e elenco de criaturas em qualquer cena com grade hexagonal. Serve para qualquer sistema de jogo. Foundry 13 ou superior (testado no 14.371, com PF2e 8.7.2 e D&D 5e 5.3.3).

## Preparar o mapa
1. Na configuração da cena, aba **Grid**, escolha um tipo hexagonal e o tamanho do hex. O mapa não precisa ter hexes desenhados.
2. Decida o tamanho **antes** de pintar: se mudar depois, as fronteiras saem do lugar.

## Usar
Nos controles de Token:
1. **Editor de fronteiras** (ícone de rolo de pintura): abre o editor e, na primeira vez, liga as fronteiras na cena.
2. **Nova região:** nome, cor e informações. Nasce oculta aos jogadores; o olho na lista libera.
3. **Pintar:** clique no nome da região no editor, segure o botão esquerdo e arraste no mapa. O topo do editor diz o que o clique está fazendo. O pincel pinta 1, 7 ou 19 hexes. **Desfazer** volta até 20 traços.
4. **Editar detalhes do hex:** clique num hex pintado para escolher ícones, escrever o texto dos jogadores e revelar.
5. **Campos do painel:** até 6, diferentes em cada cena. Um campo com "Terreno" no nome ganha ícone.
6. **Exportar / Importar:** leva regiões, hexes e textos em um arquivo. O mapa, os pins e os diários não vão junto. O elenco também não vai. Das imagens e tabelas próprias vai só a referência: em outro mundo, copie as imagens e escolha as tabelas de novo.

Com o editor aberto, o clique esquerdo no mapa pinta em vez de mover tokens. Feche o editor para jogar.

## Card e imagem
- **Passar o mouse** mostra o card rápido. **Clicar no hex** (ferramenta de seleção, sem ficha ou pin embaixo) fixa o card; X, Esc ou outro clique no mesmo hex fecha.
- A imagem fica em **Editar região** (lápis) e vale para todos os hexes dela. Em **Editar detalhes do hex**, um hex pode ter a sua.
- No card fixo, clicar na imagem amplia. O mestre tem **Mostrar imagem**, que abre na tela de todos.

## Tabelas de hexcrawl
O módulo traz 30 tabelas prontas, com 12 resultados cada, em textos originais e sem regra de nenhum sistema. Terrenos: floresta, planície, colinas, montanha, pântano, rio e lago.

1. No editor, clique no lápis da região e escolha **Terreno das tabelas**. Um hex pode ter outro terreno em **Editar detalhes do hex**.
2. No card fixo aparecem **Encontro**, **Perigo**, **Achado**, **Rastro** e **Clima**. **Mais** abre Viagem, Acampamento, Viajantes, Rumores e Complicação.
3. O resultado aparece só ao mestre: a cena e, na faixa **Só para o mestre**, a saída, a dificuldade ou a verdade por trás. **Enviar ao chat** e **Mostrar na tela de todos** levam apenas a cena.
4. Para mudar um texto, importe a tabela do compêndio **Hexcrawl: tabelas por terreno** para o mundo, edite e use a sua no lugar.

### Tabelas próprias
- No formulário, abra **Usar tabelas próprias** e escolha uma por tipo, ou arraste da barra lateral ou de um compêndio até o campo. "Automática" usa a do terreno.
- Atalho: solte a tabela no nome da região, na lista do editor. Ela vira a de Encontro; uma tabela da biblioteca vai para o tipo dela.
- **Colar uma lista** cria a tabela de encontros, uma linha por resultado, oculta aos jogadores. Com faixas seguidas a partir do 1 em todas as linhas (`1-3: Lobos`, `4: Urso`), elas viram o dado. Sem isso, cada linha tem a mesma chance. `[[1d4]] lobos` sorteia a quantidade.
- Um bloco secreto do Foundry dentro do resultado vira nota do mestre.
- É um vínculo: editar a tabela muda os próximos sorteios. Em tabela sem reposição, o resultado só é gasto quando vai ao chat ou à tela.

## Elenco
As tabelas citam papéis ("predadores em bando"), e você diz quem faz cada um no seu sistema.

1. No editor, abra **Elenco**. Escolha a fase da campanha e o terreno.
2. Arraste criaturas da barra lateral ou de um compêndio até um papel. Com várias, o módulo sorteia uma.
3. Papel vazio num terreno usa o de **Todos os terrenos**. Vazio nos dois, sai só o texto.
4. Quando o grupo crescer, abra a próxima fase e clique em **Usar esta fase nos sorteios**.

No resultado, o mestre vê o nome da criatura, abre a ficha ou troca por outra. O jogador recebe só o papel. O elenco vale para o mundo todo e guarda apenas o vínculo com a ficha. A quantidade do texto é sugestão: o equilíbrio do combate é com você.

Nas suas tabelas, escreva `@Papel[bando]{lobos}` para usar o elenco. Papéis: `bando`, `fera`, `saqueadores`, `povo`, `morto`, `magica`, `praga`, `ameaca`.

## O que o jogador vê
- **Com World Explorer na cena:** só os hexes explorados. O olho das regiões não vale.
- **Sem ele:** só as regiões liberadas pelo olho.
- **Imagem:** a da região junto com ela; a própria de um hex, só depois de revelado.
- **Ícones, texto e pins de um hex:** só depois de revelado. Sem texto próprio, aparece o começo da página do pin, mesmo com o diário fechado. Blocos secretos nunca aparecem.
- Isso esconde na tela, mas não protege contra quem inspeciona os dados pelo navegador. Não escreva aqui um segredo que não possa vazar.

## Limites
- Só grade hexagonal; a borda segue os hexes.
- Dois mestres pintando a mesma cena ao mesmo tempo: vale o último que gravar.
- Numa cena que já use o módulo `fronteiras-stolen-lands`, este não atua, para não desenhar em dobro.
