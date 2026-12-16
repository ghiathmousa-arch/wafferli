import { View } from "react-native";

import { Text } from "@/components/ui/text";

/** Placeholder until the tab's design is ready. */
export function EmptyTab({ title }: { title: string }) {
  return (
    <View className="flex-1 items-center justify-center bg-brand-50">
      <Text className="text-body text-ink-muted">{title}</Text>
    </View>
  );
}
