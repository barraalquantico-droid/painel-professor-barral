/* Dados padrão do Painel de Correção — Professor Barral */
'use strict';

const PADRAO = {
  frases: [
    'Quem aprende a escrever bem aprende a pensar com força.',
    'Sua ideia merece frases à altura dela.',
    'Cada parágrafo bem construído é um degrau para o seu texto subir.',
    'Escrever é transformar pensamento em presença.',
    'Uma boa redação não nasce pronta: ela cresce a cada reescrita.',
    'Palavra por palavra, você constrói a sua voz.',
    'Seu texto fica forte quando cada frase sabe para onde vai.',
    'Reescrever não é corrigir fracasso; é lapidar potência.',
    'A clareza é a elegância de quem domina as próprias ideias.',
    'Não entregue apenas linhas: entregue pensamento.',
    'Toda grande história começou com uma primeira frase corajosa.',
    'Quem revisa o próprio texto aprende a enxergar mais longe.',
    'Seu caderno é o laboratório; suas palavras são as descobertas.',
    'Um ponto final no lugar certo vale mais que dez palavras sobrando.',
    'Escrever bem é escolher, e cada escolha mostra quem você é.',
    'O rascunho é o mapa; a reescrita é a viagem.',
    'Suas palavras podem abrir portas que nenhuma chave abre.',
    'Frase clara, ideia viva: o leitor agradece.',
    'Cada erro corrigido é um passo que ninguém tira de você.',
    'Pensar antes de escrever é dar ao texto um caminho seguro.',
    'Um bom texto não grita: ele convence com calma e firmeza.',
    'Quem lê muito escreve com mais cores.',
    'Escrever é treino: hoje melhor que ontem, amanhã melhor que hoje.',
    'Toda vírgula bem colocada dá fôlego ao seu leitor.',
    'O capricho na letra é o primeiro abraço que o texto dá no leitor.',
    'A sua voz no papel vale tanto quanto a sua voz em sala.',
    'Ideias organizadas viram textos que ninguém esquece.',
    'Quem acredita no próprio texto tem coragem de melhorá-lo.',
    'O começo prende, o meio desenvolve, o final marca.',
    'Ler o próprio texto em voz alta é ouvir onde ele precisa crescer.',
    'Escrever é como construir uma ponte: cada frase precisa sustentar a próxima.',
    'Grandes escritores também apagaram, riscaram e recomeçaram.',
    'A palavra certa no lugar certo transforma uma frase comum em uma frase inesquecível.',
    'Seu texto é a prova de que você tem algo importante a dizer.'
  ],
  rubrica: [
    { id: 'tema', nome: 'Tema e proposta', desc: 'Respondi ao que foi pedido e segui o gênero.' },
    { id: 'org', nome: 'Organização das ideias', desc: 'Minhas ideias têm começo, meio e fim.' },
    { id: 'par', nome: 'Parágrafos e sequência do texto', desc: 'Separei os parágrafos e liguei bem uma parte à outra.' },
    { id: 'frases', nome: 'Frases, pontuação e clareza', desc: 'Minhas frases são claras e bem pontuadas.' },
    { id: 'vocab', nome: 'Vocabulário e escolha das palavras', desc: 'Escolhi palavras variadas e precisas.' },
    { id: 'orto', nome: 'Ortografia e acentuação', desc: 'Escrevi as palavras corretamente, com acentos.' },
    { id: 'capricho', nome: 'Capricho e apresentação', desc: 'Minha letra está legível e a folha organizada.' }
  ],
  escala: ['Ainda não', 'Em desenvolvimento', 'Bom', 'Muito bom'],
  generos: [
    'Mini-conto fantástico', 'Fábula moderna', 'Crônica divertida', 'Diário de um objeto',
    'Carta impossível', 'Anúncio de invenção absurda', 'Notícia do bairro imaginário',
    'Resenha-relâmpago', 'Parágrafo narrativo', 'Parágrafo de opinião', 'Texto de opinião'
  ],
  // Critério 1 adaptado por gênero (o restante da rubrica permanece)
  temaPorGenero: {
    'Mini-conto fantástico': 'Criei um elemento mágico e uma história curta com conflito e desfecho.',
    'Fábula moderna': 'Usei personagens que ensinam algo e deixei a moral clara.',
    'Crônica divertida': 'Contei um fato do dia a dia com humor e olhar pessoal.',
    'Diário de um objeto': 'Escrevi como o objeto, com datas e sentimentos dele.',
    'Carta impossível': 'Usei saudação, corpo da carta, despedida e um destinatário inusitado.',
    'Anúncio de invenção absurda': 'Apresentei a invenção, suas vantagens e convenci o leitor.',
    'Notícia do bairro imaginário': 'Respondi o quê, quem, quando, onde, como e por quê.',
    'Resenha-relâmpago': 'Resumi a obra e dei minha opinião com um motivo.',
    'Parágrafo narrativo': 'Narrei um acontecimento com personagem, lugar e ação.',
    'Parágrafo de opinião': 'Dei minha opinião e justifiquei com pelo menos um argumento.',
    'Texto de opinião': 'Apresentei minha opinião, argumentos e uma conclusão.'
  },
  comentarios: [
    'Ótimo começo! Ele desperta a curiosidade do leitor.',
    'Aqui falta um ponto final. Releia a frase em voz alta.',
    'Atenção à acentuação desta palavra.',
    'Comece um novo parágrafo aqui: a ideia mudou.',
    'Frase muito longa. Divida em duas para ficar mais clara.',
    'Evite repetir esta palavra. Que tal um sinônimo?',
    'Use letra maiúscula no início da frase e em nomes próprios.',
    'Explique melhor esta ideia: o leitor quer saber mais.',
    'Excelente escolha de palavra!',
    'Cuidado com a ortografia desta palavra. Confira no dicionário.',
    'Faltou ligar esta parte à anterior. Use "depois", "então", "porém"...',
    'Que final criativo! Ele fecha bem a história.',
    'Use travessão para marcar a fala da personagem.',
    'Capriche na letra neste trecho: ficou difícil de ler.'
  ],
  checklist: [
    'Li a ficha inteira e entendi cada comentário numerado.',
    'Achei cada comentário na minha redação pelo número da linha e corrigi.',
    'Trabalhei nas minhas duas metas.',
    'Fiz a tarefa de reescrita pedida pelo professor.',
    'Reli o texto em voz alta procurando pontuação e acentos.',
    'Passei a limpo com letra legível e caprichada.'
  ],
  bimestres: ['1º bimestre', '2º bimestre', '3º bimestre', '4º bimestre'],
  // Nomes 100% inventados para o exemplo fictício
  alunosExemplo: [
    'Aurélio Fictício Bandeira', 'Bia Exemplo Damasceno', 'Caio Modelo Ferraz', 'Dalila Teste Gouveia',
    'Enzo Inventado Holanda', 'Fernanda Demonstração Ítalo', 'Gael Simulado Jacarandá', 'Helena Amostra Lobato',
    'Iara Fictícia Moraes', 'João Exemplo Nascimento', 'Kauã Modelo Oliveira', 'Lívia Teste Paranaguá',
    'Matheus Inventado Quintana', 'Nina Demonstração Rocha', 'Otávio Simulado Saldanha', 'Pietra Amostra Tavares',
    'Quézia Fictícia Uchôa', 'Rafael Exemplo Vasconcelos', 'Sofia Modelo Wanderley', 'Théo Teste Xavier',
    'Úrsula Inventada Yamada', 'Valentina Demonstração Zanetti', 'Wesley Simulado Araújo', 'Ximena Amostra Brandão',
    'Yasmin Fictícia Coelho', 'Zeca Exemplo Dourado', 'Ágata Modelo Estêvão', 'Benício Teste Fagundes',
    'Cecília Inventada Guimarães', 'Davi Demonstração Henriques'
  ]
};

