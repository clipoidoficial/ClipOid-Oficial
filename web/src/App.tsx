import { Toaster } from 'sonner';
import { AuthGate } from './app/auth';
import { Shell } from './app/shell';
import { DataProvider } from './data/store';
import { useRoute } from './app/route';
import { TooltipProvider } from './components/ui/tooltip';
import { AgentePage } from './pages/agente';
import { AgentesPage } from './pages/agentes';
import { AjustesPage } from './pages/ajustes';
import { AprobacionesPage } from './pages/aprobaciones';
import { CampanasPage } from './pages/campanas';
import { InicioPage } from './pages/inicio';
import { OficinaPage } from './pages/oficina';
import { ProductoPage, ProductosPage } from './pages/productos';

export function App() {
  const { page, param } = useRoute();
  return (
    <TooltipProvider>
      <AuthGate>
        <DataProvider>
          <Shell current={page}>
            {page === 'inicio' && <InicioPage />}
            {page === 'aprobaciones' && <AprobacionesPage />}
            {page === 'productos' && <ProductosPage />}
            {page === 'producto' && <ProductoPage id={param ?? ''} />}
            {page === 'oficina' && <OficinaPage />}
            {page === 'agentes' && <AgentesPage />}
            {page === 'agente' && <AgentePage slug={param ?? ''} />}
            {page === 'campanas' && <CampanasPage />}
            {page === 'ajustes' && <AjustesPage />}
          </Shell>
        </DataProvider>
      </AuthGate>
      <Toaster
        position="bottom-center"
        offset={88}
        toastOptions={{
          className: '!bg-surface !text-text !border-border !shadow-lg !rounded-xl',
          descriptionClassName: '!text-text-2',
        }}
      />
    </TooltipProvider>
  );
}
