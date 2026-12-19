/* Banco de treinos do "Meu treino" — exercícios curtos para 6º e 7º ano, por tipo de erro.
 * Cada exercício: { instrucao, itens: [texto], linhas: linhas de resposta por item (0 = responde no próprio item),
 *                   linhasFinal: linhas de resposta no fim do exercício }
 */
'use strict';

const TREINOS = {
  ortografia: [
    { instrucao: 'Reescreva cada frase corrigindo a palavra entre colchetes.', linhas: 1, itens: [
      '[Derrepente] o céu escureceu.', 'Eu vou [concerteza] à festa.', '[Agente] foi ao parque no sábado.', 'O menino ficou [nervozo] antes da prova.'] },
    { instrucao: 'Complete com s, ss, ç ou z.', linhas: 0, itens: [
      'a__úcar', 'pá__aro', 'bele__a', 'can__ado', 'cabe__a', 'pa__eio'] },
    { instrucao: 'Complete com mau ou mal, mas ou mais.', linhas: 0, itens: [
      'O lobo ______ assustou os porquinhos.', 'Dormi ______ esta noite.', 'Eu queria ir, ______ estava chovendo.', 'Quero ______ um pedaço de bolo.'] },
    { instrucao: 'Escreva uma frase com cada expressão: de repente, a gente, com certeza.', linhas: 0, itens: [], linhasFinal: 3 }
  ],
  acentuacao: [
    { instrucao: 'Reescreva as palavras colocando acento quando for necessário.', linhas: 0, itens: [
      'voce: ________', 'arvore: ________', 'janela: ________', 'lampada: ________', 'sofa: ________', 'facil: ________', 'parede: ________', 'onibus: ________'] },
    { instrucao: 'Reescreva as frases colocando os acentos que faltam.', linhas: 1, itens: [
      'A historia do saci e muito famosa.', 'Minha avo mora numa cidade pequena.', 'Voce ja leu o livro que eu te emprestei?'] },
    { instrucao: 'Complete com é (verbo) ou e (que liga palavras).', linhas: 0, itens: [
      'O gato ___ o cachorro brincam juntos.', 'O céu ___ azul.', 'Ana ___ alta ___ simpática.'] },
    { instrucao: 'Complete com está ou esta.', linhas: 0, itens: [
      '______ chovendo hoje.', '______ mochila é minha.', 'O livro ______ em cima da mesa.'] }
  ],
  pontuacao: [
    { instrucao: 'Coloque no fim de cada frase o ponto final (.), de interrogação (?) ou de exclamação (!).', linhas: 0, itens: [
      'Que dia lindo ___', 'Você vai à festa amanhã ___', 'Eu gosto de livros de aventura ___', 'Socorro, o gato subiu na árvore ___'] },
    { instrucao: 'Divida o trecho em frases, usando ponto final e letra maiúscula.', linhas: 0, linhasFinal: 3, itens: [
      'o menino acordou cedo ele tomou café correndo depois pegou a mochila e saiu para a escola'] },
    { instrucao: 'Reescreva colocando as vírgulas que faltam.', linhas: 1, itens: [
      'Comprei arroz feijão batata e ovos.', 'Pedro venha aqui agora!', 'No sábado de manhã fomos ao parque.'] },
    { instrucao: 'Sobre o seu fim de semana, escreva uma pergunta e uma exclamação.', linhas: 0, itens: [], linhasFinal: 2 }
  ],
  maiuscula: [
    { instrucao: 'Reescreva usando letra maiúscula onde for necessário.', linhas: 1, itens: [
      'no domingo, joão e maria foram a salvador.', 'meu cachorro rex adora correr no parque.', 'a professora leu um livro de monteiro lobato.'] },
    { instrucao: 'Escreva com letra maiúscula no lugar certo:', linhas: 0, itens: [
      'o nome da sua cidade: ____________________', 'o nome de um rio do Brasil: ____________________', 'o nome de alguém da sua família: ____________________', 'o título de um livro ou filme: ____________________'] }
  ],
  paragrafo: [
    { instrucao: 'Este texto deveria ter dois parágrafos. Marque com // onde começa o segundo e explique por quê.', linhas: 0, linhasFinal: 2, itens: [
      'Lucas encontrou uma caixa velha no sótão. Dentro dela havia um mapa amarelado e uma chave enferrujada. Na manhã seguinte, ele chamou a irmã para seguir o mapa. Os dois caminharam até o fim da rua, onde havia uma árvore enorme.'] },
    { instrucao: 'Planeje um texto em três parágrafos. Escreva uma frase para cada parte.', linhas: 1, itens: [
      'Começo (apresente o assunto ou a personagem):', 'Meio (o que acontece ou seus argumentos):', 'Final (como termina ou sua conclusão):'] },
    { instrucao: 'Reescreva o primeiro parágrafo da sua redação começando com recuo (espaço no início da linha).', linhas: 0, itens: [], linhasFinal: 4 }
  ],
  coesao: [
    { instrucao: 'Junte as duas frases em uma só, usando a palavra entre parênteses.', linhas: 1, itens: [
      'Estava chovendo. Fomos à praia. (mesmo assim)', 'Eu estudei muito. Tirei uma boa nota. (por isso)', 'Queria brincar. Precisava fazer a lição. (mas)'] },
    { instrucao: 'Complete com: primeiro, depois, então, por fim.', linhas: 0, itens: [
      '__________, misture a farinha com o ovo.', '__________, acrescente o leite.', '__________, mexa até ficar cremoso.', '__________, leve ao forno.'] },
    { instrucao: 'Continue as frases.', linhas: 0, itens: [
      'Gosto de ler porque ______________________________', 'Estava cansado, porém ______________________________', 'Choveu muito; por isso ______________________________'] }
  ],
  repeticao: [
    { instrucao: 'Reescreva trocando a palavra repetida por um sinônimo ou por ele, ela, isso.', linhas: 2, itens: [
      'O cachorro latiu. O cachorro correu. O cachorro pulou o muro.', 'Maria ganhou uma bicicleta. Maria adorou a bicicleta.'] },
    { instrucao: 'Escreva dois sinônimos para cada palavra.', linhas: 0, itens: [
      'bonito: ____________ / ____________', 'falar: ____________ / ____________', 'grande: ____________ / ____________', 'feliz: ____________ / ____________'] },
    { instrucao: 'Reescreva trocando "aí" e "daí" por outras palavras (depois, então, em seguida...).', linhas: 0, linhasFinal: 2, itens: [
      'Eu cheguei em casa, aí comi, daí fui dormir, aí sonhei com um dragão.'] }
  ],
  clareza: [
    { instrucao: 'Divida esta frase longa em duas ou três frases mais claras.', linhas: 0, linhasFinal: 3, itens: [
      'Eu fui na casa da minha avó e lá tinha um cachorro e ele era muito bravo e latia muito e eu fiquei com medo e corri.'] },
    { instrucao: 'A frase abaixo tem duplo sentido. Reescreva deixando claro quem estava sujo.', linhas: 0, linhasFinal: 2, itens: [
      'O menino viu o cachorro do vizinho que estava sujo.'] },
    { instrucao: 'Complete explicando melhor cada ideia.', linhas: 0, itens: [
      'A festa foi legal porque ______________________________', 'O personagem ficou triste quando ______________________________'] }
  ],
  dialogo: [
    { instrucao: 'Reescreva o diálogo usando dois-pontos, mudança de linha e travessão (—).', linhas: 0, linhasFinal: 4, itens: [
      'A mãe perguntou você fez a lição o filho respondeu ainda não mas vou fazer agora'] },
    { instrucao: 'Escreva um pequeno diálogo de quatro falas entre você e um amigo, usando travessão.', linhas: 0, itens: [], linhasFinal: 4 }
  ],
  concordancia: [
    { instrucao: 'Reescreva corrigindo a concordância.', linhas: 1, itens: [
      'Os menino chegou cedo.', 'As casa era bonita.', 'Nós vai ao cinema amanhã.', 'Faltou dois alunos hoje.'] },
    { instrucao: 'Complete com o verbo no plural.', linhas: 0, itens: [
      'As crianças __________ (brincar) no pátio.', 'Os pássaros __________ (cantar) de manhã.', 'Meus amigos e eu __________ (ir) ao parque.'] }
  ]
};

/* Escolhe os treinos de um aluno a partir dos tipos de erro marcados.
 * contagem: { tipo: n }, semente: texto para variar o exercício entre alunos. */
function escolherTreinos(contagem, semente, maxTipos = 2) {
  let h = 0; for (const ch of String(semente)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const ordem = (typeof TIPOS_ERRO !== 'undefined' ? TIPOS_ERRO.map(t => t.id) : Object.keys(TREINOS));
  const tipos = Object.entries(contagem).filter(([t, n]) => n > 0 && TREINOS[t])
    .sort((a, b) => b[1] - a[1] || ordem.indexOf(a[0]) - ordem.indexOf(b[0])).slice(0, maxTipos).map(([t]) => t);
  const escolhidos = [];
  tipos.forEach((t, i) => {
    const lista = TREINOS[t];
    const qtd = tipos.length === 1 ? 2 : 1;
    for (let j = 0; j < qtd && j < lista.length; j++) escolhidos.push({ tipo: t, ...lista[(h + i + j) % lista.length] });
  });
  return escolhidos;
}
