/**
 * Facts used by the privacy policy, the terms of use and the contract's data
 * protection clause. Keeping them in one place stops the three from drifting
 * apart again: the contract used to say data was never shared with third
 * parties while the application depended on several processors.
 *
 * REVIEW: this text was drafted from what the application actually does. It is
 * not legal advice and should be reviewed by a lawyer before it is relied on.
 */
export const LEGAL_LAST_UPDATED = '13/12/2026'
export const LEGAL_CONTROLLER_NAME = 'Cantoni English School'
export const LEGAL_CONTACT_EMAIL = process.env.NEXT_PUBLIC_PRIVACY_CONTACT_EMAIL || 'gabriel@cantonies.com.br'

export type DataProcessor = {
  name: string
  purpose: string
  data: string
  location: string
}

export const DATA_PROCESSORS: DataProcessor[] = [
  {
    name: 'Supabase',
    purpose: 'Banco de dados, autenticação e armazenamento de arquivos',
    data: 'Cadastro, contratos, aulas, pagamentos, materiais e arquivos enviados',
    location: 'Exterior',
  },
  {
    name: 'Vercel',
    purpose: 'Hospedagem do portal',
    data: 'Dados trafegados durante o uso do portal e registros técnicos de acesso',
    location: 'Exterior',
  },
  {
    name: 'Mercado Pago',
    purpose: 'Processamento de pagamentos por PIX e cartão',
    data: 'Nome, e-mail, CPF e dados da cobrança',
    location: 'Brasil e exterior',
  },
  {
    name: 'Resend',
    purpose: 'Envio de e-mails do portal',
    data: 'Nome, e-mail e conteúdo das mensagens',
    location: 'Exterior',
  },
  {
    name: 'Google (Agenda, Meet e Gemini)',
    purpose: 'Agendamento das aulas, videochamadas, transcrição e geração de resumos por inteligência artificial',
    data: 'E-mail para o convite da aula; conteúdo da aula transcrita, sem o nome do aluno no pedido à IA',
    location: 'Exterior',
  },
  {
    name: 'Sentry',
    purpose: 'Registro de erros técnicos',
    data: 'Dados técnicos do erro e do navegador',
    location: 'Exterior',
  },
]

export const DATA_SUBJECT_RIGHTS = [
  'confirmar se tratamos seus dados e acessá-los',
  'corrigir dados incompletos, inexatos ou desatualizados',
  'solicitar anonimização, bloqueio ou eliminação de dados desnecessários ou excessivos',
  'solicitar a portabilidade dos dados',
  'solicitar a eliminação de dados tratados com base em consentimento',
  'saber com quem os dados são compartilhados',
  'revogar o consentimento, quando o tratamento se basear nele',
]

/** Clause 10 of the service contract. */
export function getDataProtectionClause() {
  const processors = DATA_PROCESSORS.map((processor) => processor.name).join(', ')

  return (
    'Os dados pessoais do Contratante, como nome, CPF, e-mail, telefone, data de nascimento, histórico de aulas, ' +
    'materiais produzidos e registros de pagamento, são tratados para a execução deste contrato, o cumprimento de ' +
    'obrigações legais e a gestão pedagógica e financeira do serviço, em conformidade com a Lei n.º 13.709/2018 (LGPD). ' +
    `Para prestar o serviço, o Contratado utiliza operadores que tratam dados em seu nome: ${processors}. ` +
    'Parte desses operadores armazena ou processa dados fora do Brasil, o que caracteriza transferência internacional de dados. ' +
    'As aulas realizadas por videochamada podem ser transcritas, e a transcrição pode ser processada por ferramenta de ' +
    'inteligência artificial para gerar o resumo da aula, o vocabulário e as tarefas; o nome do aluno não é incluído no ' +
    'pedido enviado a essa ferramenta. Os dados não são vendidos nem utilizados para publicidade de terceiros. ' +
    'O Contratante pode exercer os direitos previstos no art. 18 da LGPD, incluindo acesso, correção, portabilidade e ' +
    `eliminação, pelo portal ou pelo e-mail ${LEGAL_CONTACT_EMAIL}. ` +
    'A Política de Privacidade, disponível em /privacidade, detalha as finalidades, os operadores e os prazos de guarda.'
  )
}
