import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from '../App';

describe('CampusCharge End-to-End Student-to-Admin Workflow', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('completes 3-step student booking, reflects in Admin Dashboard, tests planner & timeline, and resets cleanly', () => {
    render(<App />);

    // Landing page displays new headline & actions
    expect(
      screen.getByRole('heading', { level: 1, name: /Smarter Charging\. Greener Campuses\./i })
    ).toBeInTheDocument();

    // Primary CTA opens 3-step Student Portal
    fireEvent.click(
      within(screen.getByRole('main')).getByRole('button', { name: /Request Charging/i })
    );
    expect(
      screen.getByRole('heading', { level: 1, name: /Request Campus Charging/i })
    ).toBeInTheDocument();

    // Step 1: Select Ola S1 Pro preset and verify vehicle-specific limit (0.75 kW)
    fireEvent.click(screen.getByRole('button', { name: /Ola S1 Pro/i }));
    fireEvent.click(screen.getByRole('button', { name: /Continue to Requirements/i }));

    // Step 2: Enter custom vehicle label
    const labelInput = screen.getByLabelText(/Vehicle Label \/ Tag/i);
    fireEvent.change(labelInput, { target: { value: 'Judges Test Scooter #99' } });
    fireEvent.click(screen.getByRole('button', { name: /Review & Request Slot/i }));

    // Step 3: Review effective power & submit
    expect(screen.getByText(/0\.75 kW limit/i)).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: /Request Simulated Charging Slot/i })
    );
    expect(screen.getByText('Judges Test Scooter #99')).toBeInTheDocument();

    const primaryNav = screen.getByRole('navigation', { name: 'Primary' });

    // Admin Dashboard shows the submitted request
    fireEvent.click(within(primaryNav).getByRole('button', { name: /Admin Dashboard/i }));
    expect(
      screen.getByRole('heading', { level: 1, name: /Administration Dashboard/i })
    ).toBeInTheDocument();
    expect(screen.getByText('Judges Test Scooter #99')).toBeInTheDocument();

    // Cancel request in Admin Dashboard
    const cancelButtons = screen.getAllByRole('button', { name: /Cancel CC-/i });
    expect(cancelButtons[0]).toBeDefined();
    if (cancelButtons[0]) {
      fireEvent.click(cancelButtons[0]);
    }

    // Allocation Engine shows visual bay timeline
    fireEvent.click(within(primaryNav).getByRole('button', { name: /Allocation Engine/i }));
    expect(
      screen.getByRole('heading', { level: 1, name: /Deterministic Allocation Engine/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/Visual Charging Bay Timeline/i)).toBeInTheDocument();

    // Infrastructure Planner shows presets, separated budgets & progressive disclosures
    fireEvent.click(within(primaryNav).getByRole('button', { name: /Infrastructure Planner/i }));
    expect(
      screen.getByRole('heading', { level: 1, name: /Smart Infrastructure Planner/i })
    ).toBeInTheDocument();
    expect(screen.getByText(/3 Scooter \+ 1 Car AC/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Medium Campus/i }));
    expect(screen.getByDisplayValue('100')).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: /User-Provided Estimates vs\. Planning Assumptions/i })
    );
    expect(screen.getByText(/User-Provided Campus Estimates \(Unverified\)/i)).toBeInTheDocument();

    // Sustainability shows equivalent travel km and non-zero lifecycle emissions notice
    fireEvent.click(within(primaryNav).getByRole('button', { name: /Sustainability/i }));
    expect(
      screen.getByRole('heading', { level: 1, name: /Sustainability & Grid Impact/i })
    ).toBeInTheDocument();
    expect(screen.getAllByText(/zero lifecycle emissions/i).length).toBeGreaterThanOrEqual(1);

    // Reset Demo Data modal confirmation removes user-added entry
    fireEvent.click(screen.getByRole('button', { name: /Reset Demo Data/i }));
    const dialog = screen.getByRole('dialog', { hidden: true });
    fireEvent.click(within(dialog).getByRole('button', { name: /Reset Demo Data/i, hidden: true }));

    fireEvent.click(within(primaryNav).getByRole('button', { name: /Admin Dashboard/i }));
    expect(screen.queryByText('Judges Test Scooter #99')).not.toBeInTheDocument();
  });

  it('recovers cleanly when corrupted localStorage JSON is present before app mount', () => {
    window.localStorage.setItem('campuscharge_v2_planner', '{invalid-json');
    window.localStorage.setItem('campuscharge_v2_requests', '[{"id":123,"status":"bad"}]');

    render(<App />);
    expect(
      screen.getByRole('heading', { level: 1, name: /Smarter Charging\. Greener Campuses\./i })
    ).toBeInTheDocument();
  });
});
