import type { Metadata } from 'next'
import LegalPage, { LegalSection } from '@/components/LegalPage'
import {
  DATA_PROCESSORS,
  DATA_SUBJECT_RIGHTS,
  LEGAL_CONTACT_EMAIL,
  LEGAL_CONTROLLER_NAME,
  LEGAL_LAST_UPDATED,
} from '@/lib/legal'

export const metadata: Metadata = {
  title: 'Política de Privacidade',
}

export default function PrivacidadePage() {
  return (
    <LegalPage title="Política de Privacidade" updatedAt={LEGAL_LAST_UPDATED}>
      <LegalSection title="1. Quem é responsável pelos seus dados">
        <p>
          A {LEGAL_CONTROLLER_NAME} é a controladora dos dados pessoais tratados neste portal, nos termos da Lei
          n.º 13.709/2018 (LGPD). Para qualquer assunto sobre privacidade, escreva para{' '}
          <a className="font-semibold text-blue-700 hover:underline" href={`mailto:${LEGAL_CONTACT_EMAIL}`}>
            {LEGAL_CONTACT_EMAIL}
          </a>
          .
        </p>
      </LegalSection>

      <LegalSection title="2. Quais dados tratamos">
        <ul className="list-disc space-y-1 pl-5">
          <li>Cadastro: nome, e-mail, telefone, CPF e data de nascimento.</li>
          <li>Contrato e financeiro: plano, valores, parcelas, datas e situação dos pagamentos.</li>
          <li>Vida acadêmica: aulas, presenças, remarcações, nível, avaliações, tarefas e arquivos enviados.</li>
          <li>Conteúdo das aulas: anotações, transcrições de videochamadas e resumos gerados a partir delas.</li>
          <li>Documentos: contratos e declarações emitidos, com data, hora, endereço IP e navegador do aceite.</li>
          <li>Dados técnicos: registros de acesso e de erros necessários para manter o portal seguro.</li>
        </ul>
        <p>O CPF é armazenado cifrado. Não armazenamos dados de cartão: eles são tratados diretamente pelo Mercado Pago.</p>
      </LegalSection>

      <LegalSection title="3. Para que usamos e com qual base legal">
        <ul className="list-disc space-y-1 pl-5">
          <li>Prestar as aulas, organizar a agenda e acompanhar o aprendizado: execução do contrato.</li>
          <li>Cobrar e registrar pagamentos, emitir documentos e guardar registros exigidos por lei: execução do contrato e obrigação legal.</li>
          <li>Enviar avisos do serviço, como lembretes de aula e de pagamento: execução do contrato.</li>
          <li>Transcrever aulas e gerar resumos com inteligência artificial: execução do contrato e, quando exigido, consentimento.</li>
          <li>Proteger o portal contra fraude e uso indevido: legítimo interesse.</li>
        </ul>
      </LegalSection>

      <LegalSection title="4. Gravação, transcrição e inteligência artificial">
        <p>
          As aulas por videochamada podem ser transcritas. A transcrição pode ser enviada a um serviço de inteligência
          artificial para produzir o resumo da aula, a lista de vocabulário e as tarefas. O nome do aluno é substituído
          por um marcador antes do envio. O resultado é revisado pelo professor e nenhuma decisão é tomada apenas de
          forma automatizada.
        </p>
      </LegalSection>

      <LegalSection title="5. Com quem compartilhamos">
        <p>Não vendemos dados nem os usamos para publicidade de terceiros. Usamos os seguintes operadores:</p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                <th scope="col" className="py-2 pr-4 font-bold">Operador</th>
                <th scope="col" className="py-2 pr-4 font-bold">Finalidade</th>
                <th scope="col" className="py-2 pr-4 font-bold">Dados</th>
                <th scope="col" className="py-2 font-bold">Local</th>
              </tr>
            </thead>
            <tbody>
              {DATA_PROCESSORS.map((processor) => (
                <tr key={processor.name} className="border-b border-slate-100 align-top">
                  <td className="py-2 pr-4 font-semibold text-slate-900">{processor.name}</td>
                  <td className="py-2 pr-4">{processor.purpose}</td>
                  <td className="py-2 pr-4">{processor.data}</td>
                  <td className="py-2">{processor.location}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>
          Alguns operadores tratam dados fora do Brasil. Nesses casos há transferência internacional de dados, feita
          para a execução do contrato e com as salvaguardas contratuais oferecidas por cada operador.
        </p>
      </LegalSection>

      <LegalSection title="6. Por quanto tempo guardamos">
        <p>
          Mantemos os dados enquanto o contrato estiver ativo. Depois do encerramento, registros financeiros,
          contratos e documentos emitidos são guardados pelo prazo necessário para cumprir obrigações legais e
          resguardar direitos. Os demais dados são eliminados ou anonimizados quando deixam de ser necessários ou
          mediante solicitação, quando não houver outra base legal para mantê-los.
        </p>
      </LegalSection>

      <LegalSection title="7. Seus direitos">
        <p>Você pode, a qualquer momento:</p>
        <ul className="list-disc space-y-1 pl-5">
          {DATA_SUBJECT_RIGHTS.map((right) => (
            <li key={right}>{right}</li>
          ))}
        </ul>
        <p>
          No portal, a página Perfil permite corrigir seus dados e baixar uma cópia deles. Para os demais pedidos,
          escreva para {LEGAL_CONTACT_EMAIL}. Você também pode reclamar à Autoridade Nacional de Proteção de Dados
          (ANPD).
        </p>
      </LegalSection>

      <LegalSection title="8. Crianças e adolescentes">
        <p>
          O cadastro e o contrato de alunos menores de 18 anos devem ser feitos com a participação do responsável
          legal, que é quem exerce os direitos descritos nesta política em nome do aluno.
        </p>
      </LegalSection>

      <LegalSection title="9. Segurança e cookies">
        <p>
          O acesso é feito por conexão cifrada e cada aluno só vê os próprios dados. Usamos apenas cookies
          necessários para manter a sessão; não usamos cookies de publicidade ou de rastreamento.
        </p>
      </LegalSection>

      <LegalSection title="10. Alterações">
        <p>Esta política pode ser atualizada. A data no topo indica a versão em vigor.</p>
      </LegalSection>
    </LegalPage>
  )
}
