import { Text, TextInput } from 'react-native';

export const APP_FONT_KEY = 'antalks.font.family';
export const APP_FONTS = [
  { label: 'System', value: 'System' },
  { label: 'Serif', value: 'serif' },
  { label: 'Monospace', value: 'monospace' },
  { label: 'Noto Nastaliq Urdu', value: 'NotoNastaliqUrdu_400Regular' },
] as const;

export function applyAppFont(fontFamily: string) {
  const textComponent = Text as typeof Text & { defaultProps?: Record<string, unknown> };
  const inputComponent = TextInput as typeof TextInput & { defaultProps?: Record<string, unknown> };
  textComponent.defaultProps = { ...textComponent.defaultProps, style: [textComponent.defaultProps?.style, { fontFamily }] };
  inputComponent.defaultProps = { ...inputComponent.defaultProps, style: [inputComponent.defaultProps?.style, { fontFamily }] };
}
