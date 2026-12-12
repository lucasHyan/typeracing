const toList = (text) => text.trim().split(/\s+/);

export const SPEED_TEST_WORDS = {
  Infantil: toList(`
    casa bola gato pato sapo rato vaca boi cavalo porco ovelha cabra galo galinha
    peixe baleia foca urso lobo tigre zebra girafa macaco coelho tartaruga cobra
    aranha formiga abelha borboleta joaninha minhoca coruja pombo arara tucano
    papagaio pinguim camelo elefante canguru gorila panda raposa esquilo cachorro
    gatinho filhote ninho pena asa bico rabo pata cavalinho passarinho peixinho
    sol lua estrela nuvem chuva vento neve mar rio lago praia areia pedra terra
    fogo flor folha planta grama mato fruta banana uva pera manga melancia morango
    laranja abacaxi coco kiwi caju goiaba ameixa cereja amora bolo doce leite
    queijo arroz sopa suco ovo milho batata cenoura tomate alface pipoca biscoito
    pudim pizza bala pirulito sorvete gelatina mingau torrada salada
    mesa cadeira cama porta janela parede teto sala quarto cozinha banheiro escada
    tapete copo prato garfo faca colher panela toalha sabonete escova pente
    caneta papel livro caderno mochila borracha tesoura cola giz quadro escola
    aula aluno aluna amigo amiga turma prova nota recreio estojo cartaz desenho
    pintura letra palavra conta
    pai tio tia menino menina filho filha primo prima vizinho vizinha neto neta
    azul verde amarelo vermelho rosa roxo preto branco cinza marrom dourado prata
    dois quatro cinco seis sete oito nove dez onze doze treze vinte cem mil
    correr pular nadar andar brincar cantar pintar desenhar contar falar ouvir
    olhar comer beber dormir acordar sorrir abrir fechar subir descer jogar chutar
    voar rolar girar bater pegar soltar lavar varrer plantar regar colar cortar
    montar guardar achar ganhar dividir ajudar cuidar
    feliz alegre bonito bonita grande pequeno alto baixo forte lento novo velho
    limpo sujo quente frio azedo macio duro claro escuro cheio vazio bom ruim legal
    gostoso cheiroso fofo calmo quieto gelado molhado seco
    dia noite tarde hoje ontem semana ano hora minuto domingo segunda quarta
    quinta sexta
    carro moto bicicleta barco navio trem foguete patinete skate
    roupa camisa blusa saia vestido sapato meia chinelo bota luva casaco pijama
    corpo olho nariz boca dente orelha cabelo barriga dedo joelho perna ombro
    pipa boneca carrinho jogo brinquedo gangorra escorrega pirata fada princesa
    rei rainha castelo bruxa mago gigante monstro fantasma tesouro mapa espada
    festa presente vela circo teatro parque jardim fazenda cidade rua bairro
    mercado feira loja padaria hospital museu quintal casinha cabana
    ponte torre trilha floresta montanha ilha deserto caverna campo estrada
    amor paz amizade sorriso beijo carinho ajuda sonho segredo surpresa piada
    risada abrigo
  `),
  Iniciante: toList(`
    trabalho cidade caminho amigo família escola casa rua bairro mercado comida
    almoço jantar café manhã tarde noite semana domingo segunda terça quarta
    quinta sexta sábado janeiro fevereiro março abril maio junho julho agosto
    setembro outubro novembro dezembro verão inverno outono primavera tempo chuva
    calor frio vento nuvem céu sol lua estrela mar praia rio montanha campo
    floresta árvore flor jardim planta fruta legume verdura pão leite arroz feijão
    carne peixe frango ovo queijo salada sopa suco água bolo doce sorvete
    chocolate pipoca ônibus carro metrô bicicleta avião trem barco estrada ponte
    viagem passeio férias hotel mala mapa cartão dinheiro preço compra venda loja
    feira padaria farmácia hospital médico enfermeira professor professora aluno
    diretor livro caderno caneta lápis papel mochila prova lição tarefa aula
    recreio quadra esporte futebol vôlei basquete corrida natação jogo time gol
    bola torcida música filme série novela notícia jornal revista rádio televisão
    celular telefone computador internet mensagem foto vídeo câmera fone tela
    teclado janela porta parede chão teto sala quarto cozinha banheiro varanda
    quintal garagem escada elevador sofá cadeira mesa cama armário gaveta espelho
    toalha sabonete roupa camisa calça sapato vestido casaco chapéu óculos relógio
    bolsa carteira chave cachorro gato pássaro cavalo vaca galinha coelho
    tartaruga borboleta abelha formiga pai mãe filho filha irmão irmã avô avó tio
    tia primo vizinho colega bebê criança jovem adulto idoso pessoa gente povo
    mundo país estado capital vila sítio fazenda praça parque igreja museu
    biblioteca cinema teatro escritório empresa fábrica oficina banco correio
    polícia bombeiro motorista cozinheiro padeiro pedreiro vendedor
    feliz triste alegre cansado calmo bravo nervoso tranquilo animado contente
    bonito feio grande pequeno alto baixo novo velho rápido devagar fácil difícil
    certo errado forte fraco quente gelado limpo sujo claro escuro cedo sempre
    nunca hoje ontem amanhã agora depois antes logo muito pouco mais menos bem
    mal talvez juntos sozinho
    começar terminar andar correr pular nadar dançar cantar falar ouvir olhar ler
    escrever estudar aprender ensinar trabalhar descansar dormir acordar comer
    beber cozinhar lavar limpar arrumar comprar vender pagar abrir fechar subir
    descer entrar sair chegar voltar ficar esperar ajudar pedir perguntar
    responder pensar lembrar esquecer saber conhecer gostar amar sorrir chorar
    brincar jogar ganhar perder viajar visitar morar mudar chamar encontrar
    procurar achar levar trazer receber mostrar contar escolher usar fazer dizer
    sentir viver crescer plantar regar cuidar proteger respeitar dividir guardar
    saúde corpo cabeça braço perna olho boca nariz orelha coração sangue dente
    cabelo pele remédio vacina exercício sono sonho ideia história palavra frase
    pergunta resposta problema solução exemplo resultado número letra cor forma
    tamanho lado meio fim começo parte grupo equipe festa presente aniversário
    convite surpresa abraço beijo amizade respeito ajuda carinho paciência
    coragem vontade alegria saudade medo raiva calma verdade mentira segredo
    promessa conselho regra direito dever bandeira lembrança desejo
  `),
  Intermediário: toList(`
    conhecimento responsabilidade desenvolvimento comunicação informação educação
    organização administração construção transformação população situação relação
    condição solução decisão atenção intenção opinião região religião tradição
    geração imaginação criatividade curiosidade sustentabilidade biodiversidade
    tecnologia tecnológico ciência científico pesquisa pesquisador experiência
    experimento laboratório hipótese análise síntese conclusão argumento evidência
    fenômeno processo procedimento estratégia planejamento objetivo desempenho
    eficiência produtividade qualidade quantidade velocidade distância temperatura
    atmosfera ecossistema ambiente ambiental preservação poluição reciclagem
    energia elétrica eletricidade combustível renovável hidrelétrica petróleo
    mineração agricultura agrícola pecuária indústria industrial comércio economia
    econômico financeiro orçamento investimento consumidor mercadoria exportação
    importação produção distribuição infraestrutura transporte rodovia ferrovia
    navegação aeroporto metrópole urbanização periferia saneamento habitação
    moradia cidadania democracia república constituição legislação eleição
    candidato governo governador prefeitura município federal estadual nacional
    internacional globalização diplomacia território fronteira geografia
    histórico civilização patrimônio arqueologia antropologia sociologia
    filosofia psicologia matemática geometria álgebra estatística probabilidade
    equação fração porcentagem proporção multiplicação divisão subtração física
    química biologia astronomia universo galáxia planeta satélite gravidade
    órbita molécula átomo partícula célula organismo bactéria genética evolução
    espécie fotossíntese respiração circulação digestão cérebro memória
    inteligência raciocínio aprendizagem linguagem literatura poesia narrativa
    personagem protagonista vocabulário gramática ortografia pontuação acentuação
    parágrafo redação dissertação interpretação compreensão enciclopédia
    dicionário publicação jornalismo reportagem entrevista documentário
    propaganda publicidade telecomunicação computação programação algoritmo
    aplicativo dispositivo plataforma servidor navegador segurança privacidade
    criptografia armazenamento processador digital virtual automação robótica
    artificial acessibilidade inclusão diversidade igualdade solidariedade
    cooperação colaboração participação comunidade sociedade cultura tradicional
    celebração manifestação expressão emoção sentimento gratidão generosidade
    honestidade lealdade persistência disciplina dedicação motivação inspiração
    superação conquista realização oportunidade possibilidade necessidade
    dificuldade facilidade capacidade habilidade competência profissão
    profissional engenheiro arquiteto advogado jornalista cientista enfermeiro
    farmacêutico veterinário coordenador secretário empresário empreendedor
    trabalhador funcionário voluntário estudante universitário universidade
    faculdade graduação formatura currículo contratação salário benefício
    aposentadoria diagnóstico tratamento medicamento prevenção higiene
    alimentação nutrição vitamina proteína atividade movimento equilíbrio
    coordenação flexibilidade resistência campeonato competição olimpíada atleta
    treinador árbitro estádio arquibancada espetáculo apresentação orquestra
    instrumento melodia harmonia composição escultura fotografia arquitetura
    monumento catedral paisagem horizonte planície planalto cordilheira
    arquipélago península litoral oceano correnteza cachoeira tempestade
    relâmpago trovão furacão terremoto enchente estiagem previsão meteorologia
    termômetro calendário cronômetro comemoração inauguração exposição
    biblioteca convivência vizinhança ferramenta máquina mecânico eletrônico
    automóvel caminhão bicicleta helicóptero embarcação submarino astronauta
    exploração descoberta invenção inventor patente explicação demonstração
    observação classificação comparação avaliação recuperação reconhecimento
    agradecimento esclarecimento entendimento pensamento comportamento
    crescimento nascimento sofrimento acontecimento movimentação regulamento
    instrução orientação negociação contribuição reclamação
    sugestão discussão impressão confusão ilusão televisão transmissão
    permissão missão excursão expansão dimensão tensão pressão
    estação lição canção coração função ação nação porção atração ilustração
    concentração preocupação alimentício hábito hábitos característica
    específico econômica lógica prática técnica crítica música médico público
    político último próximo rápido válido sólido líquido térmico químico
    mágico trágico pacífico atlântico tropical equatorial continental
  `),
};
