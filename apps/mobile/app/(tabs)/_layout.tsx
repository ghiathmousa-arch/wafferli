import { Tabs } from "expo-router/js-tabs";

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        // No icons until the design is ready.
        tabBarIconStyle: { display: "none" },
        tabBarLabelPosition: "beside-icon",
        tabBarLabelStyle: { fontFamily: "Cairo_600SemiBold", fontSize: 12 },
        tabBarActiveTintColor: "#5B21B6",
        tabBarInactiveTintColor: "#6B6480",
      }}
    >
      <Tabs.Screen name="index" options={{ title: "الرئيسية" }} />
      <Tabs.Screen name="shops" options={{ title: "المحلات" }} />
      <Tabs.Screen name="account" options={{ title: "الحساب" }} />
    </Tabs>
  );
}
