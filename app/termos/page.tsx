import type { Metadata } from 'next'
import LegalPage, { LegalSection } from '@/components/LegalPage'
import { LEGAL_CONTACT_EMAIL, LEGAL_CONTROLLER_NAME, LEGAL_LAST_UPDATED } from '@/lib/legal'

export const metadata: Metadata = {
  title: 'Termos de Uso | Cantoni English School',
}

export default function TermosPage() {
  return (
    <LegalPage title="Termos de Uso" updatedAt={LEGAL_LAST_UPDATED}>
      <LegalSection title="1. O que é este portal">
        <p>
          Este portal é a área do aluno e do professor da {LEGAL_CONTROLLER_NAME}. Nele ficam a agenda de aulas, os
          materiais, as tarefas, os pagamentos e os documentos do contrato. O acesso é restrito a alunos matriculados
          e ao professor.
        </p>
      </LegalSection>

      <LegalSection title="2. Sua conta">
        <ul className="list-disc space-y-1 pl-5">
          <li>A conta é pessoal. Não compartilhe sua senha.</li>
          <li>Mantenha seus dados de contato atualizados na página Perfil.</li>
          <li>Avise imediatamente se suspeitar de acesso indevido.</li>
        </ul>
      </LegalSection>

      <LegalSection title="3. Uso adequado">
        <ul className="list-disc space-y-1 pl-5">
          <li>Use o portal apenas para as atividades do curso.</li>
          <li>Não tente acessar dados de outras pessoas nem burlar controles do sistema.</li>
          <li>Os materiais disponibilizados são para uso individual do aluno.</li>
        </ul>
      </LegalSection>

      <LegalSection title="4. Aulas, remarcações e pagamentos">
        <p>
          As regras de aulas, remarcações, faltas, valores, vencimentos e cancelamento são as do contrato de prestação
          de serviços aceito pelo aluno. Em caso de divergência entre estes termos e o contrato, vale o contrato.
        </p>
      </LegalSection>

      <LegalSection title="5. Conteúdo gerado por inteligência artificial">
        <p>
          Resumos de aula, listas de vocabulário, questões e áudios podem ser gerados com apoio de inteligência
          artificial. Esse conteúdo é um apoio ao estudo e pode conter imprecisões; em caso de dúvida, fale com o
          professor.
        </p>
      </LegalSection>

      <LegalSection title="6. Disponibilidade">
        <p>
          Trabalhamos para manter o portal disponível, mas ele pode ficar indisponível para manutenção ou por falha de
          serviços de terceiros. Isso não altera o direito do aluno às aulas contratadas.
        </p>
      </LegalSection>

      <LegalSection title="7. Privacidade">
        <p>O tratamento de dados pessoais está descrito na Política de Privacidade.</p>
      </LegalSection>

      <LegalSection title="8. Contato">
        <p>Dúvidas sobre estes termos: {LEGAL_CONTACT_EMAIL}.</p>
      </LegalSection>
    </LegalPage>
  )
}
