import { describe, expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { act, render, screen, userEvent, waitFor, within } from '@/test/test-utils';
import { mockDay, mockTimeBlock, mockTodo } from '@/test/mocks/handlers';
import { server } from '@/test/mocks/server';
import { API_URL } from '@/services/api';
import { templateKeys } from '@/hooks/use-time-block-templates';
import type { Day, TimeBlock } from '@/types/calendar';
import { TimeBlockList } from '../time-blocks/time-block-list';

const eveningBlock: TimeBlock = {
  ...mockTimeBlock,
  id: 'evening',
  name: 'Evening',
  startTime: '18:00',
  endTime: '19:00',
  order: 0,
};

const morningBlock: TimeBlock = {
  ...mockTimeBlock,
  id: 'morning',
  name: 'Morning',
  startTime: '08:00',
  endTime: '09:00',
  order: 1,
};

const breakfastBlock: TimeBlock = {
  ...morningBlock,
  name: 'Breakfast',
  templateId: 'template-1',
  todos: [{ ...mockTodo, title: 'Buy milk', timeBlockId: morningBlock.id, dayId: null }],
};
const templateUrl = `${API_URL}/time-block-templates/${breakfastBlock.templateId}`;

function getBlockNames() {
  return screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent);
}

describe('TimeBlockList', () => {
  it('shows blocks chronologically across the day without changing its frozen input', () => {
    const day: Day = {
      ...mockDay,
      timeBlocks: [
        { ...eveningBlock },
        { ...morningBlock },
        { ...mockTimeBlock, id: 'noon', name: 'Noon', startTime: '12:00', endTime: '13:00', order: 2 },
        { ...mockTimeBlock, id: 'late', name: 'Late', startTime: '23:30', endTime: '23:59', order: 3 },
        { ...mockTimeBlock, id: 'midnight', name: 'Midnight', startTime: '00:00', endTime: '00:30', order: 4 },
      ],
    };
    const originalBlocks = day.timeBlocks.map((block) => ({ ...block }));
    day.timeBlocks.forEach(Object.freeze);
    Object.freeze(day.timeBlocks);

    const { rerender } = render(<TimeBlockList day={day} />, {
      withAuth: false,
      withTheme: false,
    });

    expect(getBlockNames()).toEqual(['Midnight', 'Morning', 'Noon', 'Evening', 'Late']);
    expect(day.timeBlocks).toEqual(originalBlocks);

    rerender(<TimeBlockList day={{ ...day }} />);

    expect(getBlockNames()).toEqual(['Midnight', 'Morning', 'Noon', 'Evening', 'Late']);
    expect(day.timeBlocks).toEqual(originalBlocks);
  });

  it('breaks equal start times by order even when end times and names favor the other block', () => {
    const day: Day = {
      ...mockDay,
      timeBlocks: [
        { ...morningBlock, name: 'A short block', startTime: '09:00', endTime: '10:00', order: 8 },
        { ...eveningBlock, name: 'Z long block', startTime: '09:00', endTime: '11:00', order: 3 },
      ],
    };

    render(<TimeBlockList day={day} />, { withAuth: false, withTheme: false });

    expect(getBlockNames()).toEqual(['Z long block', 'A short block']);
  });

  it('repositions added and edited blocks while preserving expanded state by ID', async () => {
    const user = userEvent.setup();
    const day: Day = { ...mockDay, timeBlocks: [eveningBlock, morningBlock] };
    const { rerender } = render(<TimeBlockList day={day} />, {
      withAuth: false,
      withTheme: false,
    });
    await user.click(screen.getAllByRole('button', { name: 'Expand details' })[1]);

    const recurringBlock: TimeBlock = {
      ...mockTimeBlock,
      id: 'recurring',
      name: 'Recurring',
      startTime: '06:00',
      endTime: '07:00',
      order: 2,
      templateId: 'template-1',
    };
    rerender(<TimeBlockList day={{ ...day, timeBlocks: [...day.timeBlocks, recurringBlock] }} />);

    expect(getBlockNames()).toEqual(['Recurring', 'Morning', 'Evening']);

    rerender(
      <TimeBlockList
        day={{
          ...day,
          timeBlocks: [
            { ...eveningBlock, startTime: '05:00', endTime: '06:00' },
            morningBlock,
            recurringBlock,
          ],
        }}
      />
    );

    expect(getBlockNames()).toEqual(['Evening', 'Recurring', 'Morning']);
    expect(
      screen.getAllByRole('button', { name: /^(Expand|Collapse) details$/ })
        .map((button) => button.getAttribute('aria-label'))
    ).toEqual(['Collapse details', 'Expand details', 'Expand details']);
  });

  it('keeps card actions available without a time block drag control', async () => {
    const user = userEvent.setup();
    render(<TimeBlockList day={{ ...mockDay, timeBlocks: [morningBlock] }} />, {
      withAuth: false,
      withTheme: false,
    });

    expect(screen.queryByRole('button', { name: 'Drag to reorder time block' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit time block' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Duplicate time block' })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Delete time block' })).toBeEnabled();
    expect(screen.getByRole('checkbox')).toBeEnabled();

    await user.click(screen.getByRole('button', { name: 'Expand details' }));

    expect(screen.getByRole('button', { name: 'Collapse details' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Recurring tasks' })).not.toBeInTheDocument();
  });

  it('keeps the empty day message', () => {
    render(<TimeBlockList day={{ ...mockDay, timeBlocks: [] }} />, {
      withAuth: false,
      withTheme: false,
    });

    expect(screen.getByText('No time blocks yet. Add one to get started!')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 3 })).not.toBeInTheDocument();
  });
});

describe('Recurring tasks from a Day block', () => {
  it('opens the template, edits its ordered list and restores focus after saving or cancelling', async () => {
    const read = vi.fn();
    const update = vi.fn();
    let savedTitles = ['Prepare breakfast', 'Eat breakfast'];
    const template = () => ({ id: breakfastBlock.templateId, isActive: true, todoTitles: savedTitles });
    server.use(
      http.get(templateUrl, () => {
        read();
        return HttpResponse.json(template());
      }),
      http.patch(templateUrl, async ({ request }) => {
        const body = await request.json() as { todoTitles: string[] };
        update(body);
        savedTitles = body.todoTitles;
        return HttpResponse.json(template());
      }),
    );
    const user = userEvent.setup();
    render(<TimeBlockList day={{ ...mockDay, timeBlocks: [breakfastBlock] }} />, {
      withAuth: false, withTheme: false,
    });

    await user.click(screen.getByRole('button', { name: 'Expand details' }));
    expect(screen.getByText('Buy milk')).toBeVisible();
    expect(read).not.toHaveBeenCalled();
    const trigger = screen.getByRole('button', { name: 'Recurring tasks' });
    await user.click(trigger);
    const dialog = within(screen.getByRole('dialog', { name: 'Recurring tasks' }));
    const firstTask = await dialog.findByRole('textbox', { name: 'Task 1' });
    expect(firstTask).toHaveValue('Prepare breakfast');
    expect(dialog.getByRole('textbox', { name: 'Task 2' })).toHaveValue('Eat breakfast');
    expect(dialog.queryByDisplayValue('Buy milk')).not.toBeInTheDocument();
    expect(dialog.getByText(/Changes apply to occurrences/)).toBeVisible();

    await user.clear(firstTask);
    await user.type(firstTask, 'Make breakfast');
    await user.click(dialog.getByRole('button', { name: 'Remove task 2' }));
    await user.click(dialog.getByRole('button', { name: 'Add task' }));
    await user.type(dialog.getByRole('textbox', { name: 'Task 2' }), 'Serve coffee');
    await user.click(dialog.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(update).toHaveBeenCalledExactlyOnceWith({ todoTitles: ['Make breakfast', 'Serve coffee'] });
    await waitFor(() => expect(trigger).toHaveFocus());

    await user.click(trigger);
    const secondDialog = within(screen.getByRole('dialog', { name: 'Recurring tasks' }));
    expect(await secondDialog.findByRole('textbox', { name: 'Task 1' })).toHaveValue('Make breakfast');
    await user.click(secondDialog.getByRole('button', { name: 'Remove task 1' }));
    await user.click(secondDialog.getByRole('button', { name: 'Cancel' }));
    expect(update).toHaveBeenCalledTimes(1);

    await user.click(trigger);
    expect(await screen.findByRole('textbox', { name: 'Task 1' })).toHaveValue('Make breakfast');
  });

  it('lets an existing empty series add tasks and retains the draft on a save error', async () => {
    const attempt = vi.fn();
    const template = { id: breakfastBlock.templateId, isActive: true, todoTitles: [] };
    server.use(
      http.get(templateUrl, () => HttpResponse.json(template)),
      http.patch(templateUrl, async ({ request }) => {
        const body = await request.json() as { todoTitles: string[] };
        attempt(body);
        if (attempt.mock.calls.length === 1) {
          return HttpResponse.json({ message: ['Please try saving again.'] }, { status: 400 });
        }
        return HttpResponse.json({ ...template, todoTitles: body.todoTitles });
      }),
    );
    const user = userEvent.setup();
    render(<TimeBlockList day={{ ...mockDay, timeBlocks: [breakfastBlock] }} />, {
      withAuth: false, withTheme: false,
    });

    await user.click(screen.getByRole('button', { name: 'Expand details' }));
    await user.click(screen.getByRole('button', { name: 'Recurring tasks' }));
    expect(await screen.findByText('No recurring tasks yet.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Add task' }));
    await user.type(screen.getByRole('textbox', { name: 'Task 1' }), 'Make coffee');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Please try saving again.');
    expect(screen.getByRole('textbox', { name: 'Task 1' })).toHaveValue('Make coffee');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(attempt.mock.calls).toEqual([[{ todoTitles: ['Make coffee'] }], [{ todoTitles: ['Make coffee'] }]]);
  });

  it('offers a retry on load failure and shows a stopped series for reference', async () => {
    const read = vi.fn();
    server.use(http.get(templateUrl, () => {
      read();
      return read.mock.calls.length === 1
        ? new HttpResponse(null, { status: 500 })
        : HttpResponse.json({ id: breakfastBlock.templateId, isActive: false, todoTitles: ['Make coffee'] });
    }));
    const user = userEvent.setup();
    render(<TimeBlockList day={{ ...mockDay, timeBlocks: [breakfastBlock] }} />, {
      withAuth: false, withTheme: false,
    });

    await user.click(screen.getByRole('button', { name: 'Expand details' }));
    await user.click(screen.getByRole('button', { name: 'Recurring tasks' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load recurring tasks.');
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('This block has stopped repeating.')).toBeVisible();
    expect(screen.getByRole('listitem')).toHaveTextContent('Make coffee');
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
  });

  it('requires a successful reload before editing a cached recurring list', async () => {
    const template = { id: 'template-1', isActive: true, todoTitles: ['Make coffee'] };
    const latestTitles = [...template.todoTitles, 'Make toast'];
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    queryClient.setQueryData(templateKeys.detail(template.id), template);
    const read = vi.fn()
      .mockReturnValueOnce(new HttpResponse(null, { status: 503 }))
      .mockImplementation(() => HttpResponse.json({ ...template, todoTitles: latestTitles }));
    const update = vi.fn();
    server.use(
      http.get(templateUrl, () => read()),
      http.patch(templateUrl, async ({ request }) => {
        const payload = await request.json();
        update(payload);
        return HttpResponse.json({ ...template, ...(payload as { todoTitles: string[] }) });
      }),
    );
    const user = userEvent.setup();
    render(<TimeBlockList day={{ ...mockDay, timeBlocks: [breakfastBlock] }} />, {
      queryClient, withAuth: false, withTheme: false,
    });

    await user.click(screen.getByRole('button', { name: 'Expand details' }));
    await user.click(screen.getByRole('button', { name: 'Recurring tasks' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load recurring tasks.');
    expect(screen.queryByRole('textbox', { name: 'Task 1' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save changes' })).not.toBeInTheDocument();
    expect(update).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    const task = await screen.findByRole('textbox', { name: 'Task 1' });
    expect(screen.getByRole('textbox', { name: 'Task 2' })).toHaveValue('Make toast');
    await user.clear(task);
    await user.type(task, 'Brew coffee');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(update).toHaveBeenCalledExactlyOnceWith({
      todoTitles: ['Brew coffee', 'Make toast'],
    });
  });

  it('keeps an open draft when a background reload fails', async () => {
    const template = { id: 'template-1', isActive: true, todoTitles: ['Make coffee'] };
    server.use(http.get(templateUrl, () => HttpResponse.json(template)));
    const user = userEvent.setup();
    const { queryClient } = render(<TimeBlockList day={{ ...mockDay, timeBlocks: [breakfastBlock] }} />, {
      withAuth: false, withTheme: false,
    });

    await user.click(screen.getByRole('button', { name: 'Expand details' }));
    await user.click(screen.getByRole('button', { name: 'Recurring tasks' }));
    const task = await screen.findByRole('textbox', { name: 'Task 1' });
    await user.clear(task);
    await user.type(task, 'Brew coffee');

    server.use(http.get(templateUrl, () => new HttpResponse(null, { status: 503 })));
    const queryKey = templateKeys.detail(template.id);
    await act(() => queryClient.refetchQueries({ queryKey }));

    expect(queryClient.getQueryState(queryKey)?.status).toBe('error');
    expect(screen.getByRole('textbox', { name: 'Task 1' })).toHaveValue('Brew coffee');
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeEnabled();
  });
});
