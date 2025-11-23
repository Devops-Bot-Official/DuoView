import React, { useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { useFlow } from '@/contexts/FlowContext';
import { computeSchedule } from '@/lib/flowMath';
import { useTheme } from 'next-themes';
import { toast } from 'sonner';
import * as z from 'zod';
import { Flow } from '@/types/flow';

const importSchema = z.object({
  flow: z.object({
    nodes: z.array(z.object({ id: z.string(), title: z.string(), durationMin: z.number().min(1).max(120) })),
    edges: z.array(z.object({ from: z.string(), to: z.string() })),
  }),
  layout: z.record(z.string(), z.object({ x: z.number(), y: z.number() })),
  selection: z.union([
    z.object({ type: z.literal('node'), id: z.string() }),
    z.object({ type: z.literal('edge'), edge: z.object({ from: z.string(), to: z.string() }) }),
    z.object({ type: z.literal('null') }).transform(() => ({ type: null as const })),
  ]).optional(),
});

export const Toolbar = ({ containerSize, scale }: { containerSize: { w: number; h: number }; scale: number }) => {
  const { addNodeCentered, undo, redo, state, selectNode } = useFlow();
  const { setTheme, theme } = useTheme();
  const schedule = computeSchedule(state.flow);
  const cpText = useMemo(() => {
    if (!schedule.criticalPath.length) return 'None';
    return `${schedule.criticalPath.join('→')} (${schedule.totalMinutes} min)`;
  }, [schedule]);

  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');

  const onCreate = () => addNodeCentered(containerSize, scale);

  const onExport = async () => {
    const snapshot = { flow: state.flow, layout: state.layout, selection: state.selection };
    try {
      await navigator.clipboard.writeText(JSON.stringify(snapshot, null, 2));
      toast.success('Copied JSON to clipboard');
    } catch {
      toast.error('Failed to copy JSON');
    }
  };

  const onImport = () => {
    try {
      const raw = JSON.parse(importText);
      const parsed = importSchema.safeParse(raw);
      if (!parsed.success) {
        toast.error('Malformed JSON');
        return;
      }
      // Load via URL hash: replace hash so state loads from provider effect
      const json = JSON.stringify(parsed.data);
      const encoded = btoa(unescape(encodeURIComponent(json)));
      history.replaceState(null, '', `${location.pathname}#${encoded}`);
      location.reload();
    } catch {
      toast.error('Malformed JSON');
    }
  };

  const toggleTheme = () => setTheme(theme === 'dark' ? 'light' : 'dark');

  return (
    <div className="flex items-center gap-2 px-2 py-2 bg-background/60 backdrop-blur supports-[backdrop-filter]:bg-background/50 border-b">
      <Button variant="default" className="bg-primary" onClick={onCreate} aria-label="Create node">
        + Node
      </Button>
      <Button variant="outline" onClick={undo} aria-label="Undo (Ctrl+Z)">Undo</Button>
      <Button variant="outline" onClick={redo} aria-label="Redo (Ctrl+Y)">Redo</Button>
      <Button variant="outline" onClick={onExport} aria-label="Export JSON">Export</Button>
      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogTrigger asChild>
          <Button variant="outline" aria-label="Import JSON">Import</Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Import Flow JSON</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <textarea className="w-full h-40 rounded-md border p-2" value={importText} onChange={e => setImportText(e.target.value)} aria-label="Paste JSON here" />
            <div className="flex gap-2">
              <Button onClick={onImport}>Import</Button>
              <Button variant="outline" onClick={() => setImportOpen(false)}>Close</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
      <div className="ml-auto flex items-center gap-2">
        <Badge variant="secondary" className="rounded-full">Critical path: {cpText}</Badge>
        <Button variant="ghost" onClick={toggleTheme} aria-label="Toggle theme">Theme</Button>
      </div>
    </div>
  );
};
