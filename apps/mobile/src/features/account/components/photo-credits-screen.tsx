import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, View,
} from 'react-native';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { SpeciesThumbnail } from '@/components/ui/species-thumbnail';
import { Surface } from '@/components/ui/surface';
import {
  space, useTheme,
} from '@/theme';
import {
  type PhotoCredit, usePhotoCredits,
} from '../hooks/use-photo-credits';
import { creditLine } from '../credit-line';

function CreditRow ({ credit }: { credit: PhotoCredit }): React.JSX.Element {
  const { t } = useTranslation();
  const line = creditLine(credit.image);
  const source = credit.image.sourceUrl;
  const testID = `credit-${credit.kind}-${credit.speciesId}`;

  return (
    <View style={styles.row} testID={testID}>
      <SpeciesThumbnail kind={credit.kind === 'ANIMAL' ? 'animal' : 'plant'} size={56} url={credit.image.url} />
      <View style={styles.text}>
        <AppText variant="heading">{credit.commonName}</AppText>
        {credit.commonName === credit.scientificName ? null : (
          <AppText style={styles.scientific} tone="soft" variant="caption">{credit.scientificName}</AppText>
        )}
        <AppText tone="soft" variant="caption">{line ?? t('photoCredits.unknown')}</AppText>
        {source === null ? null : (
          <Pressable
            accessibilityHint={source}
            accessibilityRole="link"
            hitSlop={space.sm}
            onPress={() => void Linking.openURL(source)}
            testID={`${testID}-source`}
          >
            <AppText tone="lagon" variant="caption">{t('photoCredits.source')}</AppText>
          </Pressable>
        )}
      </View>
    </View>
  );
}

/** The photos of the catalogue and the credit their licences require. */
export function PhotoCreditsScreen (): React.JSX.Element {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const credits = usePhotoCredits();
  const rows = credits.data?.pages.flatMap((page) => page.data) ?? [];

  return (
    <Screen testID="photo-credits-screen">
      <Stack.Screen options={{ title: t('photoCredits.title') }} />
      <ScrollView contentContainerStyle={styles.content}>
        <AppText tone="soft">{t('photoCredits.intro')}</AppText>
        {credits.isPending ? <ActivityIndicator color={colors.lagon} /> : null}
        {credits.isError ? (
          <Surface>
            <AppText tone="ambre">{t('photoCredits.error')}</AppText>
            <Button label={t('common.retry')} onPress={() => void credits.refetch()} variant="soft" />
          </Surface>
        ) : null}
        {credits.isSuccess && rows.length === 0 ? <AppText tone="soft">{t('photoCredits.empty')}</AppText> : null}
        {rows.length > 0 ? (
          <Surface>
            {rows.map((credit) => <CreditRow credit={credit} key={`${credit.kind}-${credit.speciesId}`} />)}
          </Surface>
        ) : null}
        {credits.hasNextPage ? (
          <Button
            label={t('photoCredits.more')}
            loading={credits.isFetchingNextPage}
            onPress={() => void credits.fetchNextPage()}
            testID="photo-credits-more"
            variant="soft"
          />
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: space.lg,
    paddingBottom: space.xxl,
  },
  row: {
    flexDirection: 'row',
    gap: space.md,
    paddingVertical: space.sm,
  },
  text: {
    flex: 1,
    gap: space.xs,
  },
  scientific: { fontStyle: 'italic' },
});
