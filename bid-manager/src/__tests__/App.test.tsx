import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { BidManagerApp } from '../App';
import { MockBidManagerApi } from '../api/mockClient';

function renderFreshApp() {
  const api = new MockBidManagerApi();
  render(<BidManagerApp api={api} />);
  return { api };
}

async function switchToPersona(user: ReturnType<typeof userEvent.setup>, optionValue: string) {
  await user.selectOptions(screen.getByLabelText(/view as/i), optionValue);
}

// WoodBlock's header chooses the section, so a test sets the address.
function openSection(hash: string) {
  act(() => {
    window.location.hash = hash;
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  });
}

describe('Bid Manager production frontend', () => {
  it('hides header sign-in repetition for guests and drives Participate -> Auth -> ParticipateModal -> Q&A unlock', async () => {
    const user = userEvent.setup();
    renderFreshApp();

    await screen.findByText('PTWN-2026-014');
    await switchToPersona(user, 'vendor:guest');

    // A visitor sees one way to sign in and no account line.
    expect(screen.queryByRole('region', { name: /account/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /sign in with your email/i })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: /macmillan pier floating dock piling replacement/i }));

    const summary = await screen.findByRole('region', { name: /solicitation summary/i });
    expect(within(summary).queryByText(/sign in with your email/i)).not.toBeInTheDocument();
    const participateBtn = within(summary).getByRole('button', { name: /^participate$/i });
    await user.click(participateBtn);

    const authDialog = await screen.findByRole('dialog', { name: /sign in with your email/i });
    expect(within(authDialog).getByText(/participate in PTWN-2026-014/i)).toBeInTheDocument();

    await user.type(within(authDialog).getByLabelText(/email address/i), 'estimator.harbor@gmail.com');
    await user.click(within(authDialog).getByRole('button', { name: /send sign-in code/i }));

    const fillBtn = await within(authDialog).findByRole('button', { name: /fill code/i });
    await user.click(fillBtn);
    await user.click(within(authDialog).getByRole('button', { name: /verify & sign in/i }));

    const participateDialog = await screen.findByRole('dialog', { name: /participate in PTWN-2026-014/i });
    await user.type(within(participateDialog).getByLabelText(/vendor \/ organization name/i), 'Provincetown Crane LLC');
    await user.click(within(participateDialog).getByRole('button', { name: /confirm participation/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    const updatedSummary = screen.getByRole('region', { name: /solicitation summary/i });
    expect(within(updatedSummary).getByText(/^participating$/i)).toBeInTheDocument();
    expect(within(updatedSummary).getByRole('button', { name: /withdraw/i })).toBeInTheDocument();
    expect(within(updatedSummary).getByText(/Provincetown Crane LLC · 1 team member/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /q&a forum/i }));
    const questionInput = await screen.findByLabelText(/ask a question/i);
    await user.type(questionInput, 'Can staging occur on the south float apron during off-peak hours?');
    await user.click(screen.getByRole('button', { name: /post question/i }));

    const postedQuestion = await screen.findByText(
      /can staging occur on the south float apron during off-peak hours\?/i
    );
    const article = postedQuestion.closest('article');
    expect(article).not.toBeNull();
    expect(within(article as HTMLElement).getByText('estimator.harbor@gmail.com')).toBeInTheDocument();
    expect(within(article as HTMLElement).getByText(/awaiting response/i)).toBeInTheDocument();
  });

  it('shows disabled Bid Closed control and locked tabs without Participate CTA on closed bids', async () => {
    const user = userEvent.setup();
    renderFreshApp();

    await screen.findByText('PTWN-2026-008');
    await switchToPersona(user, 'vendor:guest');

    await user.click(screen.getByRole('link', { name: /commercial wharf shore power pedestal upgrade/i }));

    const summary = await screen.findByRole('region', { name: /solicitation summary/i });
    const closedBtn = within(summary).getByRole('button', { name: /bid closed/i });
    expect(closedBtn).toBeDisabled();

    await user.click(screen.getByRole('button', { name: /q&a forum/i }));
    expect(screen.getByText(/q&a forum is closed/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^participate$/i })).not.toBeInTheDocument();
  });

  it('supports Admin Users Control Panel email edits, Vendors directory, and packaged Announcement delivery', async () => {
    const user = userEvent.setup();
    renderFreshApp();

    await screen.findByText('PTWN-2026-014');

    // Open Users Control Panel and change an existing user's email
    openSection('#users');
    expect(await screen.findByRole('heading', { name: /users control panel/i })).toBeInTheDocument();

    const row = screen.getByText('elena@capemarine.com').closest('tr');
    expect(row).not.toBeNull();
    await user.click(within(row as HTMLElement).getByRole('button', { name: /edit \/ change email/i }));

    const userDialog = await screen.findByRole('dialog', { name: /edit \/ reset user email/i });
    const emailInput = within(userDialog).getByLabelText(/email address/i);
    await user.clear(emailInput);
    await user.type(emailInput, 'elena.updated@capemarine.com');
    await user.click(within(userDialog).getByRole('button', { name: /save user changes/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(await screen.findByText('elena.updated@capemarine.com')).toBeInTheDocument();

    // Check Vendors directory reflects updated email under Cape Marine & Pile Co.
    openSection('#vendors');
    expect(await screen.findByRole('heading', { name: /vendors directory/i })).toBeInTheDocument();
    expect(screen.getByText('elena.updated@capemarine.com')).toBeInTheDocument();

    // Navigate to PTWN-2026-014, verify Q-01 shows updated email, and send an Announcement
    openSection('#bids');
    await user.click(await screen.findByRole('link', { name: /macmillan pier floating dock piling replacement/i }));
    await user.click(await screen.findByRole('button', { name: /q&a forum/i }));
    const q01Article = (await screen.findByText('Q-01')).closest('article');
    expect(q01Article).not.toBeNull();
    expect(within(q01Article as HTMLElement).getByText('elena.updated@capemarine.com')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /announcements/i }));
    await user.click(screen.getByRole('button', { name: /\+ new announcement/i }));

    const annDialog = await screen.findByRole('dialog', { name: /package announcement/i });
    await user.type(within(annDialog).getByLabelText(/subject/i), 'Revised Ferry Window Hours');
    await user.type(within(annDialog).getByLabelText(/announcement body/i), 'Updated tidal window begins 06:30 EST.');
    await user.click(within(annDialog).getByRole('button', { name: /send to/i }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(await screen.findByText('Revised Ferry Window Hours')).toBeInTheDocument();

    // Open Simulated Inbox from the preview controls and confirm packaged email arrived with updated user email
    await user.click(screen.getByRole('button', { name: /simulated inbox/i }));

    const inboxDialog = await screen.findByRole('dialog', { name: /simulated email inbox/i });
    expect(within(inboxDialog).getByText(/revised ferry window hours/i)).toBeInTheDocument();
    expect(within(inboxDialog).getAllByText(/elena\.updated@capemarine\.com/i).length).toBeGreaterThanOrEqual(1);
  });

  it('persists persona switches and mutations in memory when localStorage throws SecurityError', async () => {
    const getSpy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('Blocked by sandbox', 'SecurityError');
    });
    const setSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Blocked by sandbox', 'SecurityError');
    });

    try {
      const user = userEvent.setup();
      renderFreshApp();

      await screen.findByText('PTWN-2026-014');
      await switchToPersona(user, 'vendor:guest');

      expect(screen.getByRole('button', { name: /sign in with your email/i })).toBeInTheDocument();

      await switchToPersona(user, 'manager');
      await user.click(screen.getByRole('button', { name: /\+ new bid/i }));

      const newBidDialog = await screen.findByRole('dialog', { name: /create new solicitation/i });
      await user.type(within(newBidDialog).getByLabelText(/solicitation title/i), 'Sandbox Mode Pier Inspection');
      await user.click(within(newBidDialog).getByRole('button', { name: /create bid/i }));

      await waitFor(() => {
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });
      expect(await screen.findByRole('heading', { name: /sandbox mode pier inspection/i })).toBeInTheDocument();
    } finally {
      getSpy.mockRestore();
      setSpy.mockRestore();
    }
  });

  it('tells WoodBlock which screen is open and shares WoodBlock links', async () => {
    const visit = vi.fn();
    const writeText = vi.fn().mockResolvedValue(undefined);
    window.woodblock = { visit };
    try {
      const user = userEvent.setup();
      Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
      renderFreshApp();
      await screen.findByText('PTWN-2026-014');
      openSection('#bid/bid-ptwn-2026-014/requirements');
      await user.click(await screen.findByRole('button', { name: /q&a forum/i }));
      expect(visit).toHaveBeenCalledWith('bid/bid-ptwn-2026-014/qa');
      // WoodBlock accepts at most three parts of letters, digits and hyphens.
      expect(visit.mock.calls[0][0]).toMatch(/^[a-z0-9-]+(\/[a-z0-9-]+){0,2}$/i);

      await user.click(screen.getByRole('button', { name: /copy bid link/i }));
      expect(writeText).toHaveBeenCalledWith(
        `${window.location.origin}/woodblock/#/bid-manager/bid/bid-ptwn-2026-014`
      );
    } finally {
      delete window.woodblock;
    }
  });

  it('says what is wrong under the field', async () => {
    const user = userEvent.setup();
    renderFreshApp();
    await user.click(await screen.findByRole('button', { name: /\+ new bid/i }));
    const dialog = await screen.findByRole('dialog', { name: /create new solicitation/i });
    await user.click(within(dialog).getByRole('button', { name: /create bid/i }));
    const title = within(dialog).getByLabelText(/solicitation title/i);
    expect(title).toHaveAttribute('aria-invalid', 'true');
    expect(title).toHaveAccessibleDescription(/title are required/i);
  });
});
