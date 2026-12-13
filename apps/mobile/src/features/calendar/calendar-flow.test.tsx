import {
  fireEvent, renderRouter, screen, waitFor, within,
} from 'expo-router/testing-library';
import { dayInZone } from '@/features/today/today-groups';
import { changeLanguage } from '@/lib/i18n';
import { formatMonth } from '@/lib/i18n/format';
import {
  FakeApi, MemoryTokenStore,
} from '@/test-support/fake-api';
import {
  monthOf, shiftMonth,
} from './month-grid';

const mockFake = new FakeApi();
const mockStore = new MemoryTokenStore();

jest.mock('@/lib/api/client', () => jest.requireActual<typeof import('@/test-support/mock-client')>(
  '@/test-support/mock-client',
).mockClientModule(mockFake, mockStore));

// See the auth flow tests: the first navigation transforms the real layouts on a cold runner.
jest.setTimeout(15_000);

const HOUR_MS = 3_600_000;

/** The fake's households live in Paris; the calendar files completions under its days. */
const ZONE = 'Europe/Paris';

/** A routine whose own schedule plans nothing soon, so each test places its occurrences itself. */
function routineOn (
  tankId: number,
  name: string,
  userId: number,
  showInCalendar = true,
): ReturnType<typeof mockFake.routines.addRoutine> {
  return mockFake.routines.addRoutine(tankId, {
    name,
    rrule: 'FREQ=YEARLY;BYHOUR=9;BYMINUTE=0',
    dtstart: `${new Date(Date.now() + 200 * 24 * HOUR_MS).toISOString().slice(0, 10)}T09:00`,
    createdBy: userId,
    showInCalendar,
  });
}

function signIn (): { householdId: number;
  userId: number } {
  mockStore.value = mockFake.seedSignedIn('Camille');

  return {
    householdId: mockFake.householdOf('Camille').id,
    userId: mockFake.accountNamed('Camille').id,
  };
}

/** Noon UTC on a day is that same day in Paris, whatever the season. */
const noonOf = (day: string): Date => new Date(`${day}T12:00:00.000Z`);

