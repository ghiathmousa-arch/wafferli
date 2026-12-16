import { Tabs } from "expo-router/js-tabs";

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        // No icons until the design is ready.
        tabBarIconStyle: { display: "none" },
        tabBarLabelPosition: "beside-icon",
        tabBarLabelStyle: { fontFamily: "NotoSansArabic_500Medium", fontSize: 13 },
      }}
    >
      <Tabs.Screen name="index" options={{ title: "الرئيسية" }} />
      <Tabs.Screen name="shops" options={{ title: "المحلات" }} />
      <Tabs.Screen name="account" options={{ title: "الحساب" }} />
    </Tabs>
  );
}
