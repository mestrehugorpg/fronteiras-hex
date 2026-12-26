![Fronteiras por Hex](docs/imagens/capa.svg)

# Fronteiras por Hex

Módulo para Foundry VTT que transforma qualquer cena com grade hexagonal em um mapa de regiões: fronteiras coloridas, informações ao passar o mouse, tabelas de hexcrawl e monstros do seu próprio sistema.

**Funciona com qualquer sistema de RPG.** A interface e as tabelas estão em português do Brasil.

*English: paint regions on any hex-grid scene, with info cards, 30 hexcrawl tables and a creature cast taken from your own game system. Interface and tables are in Brazilian Portuguese only.*

## Veja funcionando

![Demonstração: escolher o terreno da região, montar o elenco, sortear encontros, mostrar a cena aos jogadores e trocar a fase da campanha](docs/imagens/demonstracao.gif)

*Mapa e nomes criados só para esta demonstração; não vêm com o módulo.*

## O que ele faz

- **Regiões pintadas à mão:** escolha uma cor e pinte os hexes. As fronteiras se desenham sozinhas.
- **Card por hex:** passe o mouse para ver, clique para fixar. Aceita imagem, ícones, texto e até 6 campos seus.
- **30 tabelas de hexcrawl:** 360 resultados originais, por terreno: encontro, perigo, achado, rastro, clima, viagem, acampamento, viajantes, rumores e complicação.
- **Elenco:** as tabelas falam em papéis, como "predador em bando", e você arrasta as criaturas do seu sistema para cada um, por terreno e fase da campanha.
- **Segredo do mestre:** a nota e o monstro sorteado aparecem só para o mestre. A mesa recebe apenas a cena.
- **Suas tabelas também servem:** arraste as que já existem no mundo ou cole uma lista.

| Card fixo | Resultado do sorteio |
| --- | --- |
| ![Card de uma região com os botões de sorteio](docs/imagens/card.png) | ![Resultado de perigo com a nota só para o mestre](docs/imagens/resultado.png) |

| Editor | Elenco |
| --- | --- |
| ![Editor com a lista de regiões e o pincel](docs/imagens/editor.png) | ![Elenco com criaturas em cada papel](docs/imagens/elenco.png) |

## Instalar

No Foundry, abra **Módulos complementares** (Add-on Modules), clique em **Instalar módulo**, cole este endereço no campo **URL do manifesto** e confirme:

```
https://github.com/mestrehugorpg/fronteiras-hex/releases/latest/download/module.json
```

Depois, entre no mundo e ative **Fronteiras por Hex** em **Gerenciar módulos**.

**Instalação manual:** baixe `fronteiras-hex.zip` na [página de versões](https://github.com/mestrehugorpg/fronteiras-hex/releases/latest), extraia em `Data/modules/fronteiras-hex` e reinicie o Foundry.

## Começar em 5 passos

1. Na configuração da cena, aba **Grid**, escolha um tipo hexagonal e o tamanho do hex. O mapa não precisa ter hexes desenhados.
2. Nos controles de Token, abra o **Editor de fronteiras** (rolo de pintura).
3. Crie uma **Nova região**, clique no nome dela e pinte arrastando com o botão esquerdo.
4. No lápis da região, escolha o **Terreno das tabelas**. Em **Elenco**, arraste criaturas para os papéis.
5. Feche o editor, clique num hex e sorteie.

A região nasce oculta aos jogadores. O olho na lista do editor libera.

O passo a passo completo está no [manual](docs/MANUAL.md).

## Compatibilidade

| | Situação |
| --- | --- |
| Foundry 14 | Testado no 14.371 |
| Foundry 13 | Deve funcionar, ainda não testado |
| Pathfinder 2e 8.7.2 | Testado |
| D&D 5e 5.3.3 | Testado |
| Outros sistemas | O módulo não usa regra de nenhum sistema |

Só grade hexagonal. Integra-se ao World Explorer, se estiver ativo na cena, mas não depende dele.

> O módulo esconde informações na tela, mas não protege contra quem inspeciona os dados pelo navegador. Não escreva nele um segredo que não possa vazar.

## Problemas e sugestões

Abra uma [issue](https://github.com/mestrehugorpg/fronteiras-hex/issues) com a versão do Foundry, o sistema, o que você clicou e a mensagem em vermelho do console (F12). Confira antes se o print não mostra dados pessoais.

## Para quem desenvolve

O módulo é JavaScript puro, sem etapa de compilação.

```
FOUNDRY_APP="/caminho/do/foundry/resources/app" node testes/unidade.mjs
```

Sem `FOUNDRY_APP`, os testes de grade são pulados, porque usam o código do próprio Foundry. É assim que eles rodam no GitHub.

Os textos das tabelas ficam em `biblioteca/*.txt`, uma linha por resultado (`cena | nota do mestre`). Para conferir os textos e gerar o compêndio, também é preciso apontar para uma instalação do Foundry:

```
FOUNDRY_APP="/caminho/do/foundry/resources/app" node ferramentas/compendio.mjs
```

Para lançar uma versão, veja [docs/PUBLICAR.md](docs/PUBLICAR.md).

## Licença e créditos

Por **Calangos e Catacumbas**. Código e textos sob a [licença MIT](LICENSE).

As tabelas são originais. O módulo não inclui mapas, monstros nem textos de livros. Projeto independente, sem vínculo com a Foundry Gaming ou com editoras de RPG; nomes de produtos pertencem aos seus donos.
