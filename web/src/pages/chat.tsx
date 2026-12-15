import { PageHeader } from '@/app/shell';
import { TeamChat } from '@/components/team-chat';
import { useAgents } from '@/data/agents-registry';

export function ChatPage() {
  const { agents } = useAgents();
  return (
    <>
      <PageHeader
        title="Chat del equipo"
        purpose="Cómo se comunica ClipOid: los agentes avisan cuándo empiezan, entregan o no pudieron terminar, se cuentan lo que aprenden y responden a vuestras indicaciones."
      />
      <TeamChat agents={agents.map((a) => ({ key: a.key, name: a.name }))} />
    </>
  );
}
