import Ionicons from '@expo/vector-icons/Ionicons';
import {
  Image, StyleSheet, View,
} from 'react-native';
import {
  radius, useTheme,
} from '@/theme';

export interface SpeciesThumbnailProps {
  /** The catalogue photo's URL, or null when the species has none. */
  url: string | null;
  kind: 'animal' | 'plant';
  size?: number;
  testID?: string;
}

/** A species' catalogue photo, square; a fish or a leaf in its place when there is none. */
export function SpeciesThumbnail ({
  url, kind, size = 48, testID,
}: SpeciesThumbnailProps): React.JSX.Element {
  const { colors } = useTheme();
  const box = {
    width: size,
    height: size,
  };

  return url ? (
    <Image
      accessibilityIgnoresInvertColors
      source={{ uri: url }}
      style={[styles.frame, box]}
      testID={testID}
    />
  ) : (
    <View
      style={[styles.frame, styles.placeholder, box, { backgroundColor: colors.lagonVeil }]}
      testID={testID === undefined ? undefined : `${testID}-placeholder`}
    >
      <Ionicons color={colors.lagon} name={kind === 'animal' ? 'fish-outline' : 'leaf-outline'} size={size / 2} />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { borderRadius: radius.sm },
  placeholder: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
