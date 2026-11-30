import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import { TooltipProvider } from './components/ui/tooltip';
import { DesignReference } from './pages/design-reference';

export function App() {
  return (
    <TooltipProvider>
      {import.meta.env.MODE === 'single' ? (
        <DesignReference />
      ) : (
        <BrowserRouter>
          <Routes>
            <Route path="/diseno" element={<DesignReference />} />
            <Route path="*" element={<Navigate to="/diseno" replace />} />
          </Routes>
        </BrowserRouter>
      )}
      <Toaster
        position="bottom-center"
        toastOptions={{
          className: '!bg-surface !text-text !border-border !shadow-lg !rounded-xl',
          descriptionClassName: '!text-text-2',
        }}
      />
    </TooltipProvider>
  );
}
