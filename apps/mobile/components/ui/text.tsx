import { Text as RNText, type TextProps as RNTextProps } from "react-native";

const FONT_CLASS = {
  regular: "font-sans",
  medium: "font-sans-medium",
  bold: "font-sans-bold",
} as const;

export type TextProps = RNTextProps & { weight?: keyof typeof FONT_CLASS };

/** Text in the app's Arabic font. React Native has no font inheritance, so use this everywhere. */
export function Text({ weight = "regular", className = "", ...props }: TextProps) {
  return <RNText className={`${FONT_CLASS[weight]} ${className}`} {...props} />;
}
