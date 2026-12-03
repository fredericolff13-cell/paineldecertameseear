# Atualizador do Painel de Certames EEAR

Atualiza o painel https://paineldecertameseear.vercel.app a partir do Compras.gov.br, sem depender de uma pessoa específica. Basta ter **login no Compras.gov.br (perfil Governo, UASG 120064)** e o **favorito "Atualizar certames"** no Chrome.

O que ele faz:

1. Busca na Área de Trabalho todos os certames do ano (pregões, dispensas, inexigibilidades, credenciamentos e concorrências; ETPs e gestão de riscos ficam de fora) e atualiza a situação de cada um.
2. Completa objeto, data de abertura e número de itens dos certames novos ou que mudaram de situação (tela de seleção de fornecedores e resumo da contratação na Divulgação de Compras).
3. Atende a **fila de pedidos** do painel ("Organizar biblioteca"): abre cada item pedido, lista os fornecedores na ordem de classificação, com valor, situação, marca/modelo e anexos enviados, e marca o pedido como "Pronto".
4. Publica o painel no GitHub; a Vercel atualiza o site sozinha em cerca de 1 minuto.

O atualizador só conduz as telas do Compras com o login de quem clicou. Ele não guarda nem envia senha ou credencial do Compras.

## Uso (cada atualização)

1. Entre no Compras.gov.br (perfil Governo) e fique na Área de Trabalho.
2. Clique no favorito **Atualizar certames**. No quadro azul, escolha:
   - **Atualizar certames**: situação, objeto e certames novos. Leva poucos minutos; use no dia a dia.
   - **Organizar bibliotecas**: atende a fila de pedidos do site e copia os documentos de cada item para o painel. Leva alguns minutos por item; o quadro mostra quantos pedidos estão aguardando.
3. Não feche a aba nem a janela do Compras que abrir; acompanhe o quadro azul. Cada item mostra quanto tempo levou em cada etapa.

## Instalação (uma vez por computador)

1. Abra `instalar_favorito.html` desta pasta no Chrome e arraste o botão **Atualizar certames** para a barra de favoritos (ou siga o "jeito 2").
2. No primeiro uso, o favorito pede o **token do GitHub**. Cole o token recebido do responsável pelo painel. Ele fica guardado só neste navegador.
3. Se o Chrome bloquear o pop-up, escolha "Sempre permitir" para o Compras.gov.br e clique no favorito de novo.

## Token do GitHub (responsável pelo painel)

1. Abra https://github.com/settings/personal-access-tokens/new com uma conta que tenha acesso de escrita a este repositório.
2. Nome: `Painel de Certames EEAR`. Validade: a maior permitida (anote a data para renovar).
3. **Repository access → Only select repositories →** `paineldecertameseear`.
4. **Permissions → Repository permissions → Contents: Read and write.** Nenhuma outra permissão é necessária.
5. Gere e entregue o token (começa com `github_pat_`) a quem vai atualizar o painel.

Quando alguém deixar a função, revogue o token e gere outro. Se o token vencer, o favorito avisa e pede um novo.

## Fila de pedidos

- O botão "Organizar biblioteca" do site grava o pedido no Vercel Blob (`pedidos-certames-eear`) pela função `api/pedidos.js`.
- O resultado de cada pedido fica no `index.html`, em `atendidos` (`Pronto`, `Erro` ou `Removido`). Pedido indevido ou de teste: marque `{"status": "Removido"}` para ocultá-lo.
- Grupos (ex.: "G2") ainda não são lidos automaticamente; peça os itens do grupo pelo número.

## Arquivos

| Arquivo | Para que serve |
|---|---|
| `../index.html` | O painel publicado, com os dados embutidos em `<script id="dados">`. |
| `../api/pedidos.js` | Função da Vercel que grava e lista os pedidos. |
| `atualizador.js` | O programa que lê o Compras e publica. |
| `favorito.txt` / `instalar_favorito.html` | O código do favorito e a página para instalá-lo. |

O `.vercelignore` faz a Vercel publicar só o painel e a função; esta pasta fica fora do site.

## Problemas comuns

- **"Abra a Área de Trabalho do Compras.gov.br"**: o favorito precisa ser clicado na Área de Trabalho, já logado.
- **"a busca trouxe só N certames"**: a busca não terminou (sessão lenta ou expirada). Nada é publicado; entre de novo e repita.
- **"GitHub respondeu 401"**: token inválido ou vencido; o favorito pede um novo na próxima vez.
- **"GitHub respondeu 403/404"**: o token não tem acesso a este repositório ou não tem Contents: Read and write.
- **Item "não abriu"**: o item não existe ou o certame ainda não tem propostas visíveis; o pedido fica com a observação no painel.
