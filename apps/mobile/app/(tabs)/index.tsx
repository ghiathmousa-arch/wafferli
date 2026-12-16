import { useQuery } from "@tanstack/react-query";
import { ERRORS } from "@wafferli/shared";
import { ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Text } from "@/components/ui/text";
import { api } from "@/lib/api";
import { API_URL } from "@/lib/api/config";

// Temporary setup check (phase 0). Replaced by the designed home screen in 3.2.
export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const health = useQuery({
    queryKey: ["health"],
    queryFn: () => api.request<{ db: string }>("/health"),
  });
  const checks = [
    { label: "الحزمة المشتركة", value: ERRORS.NOT_FOUND ? "موصولة" : "مو موصولة" },
    { label: "عنوان السيرفر", value: API_URL },
    {
      label: "الاتصال بالسيرفر",
      value: health.isPending
        ? "عم نجرّب..."
        : health.isError
          ? health.error.message
          : `موصول (القاعدة: ${health.data.data.db})`,
    },
  ];

  return (
    <ScrollView className="flex-1 bg-brand-50" contentContainerStyle={{ paddingTop: insets.top }}>
      <View className="gap-4 p-6">
        <Text weight="bold" className="text-h2 text-brand-500">
          أهلاً بوفرلي
        </Text>
        <Text className="text-body text-ink">
          شاشة تجربة: العربي من اليمين لليسار، والمربعات لازم تبلّش برقم ١ من اليمين.
        </Text>

        <View className="flex-row gap-3">
          {["١", "٢", "٣"].map((n) => (
            <View
              key={n}
              className="h-16 flex-1 items-center justify-center rounded-md bg-brand-100"
            >
              <Text weight="bold" className="text-price text-brand-700">
                {n}
              </Text>
            </View>
          ))}
        </View>

        {checks.map(({ label, value }) => (
          <View key={label} className="border-s-4 border-brand-500 bg-surface p-3 ps-4">
            <Text weight="medium" className="text-body-sm text-ink-muted">
              {label}
            </Text>
            <Text className="text-body text-ink">{value}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
}
