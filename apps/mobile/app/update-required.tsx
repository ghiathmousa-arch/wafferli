import { View } from "react-native";
import { Text } from "@/components/ui/text";

/** Placeholder until the forced update screen is designed. It has no way back on purpose. */
export default function UpdateRequiredScreen() {
  return (
    <View className="flex-1 items-center justify-center gap-2 bg-brand-50 p-6">
      <Text weight="bold" className="text-h2 text-ink">
        في نسخة جديدة من وفرلي
      </Text>
      <Text className="text-center text-body text-ink-muted">لازم تحدّث التطبيق حتى تكمّل.</Text>
    </View>
  );
}