describe('Calendar', () => {
  const today = dayInZone(new Date(), ZONE);
  const month = monthOf(today);
  const previousMonth = shiftMonth(month, -1);
  // Any other day of this month, to tap an empty one.
  const otherDay = `${month}-${today.endsWith('-01') ? '02' : '01'}`;

  beforeAll(() => {
    renderRouter({ index: () => null }).unmount();
  }, 60_000);

  beforeEach(async () => {
    jest.restoreAllMocks();
    mockFake.reset();
    mockStore.value = null;
    jest.requireMock<{ mockRebuild: () => void }>('@/lib/api/client').mockRebuild();
    await changeLanguage('fr');
  });

  it('shows what the household did, month by month, on the routines shown in the calendar', async () => {
    const { householdId, userId } = signIn();
    const salon = mockFake.tanks.addTank(householdId, { name: 'Salon' });
    const nano = mockFake.tanks.addTank(householdId, { name: 'Nano' });
    const waterChange = routineOn(salon.id, 'Changement d’eau', userId);
    const feeding = routineOn(salon.id, 'Nourrissage', userId, false);
    const misting = routineOn(nano.id, 'Brumisation', userId);
    mockFake.routines.addOccurrence(waterChange, noonOf(today), 'DONE', userId);
    mockFake.routines.addOccurrence(misting, new Date(noonOf(today).getTime() - HOUR_MS), 'DONE', userId);
    // Not on the calendar: a routine kept out of it, and one skipped rather than done.
    mockFake.routines.addOccurrence(feeding, noonOf(today), 'DONE', userId);
    mockFake.routines.addOccurrence(misting, noonOf(otherDay), 'SKIPPED', userId);
    const lastMonth = mockFake.routines.addOccurrence(misting, noonOf(`${previousMonth}-15`), 'DONE', userId);
    renderRouter('./app', { initialUrl: '/' });

    fireEvent.press(await screen.findByText('Calendrier'));
    expect(await screen.findByTestId(`calendar-day-${today}-count`)).toBeTruthy();
    expect(screen).toHavePathname('/calendar');
    expect(screen.getByTestId('calendar-month').props.children).toBe(formatMonth(month, 'fr'));
    expect(screen.getByTestId(`calendar-day-${today}-count`).props.children).toBe(2);
    expect(screen.queryByTestId(`calendar-day-${otherDay}-count`)).toBeNull();

    // The whole month is listed day by day, in completion order.
    const list = within(screen.getByTestId(`calendar-list-${today}`));
    expect(list.getAllByText(/^(Brumisation|Changement d’eau)$/).map((node) => node.props.children))
      .toEqual(['Brumisation', 'Changement d’eau']);
    expect(list.getAllByText(/ · Nano$/).length).toBe(1);
    expect(list.getAllByText('Fait par Camille').length).toBe(2);
    expect(screen.queryByText('Nourrissage')).toBeNull();
    expect(screen.getByText('Touche un jour pour ne voir que celui-ci.')).toBeTruthy();

    // A day on its own, then back to the whole month.
    fireEvent.press(screen.getByTestId(`calendar-day-${otherDay}`));
    expect(await screen.findByText('Rien de fait ce jour-là.')).toBeTruthy();
    expect(screen.queryByTestId(`calendar-list-${today}`)).toBeNull();
    fireEvent.press(screen.getByTestId(`calendar-day-${otherDay}`));
    expect(await screen.findByTestId(`calendar-list-${today}`)).toBeTruthy();

    fireEvent.press(screen.getByTestId('calendar-previous'));
    expect(await screen.findByTestId(`calendar-day-${previousMonth}-15-count`)).toBeTruthy();
    expect(screen.getByTestId('calendar-month').props.children).toBe(formatMonth(previousMonth, 'fr'));
    fireEvent.press(screen.getByTestId(`completion-${lastMonth.id}`));
    await waitFor(() => expect(screen).toHavePathname(`/tanks/${nano.id}/routines/${misting.id}`));
  });

  it('picks up a routine done from Today', async () => {
    const { householdId, userId } = signIn();
    const salon = mockFake.tanks.addTank(householdId, { name: 'Salon' });
    const waterChange = routineOn(salon.id, 'Changement d’eau', userId);
    const due = mockFake.routines.addOccurrence(waterChange, new Date(Date.now() - HOUR_MS), 'PENDING');
    renderRouter('./app', { initialUrl: '/calendar' });

    expect(await screen.findByTestId('calendar-empty')).toBeTruthy();
    fireEvent.press(screen.getByText('Aujourd’hui'));
    fireEvent.press(await screen.findByTestId(`today-${due.id}-done`));
    await waitFor(() => expect(due.status).toBe('DONE'));
    fireEvent.press(screen.getByText('Calendrier'));

    const doneDay = dayInZone(new Date(due.completedAt ?? ''), ZONE);
    expect(await screen.findByTestId(`calendar-day-${doneDay}-count`)).toBeTruthy();
    expect(screen.queryByTestId('calendar-empty')).toBeNull();
  });

  it('offers a retry when the month cannot be loaded, and speaks English', async () => {
    await changeLanguage('en');
    signIn();
    mockFake.failing = /\/completions$/;
    renderRouter('./app', { initialUrl: '/calendar' });

    // The query retries once before giving up.
    expect(await screen.findByText('The calendar could not be loaded.', {}, { timeout: 4000 })).toBeTruthy();
    mockFake.failing = null;
    fireEvent.press(screen.getByText('Try again'));

    expect(await screen.findByText('No routine done this month.')).toBeTruthy();
    expect(screen.getByTestId('calendar-month').props.children).toBe(formatMonth(month, 'en'));
  });
});
