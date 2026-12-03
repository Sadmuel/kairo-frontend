import { useId, useRef } from 'react';
import { Plus, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { RecurringTaskRow } from './recurring-task-draft';

interface RecurringTaskFieldsProps {
  rows: RecurringTaskRow[];
  onChange: (rows: RecurringTaskRow[]) => void;
  disabled?: boolean;
}

export function RecurringTaskFields({ rows, onChange, disabled }: RecurringTaskFieldsProps) {
  const fieldId = useId();
  const addButton = useRef<HTMLButtonElement>(null);
  const rowToFocus = useRef<number | null>(null);

  const addTask = () => {
    const id = (rows[rows.length - 1]?.id ?? -1) + 1;
    rowToFocus.current = id;
    onChange([...rows, { id, title: '' }]);
  };

  return (
    <fieldset className="min-w-0 space-y-2" aria-label="Recurring task titles" disabled={disabled}>
      {rows.map((row, index) => (
        <div key={row.id} className="flex items-center gap-2">
          <Label htmlFor={`${fieldId}-${row.id}`} className="sr-only">Task {index + 1}</Label>
          <Input
            id={`${fieldId}-${row.id}`}
            ref={(input) => {
              if (input && rowToFocus.current === row.id) {
                input.focus();
                rowToFocus.current = null;
              }
            }}
            value={row.title}
            placeholder="Task title"
            className="h-10 min-w-0 sm:h-9"
            onChange={(event) => onChange(rows.map((task) => (
              task.id === row.id ? { ...task, title: event.target.value } : task
            )))}
          />
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label={`Remove task ${index + 1}`}
            className="h-11 w-11 shrink-0 sm:h-9 sm:w-9"
            onClick={() => {
              onChange(rows.filter((task) => task.id !== row.id));
              addButton.current?.focus();
            }}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      ))}
      <Button ref={addButton} type="button" variant="outline" className="h-10 sm:h-9" onClick={addTask}>
        <Plus className="mr-2 h-4 w-4" aria-hidden="true" />
        Add task
      </Button>
    </fieldset>
  );
}
