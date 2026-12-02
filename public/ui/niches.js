// Nichos com bom potencial para venda de site.
// potencial 3 = ticket alto e cliente que pesquisa no Google antes de ligar.
// potencial 2 = muita procura local, mas ticket menor ou mais concorrência por indicação.

export const NICHE_GROUPS = [
  {
    nome: 'Saúde',
    motivo: 'Paciente pesquisa e compara antes de marcar. Site passa confiança.',
    itens: [
      ['clínicas odontológicas', 3], ['clínicas de estética', 3], ['psicólogos', 3],
      ['nutricionistas', 2], ['fisioterapeutas', 3],
    ],
  },
  {
    nome: 'Fitness',
    motivo: 'Aluno novo procura no Google perto de casa. Site com planos e horários converte.',
    itens: [['academias', 2], ['estúdios de pilates', 3], ['personal trainers', 2]],
  },
  {
    nome: 'Profissionais',
    motivo: 'Credibilidade é tudo. Sem site, perdem cliente para quem tem.',
    itens: [['escritórios de advocacia', 3], ['corretores de imóveis', 3]],
  },
];

const fold = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function filterNiches(query) {
  const q = fold(query.trim());
  return NICHE_GROUPS.map((g) => ({
    ...g,
    itens: g.itens.filter(([nome]) => !q || fold(nome).includes(q) || fold(g.nome).includes(q)),
  })).filter((g) => g.itens.length);
}
