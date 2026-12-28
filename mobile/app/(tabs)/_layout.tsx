import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { webAsset } from '../../src/api';
import { colors, type Icon } from '../../src/ui';

const mascotUri = webAsset('/tiki-ui/mascot-ai.jpg');

function tabIcon(name: Icon, activeName: Icon, activeColor = colors.blueDeep) {
  return ({ color, focused }: { color: ColorValue; focused: boolean }) => (
      <Ionicons
        name={focused ? activeName : name}
        size={23}
        color={focused ? activeColor : typeof color === 'string' ? color : colors.muted}
      />
  );
}

export default function BuyerTabs() {
  const insets = useSafeAreaInsets();
  const bottomPad = Math.max(insets.bottom, 8);
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        animation: 'none',
        tabBarActiveTintColor: colors.blueDeep,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          height: 54 + bottomPad,
          borderTopColor: colors.line,
          borderTopWidth: StyleSheet.hairlineWidth,
          backgroundColor: colors.paper,
          paddingTop: 5,
          paddingBottom: bottomPad,
          elevation: 8,
        },
        tabBarLabelStyle: {
          fontWeight: '600',
          fontSize: 10.5,
          marginTop: 1,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Home',
          tabBarIcon: tabIcon('home-outline', 'home'),
        }}
      />
      <Tabs.Screen
        name="ai"
        options={{
          tabBarHideOnKeyboard: true,
          title: 'MIXI AI',
          tabBarIcon: ({ focused }) => (
            <View style={[tab.aiRing, focused && tab.aiRingActive]}>
              {mascotUri ? (
                <Image source={mascotUri} style={tab.aiAvatar} contentFit="cover" cachePolicy="memory-disk" />
              ) : (
                <Ionicons name="sparkles" size={16} color={colors.paper} />
              )}
            </View>
          ),
        }}
      />
      <Tabs.Screen
        name="mall"
        options={{
          title: 'Mall',
          tabBarActiveTintColor: colors.navy,
          tabBarIcon: tabIcon('bag-handle-outline', 'bag-handle', colors.navy),
        }}
      />
      <Tabs.Screen
        name="notifications"
        options={{
          title: 'Thông báo',
          tabBarIcon: tabIcon('notifications-outline', 'notifications'),
        }}
      />
      <Tabs.Screen
        name="account"
        options={{
          title: 'Tôi',
          tabBarIcon: tabIcon('person-outline', 'person'),
        }}
      />
    </Tabs>
  );
}

const tab = StyleSheet.create({
  aiRing: {
    width: 28,
    height: 28,
    borderRadius: 14,
    padding: 1.5,
    borderWidth: 1.5,
    borderColor: '#93C5FD',
    backgroundColor: colors.mist,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  aiRingActive: {
    borderColor: colors.blueDeep,
    borderWidth: 2,
    backgroundColor: colors.blue,
  },
  aiAvatar: {
    width: '100%',
    height: '100%',
    borderRadius: 12,
  },
});
