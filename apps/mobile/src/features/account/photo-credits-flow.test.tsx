import { Linking } from 'react-native';
import {
  fireEvent, renderRouter, screen, waitFor,
} from 'expo-router/testing-library';
import { changeLanguage } from '@/lib/i18n';
import {
  FakeApi, MemoryTokenStore,
} from '@/test-support/fake-api';
import { STORAGE_URL } from '@/test-support/fake-tanks';

const mockFake = new FakeApi();
const mockStore = new MemoryTokenStore();

jest.mock('@/lib/api/client', () => jest.requireActual<typeof import('@/test-support/mock-client')>(
  '@/test-support/mock-client',
).mockClientModule(mockFake, mockStore));

// See the auth flow tests: the first navigation transforms the real layouts on a cold runner.
jest.setTimeout(15_000);

function speciesId (commonName: string): number {
  return mockFake.tanks.species.find((species) => species.commonName === commonName)?.id ?? 0;
}

describe('Photo credits', () => {
  beforeAll(() => {
    renderRouter({ index: () => null }).unmount();
  }, 60_000);

  beforeEach(async () => {
    jest.restoreAllMocks();
    mockFake.reset();
    mockStore.value = mockFake.seedSignedIn('Camille');
    jest.requireMock<{ mockRebuild: () => void }>('@/lib/api/client').mockRebuild();
    await changeLanguage('fr');
  });

  it('opens from the account and credits every catalogue photo', async () => {
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(true);
    renderRouter('./app', { initialUrl: '/account' });

    fireEvent.press(await screen.findByTestId('account-photo-credits'));

    const betta = `credit-ANIMAL-${speciesId('Combattant')}`;
    const anubias = `credit-PLANT-${speciesId('Anubias nain')}`;
    expect(await screen.findByTestId(betta)).toBeTruthy();
    expect(screen).toHavePathname('/account/photo-credits');
    expect(screen.getByText('© Henryk Niestrój · CC BY 4.0')).toBeTruthy();
    expect(screen.getByText('Betta splendens')).toBeTruthy();
    // A photo whose credit was never filled in says so, and has no source to open.
    expect(screen.getByTestId(anubias)).toBeTruthy();
    expect(screen.getByText('Auteur et licence non renseignés')).toBeTruthy();
    expect(screen.queryByTestId(`${anubias}-source`)).toBeNull();
    // Species without a photo owe nobody anything.
    expect(screen.queryByText('Néon bleu')).toBeNull();
    expect(screen.queryByTestId('photo-credits-more')).toBeNull();

    fireEvent.press(screen.getByTestId(`${betta}-source`));
    expect(openURL).toHaveBeenCalledWith('https://commons.wikimedia.org/wiki/File:Betta.jpg');
  });

  it('loads the next page on demand', async () => {
    // Required here rather than imported: the hook pulls in the client, which must not be built
    // before the fake it is mocked with.
    const { PHOTO_CREDITS_PAGE_SIZE } = jest.requireActual<typeof import('./hooks/use-photo-credits')>(
      './hooks/use-photo-credits',
    );

    for (let index = 0; index < PHOTO_CREDITS_PAGE_SIZE; index += 1) {
      mockFake.tanks.species.push({
        id: 10_000 + index,
        kind: 'plants',
        scientificName: `Zplant ${String(index).padStart(2, '0')}`,
        commonName: `Zplant ${String(index).padStart(2, '0')}`,
        animalGroup: 'FISH',
        image: {
          url: `${STORAGE_URL}catalogue/plants/${index}.jpg`,
          author: 'A',
          license: 'CC0',
          sourceUrl: null,
        },
      });
    }
    renderRouter('./app', { initialUrl: '/account/photo-credits' });

    expect(await screen.findByText('Zplant 47')).toBeTruthy();
    expect(screen.queryByText('Zplant 49')).toBeNull();
    fireEvent.press(screen.getByTestId('photo-credits-more'));

    expect(await screen.findByText('Zplant 49')).toBeTruthy();
    await waitFor(() => expect(screen.queryByTestId('photo-credits-more') === null).toBe(true));
  });

  it('offers a retry when the credits cannot be loaded, and speaks English', async () => {
    await changeLanguage('en');
    mockFake.failing = /\/photo-credits$/;
    renderRouter('./app', { initialUrl: '/account/photo-credits' });

    expect(await screen.findByText('The credits could not be loaded.')).toBeTruthy();
    mockFake.failing = null;
    fireEvent.press(screen.getByText('Try again'));

    expect(await screen.findByText('© Henryk Niestrój · CC BY 4.0')).toBeTruthy();
    expect(screen.getAllByText('View the source').length).toBe(1);
  });
});