const STATUS = {
  aguardando_foto: { rot: 'Aguardando foto', cor: '#8A6D00', fundo: '#FFF4CC' },
  aguardando_correcao: { rot: 'Aguardando correção', cor: '#B3261E', fundo: '#FFE5E5' },
  em_correcao: { rot: 'Em correção', cor: '#0B5C8A', fundo: '#DDF1FA' },
  corrigida: { rot: 'Corrigida', cor: '#00695C', fundo: '#DFF5EF' },
  ficha_gerada: { rot: 'Ficha pronta', cor: '#5B2A86', fundo: '#EFE4FA' },
  devolvida: { rot: 'Devolvida', cor: '#123A6E', fundo: '#E3EAF5' }
};

const STATUS_ATIVIDADE = {
  aguardando: 'Aguardando entregas',
  corrigindo: 'Corrigindo',
  devolvendo: 'Devolvendo',
  concluida: 'Concluída'
};

const META_STATUS = { cumprida: 'Cumprida', parcial: 'Parcialmente cumprida', nao: 'Ainda não cumprida' };

// Tipos de comentário (para o Raio-X dos erros e o "Meu treino")
const TIPOS_ERRO = [
  { id: 'ortografia', rot: 'Ortografia', curto: 'Ortografia', cor: '#B3261E', chave: /ortografia|dicion[aá]rio|escrev(e|eu) (assim|errad)/i },
  { id: 'acentuacao', rot: 'Acentuação', curto: 'Acentuação', cor: '#C25E00', chave: /acent/i },
  { id: 'pontuacao', rot: 'Pontuação', curto: 'Pontuação', cor: '#0B5C8A', chave: /ponto|v[ií]rgula|pontua/i },
  { id: 'maiuscula', rot: 'Letra maiúscula', curto: 'Maiúscula', cor: '#5B2A86', chave: /mai[uú]scula/i },
  { id: 'paragrafo', rot: 'Parágrafo', curto: 'Parágrafo', cor: '#00695C', chave: /par[aá]grafo/i },
  { id: 'coesao', rot: 'Ligação entre as ideias', curto: 'Ligação', cor: '#2E7D32', chave: /ligar|conectivo|"depois"|porém/i },
  { id: 'repeticao', rot: 'Repetição de palavras', curto: 'Repetição', cor: '#8A6D00', chave: /repet|sin[oô]nimo/i },
  { id: 'clareza', rot: 'Clareza das frases', curto: 'Clareza', cor: '#123A6E', chave: /longa|clara|explique melhor/i },
  { id: 'dialogo', rot: 'Diálogo e travessão', curto: 'Diálogo', cor: '#6A1B9A', chave: /travess[aã]o|fala da personagem/i },
  { id: 'concordancia', rot: 'Concordância', curto: 'Concordância', cor: '#AD1457', chave: /concord|plural/i },
  { id: 'elogio', rot: 'Elogio (ponto forte)', curto: 'Elogio', cor: '#00897B', chave: /ótim|excelente|que final|muito bem|parab[eé]ns|criativ/i }
];
const tipoErro = id => TIPOS_ERRO.find(t => t.id === id);
const adivinharTipo = txt => { const t = TIPOS_ERRO.find(x => x.chave.test(txt || '')); return t ? t.id : ''; };

// Selos de conquista que podem sair na ficha
const SELOS = [
  { id: 'subiu', rot: 'Evoluiu!', auto: true },
  { id: 'metas', rot: 'Metas cumpridas', auto: true },
  { id: 'reescrita', rot: 'Reescrita feita', auto: true },
  { id: 'ortografia', rot: 'Ortografia caprichada', auto: true },
  { id: 'destaque', rot: 'Trecho de destaque', auto: true },
  { id: 'criatividade', rot: 'Criatividade' },
  { id: 'capricho', rot: 'Capricho na letra' },
  { id: 'titulo', rot: 'Ótimo título' },
  { id: 'superacao', rot: 'Superação' },
  { id: 'esforco', rot: 'Esforço nota 10' }
];
