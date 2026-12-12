# TypeRacing

Plataforma web multiplayer de jogos de digitação para sala de aula. O professor cria uma sala, os alunos entram por código ou link e todos digitam juntos em tempo real, sem cadastro e sem instalar nada.

**Aplicação em produção:** <https://typeracing-two.vercel.app>

## Funcionalidades

### Salas multiplayer

- Salas privadas com código e link direto de entrada (até 15 jogadores).
- Contagem regressiva sincronizada de 3 segundos antes da largada.
- Quando o primeiro jogador termina, os demais têm 20 segundos para concluir; o dono da sala pode adicionar +10 segundos.
- Pódio animado, ranking com PPM e precisão, teclas mais erradas e exportação dos resultados em CSV.
- Reconexão automática: ao recarregar a página ou perder o Wi-Fi, o aluno volta para a mesma sala.
- Moderação: o dono pode expulsar jogadores e trancar a entrada da sala.
- Reações com emojis ao vivo na espera, na corrida e no pódio.

### Modos de jogo

- **Corrida Clássica:** todos digitam o mesmo texto e disputam a chegada.
- **Frase Coletiva:** a turma monta uma frase em turnos (uma palavra por aluno) e depois corre com ela.
- **Modo em Equipe:** Time Laranja contra Time Azul; o carro de cada time anda pela média do progresso dos seus jogadores.
- **Batalha contra o Chefão:** modo cooperativo em que a turma derrota uma Slime digitando palavras em até 60 segundos; a vida do chefão cresce conforme o número de alunos e o final mostra o dano de cada um.

### Recursos para o professor

- **Modo Projetor:** tela cheia com a pista, o ranking e o cronômetro em destaque para a TV ou o projetor.
- **Cinco níveis de dificuldade:** Infantil (sem acentos), Iniciante, Intermediário, Programador (trechos de código) e Customizado (texto colado pelo professor).
- **Carro Fantasma:** um corredor marcapasso com velocidade configurável em PPM.

### Treino individual (tela inicial)

- **Teste de Velocidade:** palavras aleatórias por 15, 30 ou 60 segundos, em três níveis, com PPM, precisão e recorde pessoal salvo no navegador.
- **Treino Guiado:** lições de posição das mãos (Lição 1: F e J; Lição 2: D e K), com 6 sequências progressivas, score de 0 a 1000, estrelas e recorde por lição.

### Acessibilidade e conforto

- Tema claro e escuro.
- Opção de texto grande na área de digitação.
- Bloqueio do tradutor automático do navegador e de colar texto durante a digitação.

## Tecnologias

- **Frontend:** React, Vite e Tailwind CSS
- **Backend:** Node.js, Express e Socket.IO (servidor autoritativo com salas em memória)
- **Hospedagem:** Vercel (frontend) e Render (backend)

## Como executar localmente

Requer Node.js 20.19+ (ou 22.12+) e npm.

Em um terminal, inicie o servidor (porta 4000):

```bash
cd server
npm install
npm run dev
```

Em outro terminal, inicie o frontend:

```bash
cd client
npm install
npm run dev
```

### Variáveis de ambiente (opcionais)

| Variável | Onde | Para que serve |
| :--- | :--- | :--- |
| `VITE_SOCKET_URL` | client | Endereço do servidor Socket.IO |
| `PORT` | server | Porta do servidor |
| `CLIENT_ORIGIN` | server | Origem permitida pelo CORS |
| `TRUST_PROXY` | server | Usar o IP real quando estiver atrás de um proxy (ex.: Render) |
| `LOAD_TEST_TOKEN` | server | Libera o script de teste de carga (`npm run load-test`) |
