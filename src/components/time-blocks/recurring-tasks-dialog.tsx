import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { useTemplate, useUpdateTemplate } from '@/hooks/use-time-block-templates';
import { getRecurringTasksError, type RecurringTaskRow } from './recurring-task-draft';
import { RecurringTaskFields } from './recurring-task-fields';

interface RecurringTasksDialogProps {
  templateId: string;
  blockName: string;
}

export function RecurringTasksDialog({ templateId, blockName }: RecurringTasksDialogProps) {
  const [open, setOpen] = useState(false);
  const updateTemplate = useUpdateTemplate();

  const save = async (todoTitles: string[]) => {
    await updateTemplate.mutateAsync({ id: templateId, data: { todoTitles } });
    setOpen(false);
    toast.success('Recurring tasks updated');
  };

  return (
    <Dialog open={open} onOpenChange={(next) => {
      if (!updateTemplate.isPending) setOpen(next);
    }}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" className="h-10 sm:h-9">Recurring tasks</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Recurring tasks</DialogTitle>
          <DialogDescription>{blockName}</DialogDescription>
        </DialogHeader>
        {open && (
          <RecurringTasksContent
            templateId={templateId}
            isSaving={updateTemplate.isPending}
            onSave={save}
            onCancel={() => setOpen(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

interface RecurringTasksContentProps {
  templateId: string;
  isSaving: boolean;
  onSave: (titles: string[]) => Promise<void>;
  onCancel: () => void;
}

function RecurringTasksContent({ templateId, ...editorProps }: RecurringTasksContentProps) {
  const template = useTemplate(templateId);
  const [hasLoaded, setHasLoaded] = useState(false);
  // A failed refresh also counts as fetched, but its cached data must not start a draft.
  const ready = hasLoaded || (template.isFetchedAfterMount && template.isSuccess);
  if (ready && !hasLoaded) setHasLoaded(true);

  if (!ready && (!template.isFetchedAfterMount || template.isFetching)) {
    return <p role="status" className="text-sm text-muted-foreground">Loading recurring tasks…</p>;
  }

  if (!ready || !template.data) {
    return (
      <div className="space-y-3">
        <p role="alert" className="text-sm text-destructive">Could not load recurring tasks.</p>
        <Button type="button" variant="outline" onClick={() => template.refetch()}>Try again</Button>
      </div>
    );
  }

  const titles = template.data.todoTitles ?? [];
  if (!template.data.isActive) {
    return (
      <div className="space-y-2 text-sm">
        <p>This block has stopped repeating.</p>
        {titles.length > 0 ? (
          <ul className="list-disc space-y-1 break-words pl-5">
            {titles.map((title, index) => <li key={index}>{title}</li>)}
          </ul>
        ) : <p className="text-muted-foreground">No recurring tasks.</p>}
      </div>
    );
  }

  return <RecurringTasksEditor initialTitles={titles} {...editorProps} />;
}

type RecurringTasksEditorProps = Omit<RecurringTasksContentProps, 'templateId'> & {
  initialTitles: string[];
};

function RecurringTasksEditor({ initialTitles, isSaving, onSave, onCancel }: RecurringTasksEditorProps) {
  const [rows, setRows] = useState<RecurringTaskRow[]>(() => (
    initialTitles.map((title, id) => ({ id, title }))
  ));
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);

    const titles = rows.map((row) => row.title);
    if (titles.some((title) => !title.trim())) {
      setError('Enter a title for each recurring task');
      return;
    }

    try {
      await onSave(titles);
    } catch (error) {
      setError(getRecurringTasksError(error, 'Failed to save recurring tasks'));
    }
  };

  return (
    <form className="space-y-4" onSubmit={handleSubmit}>
      {rows.length === 0 && <p className="text-sm text-muted-foreground">No recurring tasks yet.</p>}
      <RecurringTaskFields rows={rows} onChange={setRows} disabled={isSaving} />
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <p className="text-sm text-muted-foreground">Changes apply to occurrences Kairo hasn't created yet.</p>
      <DialogFooter className="gap-2 sm:gap-0">
        <Button type="button" variant="outline" onClick={onCancel} disabled={isSaving}>Cancel</Button>
        <Button type="submit" disabled={isSaving}>{isSaving ? 'Saving…' : 'Save changes'}</Button>
      </DialogFooter>
    </form>
  );
}
