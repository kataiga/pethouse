import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import {
  Pressable, StyleSheet,
} from 'react-native';
import { AppText } from '@/components/ui/app-text';
import { formatTimeInZone } from '@/lib/i18n/format';
import { space } from '@/theme';
import type { Completion } from '../month-grid';

/** A routine done: what, on which tank, at what time and by whom; tap it for the routine. */
export function CompletionRow ({ completion, timeZone }: { completion: Completion;
  timeZone: string }): React.JSX.Element {
  const { t, i18n } = useTranslation();

  return (
    <Pressable
      accessibilityRole="link"
      onPress={() => router.push(`/tanks/${completion.tank.id}/routines/${completion.routine.id}`)}
      style={styles.row}
      testID={`completion-${completion.id}`}
    >
      <AppText variant="heading">{completion.routine.name}</AppText>
      <AppText tone="soft">
        {t('calendar.where', {
          time: formatTimeInZone(completion.completedAt ?? completion.scheduledFor, timeZone, i18n.language),
          tank: completion.tank.name,
        })}
      </AppText>
      {completion.completedBy ? (
        <AppText tone="soft" variant="caption">
          {t('calendar.by', { name: completion.completedBy.displayName })}
        </AppText>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    gap: space.xs,
    paddingVertical: space.xs,
  },
});
