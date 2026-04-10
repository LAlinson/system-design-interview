export const quizData = [
  {
    question: 'Qual HTTP status code é recomendado para capturar analytics completo?',
    options: ['200 OK', '301 Moved Permanently', '302 Found', '404 Not Found'],
    correct: 2,
    explanation:
      'O 302 (temporário) força o navegador a consultar o servidor a cada acesso, garantindo registro de todos os cliques. O 301 pode ser cacheado pelo browser, perdendo dados de analytics.',
  },
  {
    question: 'Quantas URLs únicas cabem em 6 caracteres Base62?',
    options: ['~1 bilhão', '~56 bilhões', '~3,5 trilhões', '~100 milhões'],
    correct: 1,
    explanation:
      '62⁶ = 56.800.235.584 ≈ 56 bilhões. Se precisar de mais capacidade, 7 caracteres dão 62⁷ ≈ 3,5 trilhões de URLs únicas.',
  },
  {
    question: 'Qual é a proporção leitura:escrita típica de um URL Shortener?',
    options: ['1:1', '10:1', '100:1', '1000:1'],
    correct: 2,
    explanation:
      'Para cada URL criada (~40/s), ocorrem ~4.000 redirecionamentos por segundo — uma razão de 100:1. Isso justifica read replicas e cache agressivo.',
  },
  {
    question: 'Qual banco de dados é ideal para analytics em alta escala (bilhões de cliques)?',
    options: ['PostgreSQL', 'MongoDB', 'ClickHouse', 'Redis'],
    correct: 2,
    explanation:
      'ClickHouse é um banco colunar otimizado para queries de agregação em bilhões de linhas. PostgreSQL e MongoDB são row-stores, bem mais lentos para esse caso.',
  },
  {
    question: 'O Snowflake Algorithm gera IDs únicos sem coordenação central. Como ele funciona?',
    options: [
      'UUID aleatório v4 sem estado',
      '41 bits timestamp + 10 bits machine ID + 12 bits sequence',
      'Hash MD5 da URL + timestamp',
      'Contador centralizado no Zookeeper',
    ],
    correct: 1,
    explanation:
      'O Snowflake usa 41 bits de timestamp (ms), 10 bits de machine ID e 12 bits de sequência. Cada máquina gera até 4096 IDs/ms sem coordenação, mas os IDs são ordenados por tempo.',
  },
];
