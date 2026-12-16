import { View } from "react-native";

import { Text } from "@/components/ui/text";

/** Placeholder until the tab's design is ready. */
export function EmptyTab({ title }: { title: string }) {
  return (
    <View className="flex-1 items-center justify-center bg-white">
      <Text className="text-base text-neutral-500">{title}</Text>
    </View>
  );
}
