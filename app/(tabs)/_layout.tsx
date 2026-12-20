import { Tabs } from 'expo-router';
import { Crosshair, Layers, LayoutDashboard, Menu, Radar } from 'lucide-react-native';
import { HeaderActions } from '@/components/HeaderActions';
import { ProjectSwitcher } from '@/components/ProjectSwitcher';
import { useColors } from '@/theme/ThemeProvider';
import { fonts } from '@/theme/tokens';

export default function TabsLayout() {
  const c = useColors();
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: c.background },
        headerShadowVisible: false,
        headerTitle: () => <ProjectSwitcher />,
        headerTitleAlign: 'left',
        headerRight: () => <HeaderActions />,
        tabBarActiveTintColor: c.primary,
        tabBarInactiveTintColor: c.mutedForeground,
        tabBarStyle: { backgroundColor: c.background, borderTopColor: c.border },
        tabBarLabelStyle: { fontFamily: fonts.sansMedium, fontSize: 11 },
        sceneStyle: { backgroundColor: c.background },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{ title: 'Dashboard', tabBarIcon: ({ color, size }) => <LayoutDashboard color={color} size={size} /> }}
      />
      <Tabs.Screen
        name="targets"
        options={{ title: 'Targets', tabBarIcon: ({ color, size }) => <Crosshair color={color} size={size} /> }}
      />
      <Tabs.Screen
        name="scans"
        options={{ title: 'Scans', tabBarIcon: ({ color, size }) => <Radar color={color} size={size} /> }}
      />
      <Tabs.Screen
        name="surface"
        options={{ title: 'Surface', tabBarIcon: ({ color, size }) => <Layers color={color} size={size} /> }}
      />
      <Tabs.Screen
        name="more"
        options={{ title: 'More', tabBarIcon: ({ color, size }) => <Menu color={color} size={size} /> }}
      />
    </Tabs>
  );
}
