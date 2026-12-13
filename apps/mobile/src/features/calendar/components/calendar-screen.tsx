import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, View,
} from 'react-native';
import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { Screen } from '@/components/ui/screen';
import { Surface } from '@/components/ui/surface';
import { useCurrentHousehold } from '@/features/households/hooks/use-households';
import { dayInZone } from '@/features/today/today-groups';
import {
  formatDayHeading, formatMonth,
} from '@/lib/i18n/format';
import {
  space, useTheme,
} from '@/theme';
import { useCompletions } from '../hooks/use-completions';
import {
  groupByDay, monthOf, shiftMonth,
} from '../month-grid';
import { CompletionRow } from './completion-row';
import { MonthCalendar } from './month-calendar';

interface MonthProps {
  householdId: number;
  timeZone: string;
  month: string;
  today: string;
  selected: string | null;
  onSelect: (day: string) => void;
}

/** The grid, then what was done: on the selected day, or over the whole month day by day. */
function Month ({
  householdId, timeZone, month, today, selected, onSelect,
}: MonthProps): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const completions = useCompletions(householdId, month);

  if (completions.isPending) {
    return <ActivityIndicator color={colors.lagon} size="large" />;
  }

  if (completions.isError) {
    return (
      <Surface>
        <AppText tone="ambre">{t('calendar.error')}</AppText>
        <Button label={t('common.retry')} onPress={() => void completions.refetch()} variant="soft" />
      </Surface>
    );
  }

  const days = groupByDay(completions.data, month, timeZone);
  const shown = selected === null ? [...days.entries()] : [[selected, days.get(selected) ?? []] as const];

  return (
    <>
      <Surface>
        <MonthCalendar days={days} month={month} onSelect={onSelect} selected={selected} today={today} />
      </Surface>
      {days.size === 0 ? (
        <Surface testID="calendar-empty">
          <AppText>{t('calendar.emptyMonth')}</AppText>
        </Surface>
      ) : null}
      {days.size > 0 && selected === null ? (
        <AppText tone="soft" variant="caption">{t('calendar.hint')}</AppText>
      ) : null}
      {days.size > 0 || selected !== null ? shown.map(([day, rows]) => (
        <Surface key={day} testID={`calendar-list-${day}`}>
          <AppText accessibilityRole="header" tone="soft" variant="label">
            {formatDayHeading(day, i18n.language)}
          </AppText>
          {rows.length === 0 ? <AppText tone="soft">{t('calendar.emptyDay')}</AppText> : null}
          {rows.map((completion) => (
            <CompletionRow completion={completion} key={completion.id} timeZone={timeZone} />
          ))}
        </Surface>
      )) : null}
    </>
  );
}

/** What the household did, month by month, across its tanks. */
export function CalendarScreen (): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const current = useCurrentHousehold();
  const household = current.household;
  const timeZone = household?.timezone ?? 'UTC';
  const today = dayInZone(new Date(), timeZone);
  const [month, setMonth] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const shownMonth = month ?? monthOf(today);
  const completions = useCompletions(household?.id ?? null, shownMonth);

  const go = (delta: number): void => {
    setMonth(shiftMonth(shownMonth, delta));
    setSelected(null);
  };

  return (
    <Screen testID="calendar-screen">
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={(
          <RefreshControl
            colors={[colors.lagon]}
            onRefresh={() => void completions.refetch()}
            refreshing={completions.isRefetching}
            tintColor={colors.lagon}
          />
        )}
      >
        <View style={styles.header}>
          <AppText tone="lagon" variant="label">{t('calendar.eyebrow')}</AppText>
          <View style={styles.monthRow}>
            <Pressable
              accessibilityLabel={t('calendar.previous')}
              accessibilityRole="button"
              hitSlop={space.sm}
              onPress={() => go(-1)}
              testID="calendar-previous"
            >
              <Ionicons color={colors.lagon} name="chevron-back" size={28} />
            </Pressable>
            <AppText accessibilityRole="header" style={styles.monthTitle} testID="calendar-month" variant="title">
              {formatMonth(shownMonth, i18n.language)}
            </AppText>
            <Pressable
              accessibilityLabel={t('calendar.next')}
              accessibilityRole="button"
              hitSlop={space.sm}
              onPress={() => go(1)}
              testID="calendar-next"
            >
              <Ionicons color={colors.lagon} name="chevron-forward" size={28} />
            </Pressable>
          </View>
        </View>
        {current.isPending ? <ActivityIndicator color={colors.lagon} size="large" /> : null}
        {current.isError ? (
          <Surface>
            <AppText tone="ambre">{t('household.error')}</AppText>
            <Button label={t('common.retry')} onPress={current.refetch} variant="soft" />
          </Surface>
        ) : null}
        {!current.isPending && !current.isError && !household ? (
          <Surface>
            <AppText>{t('calendar.noHousehold')}</AppText>
          </Surface>
        ) : null}
        {household ? (
          <Month
            householdId={household.id}
            month={shownMonth}
            onSelect={(day) => setSelected(day === selected ? null : day)}
            selected={selected}
            timeZone={timeZone}
            today={today}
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
  header: { gap: space.sm },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
  },
  monthTitle: {
    flex: 1,
    textAlign: 'center',
    textTransform: 'capitalize',
  },
});
