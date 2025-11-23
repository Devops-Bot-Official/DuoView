import React, { useEffect } from 'react';
import { FlowProvider, useFlow } from '@/contexts/FlowContext';
import { GraphView } from '@/components/GraphView';
import { TimelineView } from '@/components/TimelineView';
import { Toolbar } from '@/components/Toolbar';
import { AriaAnnouncer } from '@/components/AriaAnnouncer';
import { Toaster } from 'sonner';

const PageInner = () => {
  const { state } = useFlow();
  useEffect(() => {
    const onTitleEdit = (e: Event) => {
      const detail = (e as CustomEvent).detail as { id: string; title: string };
      // Update via provider
      // Slight hack to reuse provider method: dispatch custom event to find input overlay
    };
    document.addEventListener('node-title-edit', onTitleEdit);
    return () => document.removeEventListener('node-title-edit', onTitleEdit);
  }, []);

  const containerSize = { w: window.innerWidth, h: 420 };
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="relative">
        <div className="relative h-36 w-full overflow-hidden">
          <img src="https://images.pexels.com/photos/14097222/pexels-photo-14097222.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940" alt="abstract gradient violet cyan duotone modern clean background high quality - Photo by Marcin Jozwiak" className="absolute inset-0 h-full w-full object-cover opacity-25" />
          <div className="absolute inset-0 bg-[linear-gradient(90deg,hsl(var(--gradient-start))_0%,hsl(var(--gradient-end))_100%)] opacity-20" />
        </div>
        <div className="absolute inset-0 flex items-center justify-between px-4">
          <h1 className="text-xl font-semibold">FlowStudio</h1>
          <div className="text-sm text-muted-foreground">Design workflows as DAGs – graph + timeline</div>
        </div>
      </header>
      <Toolbar containerSize={containerSize} scale={state.panZoom.scale} />
      <main className="grid grid-cols-1 gap-0">
        <GraphView />
        <TimelineView />
      </main>
      <AriaAnnouncer />
      <Toaster richColors position="bottom-right" />
    </div>
  );
};

const IndexPage = () => {
  return (
    <FlowProvider>
      <PageInner />
    </FlowProvider>
  );
};

export default IndexPage;
