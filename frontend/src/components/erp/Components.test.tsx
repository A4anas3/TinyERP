import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Calendar } from './Calendar';
import { DataTable } from './DataTable';
import { Pagination } from './Pagination';
import { RecordForm } from './RecordForm';
import { StatusPipeline } from './StatusPipeline';

interface Row {
  id: string;
  name: string;
  stage: string;
}

describe('ERP base components', () => {
  it('labels local grouping as this page and shows server totals for paging', () => {
    const rows: Row[] = [
      { id: '1', name: 'Aarav', stage: 'NEW' },
      { id: '2', name: 'Diya', stage: 'NEW' },
    ];
    render(
      <DataTable
        data={rows}
        rowKey={(r) => r.id}
        groupBy={(r) => r.stage}
        columns={[
          { key: 'name', header: 'Name', render: (r) => r.name },
          { key: 'stage', header: 'Stage', render: (r) => r.stage },
        ]}
        pageInfo={{ page: 0, size: 2, totalItems: 40, totalPages: 20 }}
        onPageChange={() => {}}
      />,
    );

    expect(screen.getByText(/Grouped locally/i)).toBeInTheDocument();
    expect(screen.getByText(/Counts reflect only the current page/i)).toBeInTheDocument();
    expect(screen.getByText('40')).toBeInTheDocument();
  });

  it('starts RecordForm in read mode, toggles edit/discard, and hides Delete when omitted', async () => {
    const user = userEvent.setup();
    const onDiscard = vi.fn();

    render(
      <RecordForm
        title="Enquiry #1"
        canEdit
        onDiscard={onDiscard}
        stages={[
          { key: 'NEW', label: 'New' },
          { key: 'CONVERTED', label: 'Converted' },
        ]}
        currentStage="NEW"
      >
        <div>Body</div>
      </RecordForm>,
    );

    expect(screen.queryByRole('button', { name: /delete/i })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /edit/i }));
    expect(screen.getByRole('button', { name: /save/i })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /discard/i }));
    expect(onDiscard).toHaveBeenCalledTimes(1);
  });

  it('marks current step in StatusPipeline', () => {
    render(
      <StatusPipeline
        stages={[
          { key: 'DRAFT', label: 'Draft' },
          { key: 'ACTIVE', label: 'Active' },
        ]}
        currentStage="ACTIVE"
      />,
    );
    expect(screen.getByText('Active')).toHaveAttribute('aria-current', 'step');
  });

  it('renders standalone Pagination with zero-based page navigation', async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();

    render(
      <Pagination
        page={1}
        pageSize={10}
        totalItems={35}
        totalPages={4}
        onPageChange={onPageChange}
      />,
    );

    expect(screen.getByText('Page 2 / 4')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /previous page/i }));
    expect(onPageChange).toHaveBeenCalledWith(0);
    await user.click(screen.getByRole('button', { name: /next page/i }));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });

  it('supports keyboard activation on clickable Calendar agenda items', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();

    render(
      <Calendar
        date="2026-12-26"
        onDateChange={() => {}}
        view="agenda"
        events={[
          {
            id: 'ev-1',
            title: 'Aarav Patel',
            lane: 'Instructor A',
            fromAt: '2026-12-26T09:00:00+05:30',
            toAt: '2026-12-26T10:00:00+05:30',
            kind: 'lesson',
            onClick,
          },
        ]}
      />,
    );

    const item = screen.getByRole('button', { name: /aarav patel/i });
    item.focus();
    await user.keyboard('{Enter}');
    expect(onClick).toHaveBeenCalledTimes(1);
    await user.keyboard(' ');
    expect(onClick).toHaveBeenCalledTimes(2);
  });
});
