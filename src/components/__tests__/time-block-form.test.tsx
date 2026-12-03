import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { http, HttpResponse } from 'msw';
import { cleanup, render, screen, userEvent, waitFor } from '@/test/test-utils';
import { server } from '@/test/mocks/server';
import { mockTimeBlock } from '@/test/mocks/handlers';
import { API_URL } from '@/services/api';
import { TimeBlockModal } from '../time-blocks/time-block-modal';

function CreateTimeBlock() {
  const [open, setOpen] = useState(true);
  return <TimeBlockModal open={open} onOpenChange={setOpen} dayId="day-1" selectedDate="2026-12-01" />;
}

describe('Time block creation', () => {
  beforeEach(() => {
    vi.stubGlobal('ResizeObserver', class {
      observe() {}
      unobserve() {}
      disconnect() {}
    });
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('submits the remaining recurring task titles in order and uses the calendar date', async () => {
    const submitted = vi.fn();
    server.use(http.post(`${API_URL}/time-block-templates`, async ({ request }) => {
      submitted(await request.json());
      return HttpResponse.json({ id: 'template-1' }, { status: 201 });
    }));
    const user = userEvent.setup();
    render(<CreateTimeBlock />, { withAuth: false, withTheme: false });

    await user.type(screen.getByLabelText('Name'), 'Breakfast');
    expect(screen.queryByRole('button', { name: 'Add task' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Repeats weekly' }));
    await user.click(screen.getByRole('button', { name: 'Day 2' }));
    await user.click(screen.getByRole('button', { name: 'Day 4' }));

    for (const [index, title] of ['Prepare breakfast', 'Remove me', 'Eat breakfast'].entries()) {
      await user.click(screen.getByRole('button', { name: 'Add task' }));
      const task = screen.getByRole('textbox', { name: `Task ${index + 1}` });
      expect(task).toHaveFocus();
      await user.type(task, title);
    }
    await user.click(screen.getByRole('button', { name: 'Remove task 2' }));
    await user.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(submitted).toHaveBeenCalledTimes(1);
    expect(submitted).toHaveBeenCalledWith(expect.objectContaining({
      name: 'Breakfast',
      daysOfWeek: [2, 4],
      activeFrom: '2026-12-01',
      todoTitles: ['Prepare breakfast', 'Eat breakfast'],
    }));
  });

  it.each([false, true])('preserves the existing creation payload without tasks (recurring: %s)', async (recurring) => {
    const submitted = vi.fn();
    const route = recurring ? 'time-block-templates' : 'time-blocks';
    server.use(http.post(`${API_URL}/${route}`, async ({ request }) => {
      submitted(await request.json());
      return HttpResponse.json(mockTimeBlock, { status: 201 });
    }));
    const user = userEvent.setup();
    render(<CreateTimeBlock />, { withAuth: false, withTheme: false });

    await user.type(screen.getByLabelText('Name'), 'Breakfast');
    if (recurring) {
      await user.click(screen.getByRole('checkbox', { name: 'Repeats weekly' }));
      await user.click(screen.getByRole('button', { name: 'Day 2' }));
    }
    await user.click(screen.getByRole('button', { name: 'Create' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(submitted).toHaveBeenCalledTimes(1);
    expect(submitted).toHaveBeenCalledWith({
      name: 'Breakfast',
      startTime: '09:00',
      endTime: '10:00',
      color: expect.any(String),
      ...(recurring ? { daysOfWeek: [2] } : { dayId: 'day-1' }),
    });
  });

  it('validates blank rows and keeps the draft after a rejected request', async () => {
    const submitted = vi.fn();
    server.use(http.post(`${API_URL}/time-block-templates`, () => {
      submitted();
      return HttpResponse.json({ message: ['Task titles are too long.'] }, { status: 400 });
    }));
    const user = userEvent.setup();
    render(<CreateTimeBlock />, { withAuth: false, withTheme: false });

    await user.type(screen.getByLabelText('Name'), 'Breakfast');
    await user.click(screen.getByRole('checkbox', { name: 'Repeats weekly' }));
    await user.click(screen.getByRole('button', { name: 'Day 2' }));
    await user.click(screen.getByRole('button', { name: 'Add task' }));
    await user.click(screen.getByRole('button', { name: 'Create' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Enter a title for each recurring task');
    expect(submitted).not.toHaveBeenCalled();

    await user.type(screen.getByRole('textbox', { name: 'Task 1' }), 'Prepare breakfast');
    await user.click(screen.getByRole('button', { name: 'Create' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Task titles are too long.');
    expect(screen.getByRole('textbox', { name: 'Task 1' })).toHaveValue('Prepare breakfast');
    expect(submitted).toHaveBeenCalledTimes(1);
  });
});
