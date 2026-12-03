'use client';

import { useRef, useState } from 'react';
import { toast } from 'sonner';
import { Calendar, Check, ChevronDown, Copy, Pencil, Repeat, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Card } from '@/components/ui/card';
import { CollapsibleContent } from '@/components/ui/collapsible-content';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { formatTime } from '@/lib/date-utils';
import { CALENDAR_DAY_ACCENT_WIDTH, getCalendarColorStyle } from '@/lib/calendar-colors';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { useUpdateTimeBlock, useDeleteTimeBlock, useDuplicateTimeBlock } from '@/hooks/use-time-blocks';
import { useDeactivateTemplate } from '@/hooks/use-time-block-templates';
import { TimeBlockModal } from './time-block-modal';
import { DuplicateTimeBlockModal } from './duplicate-time-block-modal';
import { RecurringDeleteDialog } from './recurring-delete-dialog';
import { RecurringTasksDialog } from './recurring-tasks-dialog';
import { NoteSection } from '@/components/notes/note-section';
import { TodoSection } from '@/components/todos/todo-section';
import type { TimeBlock } from '@/types/calendar';
import { cn } from '@/lib/utils';

interface TimeBlockCardProps {
  timeBlock: TimeBlock;
  dayId: string;
}

export function TimeBlockCard({ timeBlock, dayId }: TimeBlockCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const contentId = `time-block-details-${timeBlock.id}`;
  const previewId = `time-block-preview-${timeBlock.id}`;
  const notesCount = timeBlock.notes.length;
  const todosCount = timeBlock.todos?.length ?? 0;
  const hasPreview = notesCount > 0 || todosCount > 0;
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isDuplicateModalOpen, setIsDuplicateModalOpen] = useState(false);
  const [isDuplicatePopoverOpen, setIsDuplicatePopoverOpen] = useState(false);
  const [toggleError, setToggleError] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [showDuplicateSuccess, setShowDuplicateSuccess] = useState(false);
  const updateTimeBlock = useUpdateTimeBlock();
  const deleteTimeBlock = useDeleteTimeBlock();
  const duplicateTimeBlock = useDuplicateTimeBlock();
  const deactivateTemplate = useDeactivateTemplate();
  const isRecurring = !!timeBlock.templateId;
  const style = getCalendarColorStyle(timeBlock.color, CALENDAR_DAY_ACCENT_WIDTH);

  const handleToggleComplete = async () => {
    setToggleError(null);
    try {
      await updateTimeBlock.mutateAsync({
        id: timeBlock.id,
        data: { isCompleted: !timeBlock.isCompleted },
      });
    } catch (error) {
      console.error('Failed to toggle time block completion:', error);
      setToggleError('Failed to update. Please try again.');
      // Using inline error only - user is looking at this component
    }
  };

  const handleDelete = async () => {
    setDeleteError(null);
    try {
      await deleteTimeBlock.mutateAsync({ id: timeBlock.id, dayId });
      setIsDeleteDialogOpen(false);
      toast.success('Time block deleted');
    } catch (error) {
      console.error('Failed to delete time block:', error);
      setDeleteError('Failed to delete. Please try again.');
      // Using inline error only - ConfirmDialog displays the error
    }
  };

  const handleDeleteDialogChange = (open: boolean) => {
    setIsDeleteDialogOpen(open);
    if (!open) {
      setDeleteError(null);
    }
  };

  const handleQuickDuplicate = async () => {
    try {
      await duplicateTimeBlock.mutateAsync({
        id: timeBlock.id,
        data: {
          targetDayId: dayId,
          includeNotes: true,
          includeTodos: false,
        },
      });
      setShowDuplicateSuccess(true);
      setTimeout(() => setShowDuplicateSuccess(false), 1500);
      toast.success('Time block duplicated');
    } catch {
      toast.error('Failed to duplicate time block');
    }
  };

  const handleStopRecurring = async () => {
    if (!timeBlock.templateId) return;
    setDeleteError(null);
    try {
      await deactivateTemplate.mutateAsync({
        id: timeBlock.templateId,
        data: { deleteFutureOccurrences: true },
      });
      setIsDeleteDialogOpen(false);
      toast.success('Recurring time block stopped');
    } catch {
      setDeleteError('Failed to stop recurring. Please try again.');
    }
  };

  return (
    <>
      <Card
        style={style}
        className={cn(
          'transition-shadow',
          // Keep secondary text and destructive controls legible on the tinted surface.
          '[--time-block-muted:hsl(var(--card-foreground)/0.7)] dark:[--time-block-muted:hsl(var(--muted-foreground))]',
          '[&_:where(.text-muted-foreground)]:text-[color:var(--time-block-muted)]',
          '[&_:where(input)::placeholder]:text-[color:var(--time-block-muted)]',
          '[&_button.text-destructive]:text-[color-mix(in_srgb,hsl(var(--destructive))_70%,hsl(var(--card-foreground)))]'
        )}
      >
        <div className="flex items-start gap-2 p-3 sm:gap-3 sm:p-4">
          {/* Checkbox - wrapped for better touch target */}
          <div className="mt-0.5 flex h-10 w-10 items-center justify-center sm:h-auto sm:w-auto">
            <Checkbox
              checked={timeBlock.isCompleted}
              onCheckedChange={handleToggleComplete}
              disabled={updateTimeBlock.isPending}
              className="h-5 w-5 sm:h-4 sm:w-4"
            />
          </div>

          {/* Content */}
          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3
                  className={cn(
                    'font-medium truncate text-sm sm:text-base flex items-center gap-1.5',
                    timeBlock.isCompleted && 'line-through text-muted-foreground'
                  )}
                >
                  {timeBlock.name}
                  {isRecurring && (
                    <TooltipProvider>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Repeat className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                        </TooltipTrigger>
                        <TooltipContent>Recurring time block</TooltipContent>
                      </Tooltip>
                    </TooltipProvider>
                  )}
                </h3>
                <p className="text-xs text-muted-foreground sm:text-sm">
                  {formatTime(timeBlock.startTime)} - {formatTime(timeBlock.endTime)}
                </p>
                {toggleError && (
                  <p className="text-xs text-destructive mt-1">{toggleError}</p>
                )}
              </div>

              {/* Action buttons - min 44px touch targets on mobile */}
              <div className="flex items-center gap-0 shrink-0 sm:gap-1">
                <Popover open={isDuplicatePopoverOpen} onOpenChange={setIsDuplicatePopoverOpen}>
                  <PopoverTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label="Duplicate time block"
                      className="h-10 w-10 sm:h-9 sm:w-9"
                      disabled={duplicateTimeBlock.isPending}
                    >
                      {showDuplicateSuccess ? (
                        <Check className="h-4 w-4 text-green-500" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-48 p-1" align="end">
                    <Button
                      variant="ghost"
                      className="w-full justify-start h-9 px-2"
                      onClick={() => {
                        setIsDuplicatePopoverOpen(false);
                        handleQuickDuplicate();
                      }}
                    >
                      <Copy className="h-4 w-4 mr-2" />
                      Same day
                    </Button>
                    <Button
                      variant="ghost"
                      className="w-full justify-start h-9 px-2"
                      onClick={() => {
                        setIsDuplicatePopoverOpen(false);
                        setIsDuplicateModalOpen(true);
                      }}
                    >
                      <Calendar className="h-4 w-4 mr-2" />
                      Another day...
                    </Button>
                  </PopoverContent>
                </Popover>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Edit time block"
                  className="h-10 w-10 sm:h-9 sm:w-9"
                  onClick={() => setIsEditModalOpen(true)}
                >
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Delete time block"
                  className="h-10 w-10 text-destructive hover:text-destructive sm:h-9 sm:w-9"
                  onClick={() => setIsDeleteDialogOpen(true)}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
                <Button
                  ref={triggerRef}
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={isExpanded ? 'Collapse details' : 'Expand details'}
                  aria-expanded={isExpanded}
                  aria-controls={contentId}
                  className="h-10 w-10 sm:h-9 sm:w-9"
                  onClick={(event) => {
                    if (isExpanded) event.currentTarget.focus();
                    setIsExpanded(!isExpanded);
                  }}
                >
                  <ChevronDown
                    className="h-4 w-4 collapsible-chevron"
                    data-expanded={isExpanded}
                  />
                </Button>
              </div>
            </div>

            {/* Todos and Notes section (expanded) */}
            <CollapsibleContent id={contentId} open={isExpanded} triggerRef={triggerRef}>
              <div className="mt-3 pt-3 border-t space-y-4">
                <TodoSection
                  timeBlockId={timeBlock.id}
                  todos={timeBlock.todos || []}
                />
                {timeBlock.templateId && (
                  <RecurringTasksDialog templateId={timeBlock.templateId} blockName={timeBlock.name} />
                )}
                <NoteSection timeBlockId={timeBlock.id} notes={timeBlock.notes} />
              </div>
            </CollapsibleContent>

            {/* Notes/Todos preview (collapsed) */}
            <CollapsibleContent id={previewId} open={!isExpanded && hasPreview}>
              <p className="mt-1 text-sm text-muted-foreground truncate">
                {notesCount > 0 && `${notesCount} note${notesCount > 1 ? 's' : ''}`}
                {notesCount > 0 && todosCount > 0 && ', '}
                {todosCount > 0 && `${todosCount} todo${todosCount > 1 ? 's' : ''}`}
              </p>
            </CollapsibleContent>
          </div>
        </div>
      </Card>

      <TimeBlockModal
        open={isEditModalOpen}
        onOpenChange={setIsEditModalOpen}
        dayId={dayId}
        timeBlock={timeBlock}
      />

      {isRecurring ? (
        <RecurringDeleteDialog
          open={isDeleteDialogOpen}
          onOpenChange={handleDeleteDialogChange}
          timeBlockName={timeBlock.name}
          onDeleteOccurrence={handleDelete}
          onStopRecurring={handleStopRecurring}
          isDeleting={deleteTimeBlock.isPending}
          isDeactivating={deactivateTemplate.isPending}
          error={deleteError}
        />
      ) : (
        <ConfirmDialog
          open={isDeleteDialogOpen}
          onOpenChange={handleDeleteDialogChange}
          title="Delete Time Block"
          description={`Are you sure you want to delete "${timeBlock.name}"? This will also delete all notes in this time block.`}
          confirmLabel="Delete"
          variant="destructive"
          onConfirm={handleDelete}
          isLoading={deleteTimeBlock.isPending}
          loadingLabel="Deleting..."
          error={deleteError}
        />
      )}

      <DuplicateTimeBlockModal
        open={isDuplicateModalOpen}
        onOpenChange={setIsDuplicateModalOpen}
        timeBlock={timeBlock}
      />
    </>
  );
}
