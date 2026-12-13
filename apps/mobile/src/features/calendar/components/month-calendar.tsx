import { useTranslation } from 'react-i18next';
import {
  Pressable, StyleSheet, View,
} from 'react-native';
import { AppText } from '@/components/ui/app-text';
import {
  formatDayHeading, weekdayInitials,
} from '@/lib/i18n/format';
import {
  radius, space, useTheme,
} from '@/theme';
import {
  type Completion, monthWeeks,
} from '../month-grid';

export interface MonthCalendarProps {
  /** `YYYY-MM`. */
  month: string;
  days: ReadonlyMap<string, Completion[]>;
  /** `YYYY-MM-DD` in the household's zone. */
  today: string;
  selected: string | null;
  onSelect: (day: string) => void;
}

interface DayCellProps {
  day: string;
  count: number;
  isToday: boolean;
  isSelected: boolean;
  onPress: () => void;
}

function DayCell ({
  day, count, isToday, isSelected, onPress,
}: DayCellProps): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const { colors } = useTheme();
  const heading = formatDayHeading(day, i18n.language);
  let background = 'transparent';

  if (isSelected) {
    background = colors.lagon;
  } else if (count > 0) {
    background = colors.mousseVeil;
  }

  return (
    <Pressable
      accessibilityLabel={count > 0 ? t('calendar.dayDone', {
        day: heading,
        count,
      }) : heading}
      accessibilityRole="button"
      accessibilityState={{ selected: isSelected }}
      onPress={onPress}
      style={[styles.cell, {
        backgroundColor: background,
        borderColor: isToday ? colors.lagon : 'transparent',
      }]}
      testID={`calendar-day-${day}`}
    >
      <AppText tone={isSelected ? 'onLagon' : 'default'} variant="strong">{Number(day.slice(8))}</AppText>
      {count > 0 ? (
        <AppText testID={`calendar-day-${day}-count`} tone={isSelected ? 'onLagon' : 'mousse'} variant="caption">
          {count}
        </AppText>
      ) : null}
    </Pressable>
  );
}

/** A month from Monday to Sunday; the days something was done carry how many routines. */
export function MonthCalendar ({
  month, days, today, selected, onSelect,
}: MonthCalendarProps): React.JSX.Element {
  const { i18n } = useTranslation();

  return (
    <View style={styles.grid}>
      <View style={styles.week}>
        {weekdayInitials(i18n.language).map((initial, index) => (
          // The initials repeat (M, M): their position is their identity.
          <AppText key={index} style={styles.weekday} tone="soft" variant="caption">{initial}</AppText>
        ))}
      </View>
      {monthWeeks(month).map((week) => (
        <View key={week.find((day) => day !== null) ?? month} style={styles.week}>
          {week.map((day, index) => (day === null ? (
            <View key={`pad-${index}`} style={styles.cell} />
          ) : (
            <DayCell
              count={days.get(day)?.length ?? 0}
              day={day}
              isSelected={day === selected}
              isToday={day === today}
              key={day}
              onPress={() => onSelect(day)}
            />
          )))}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { gap: space.xs },
  week: {
    flexDirection: 'row',
    gap: space.xs,
  },
  weekday: {
    flex: 1,
    textAlign: 'center',
  },
  cell: {
    flex: 1,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm,
    borderWidth: 2,
  },
});
