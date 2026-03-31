import React from 'react';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Text } from 'react-native';
import LiveLocationScreen from '../screens/location/LiveLocationScreen';
import ContactsScreen from '../screens/contacts/ContactsScreen';
import WalkWithMeScreen from '../screens/walk/WalkWithMeScreen';
import ProfileViewScreen from '../screens/profile/ProfileViewScreen';
import { MainTabParamList } from './types';

const Tab = createBottomTabNavigator<MainTabParamList>();

export default function MainTabNavigator() {
    return (
        <Tab.Navigator
            screenOptions={{
                headerShown: false,
                tabBarStyle: {
                    backgroundColor: '#0D0D1A',
                    borderTopColor: '#1A1A2E',
                    borderTopWidth: 1,
                    height: 60,
                    paddingBottom: 8,
                    paddingTop: 8,
                },
                tabBarActiveTintColor: '#E94560',
                tabBarInactiveTintColor: '#555',
                tabBarLabelStyle: {
                    fontSize: 11,
                    fontWeight: '600',
                },
            }}
        >
            <Tab.Screen
                name="LiveLocation"
                component={LiveLocationScreen}
                options={{
                    tabBarLabel: 'Location',
                    tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 20 }}>📍</Text>,
                }}
            />
            <Tab.Screen
                name="Contacts"
                component={ContactsScreen}
                options={{
                    tabBarLabel: 'Contacts',
                    tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 20 }}>👥</Text>,
                }}
            />
            <Tab.Screen
                name="WalkWithMe"
                component={WalkWithMeScreen}
                options={{
                    tabBarLabel: 'Walk',
                    tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 20 }}>🚶</Text>,
                }}
            />
            <Tab.Screen
                name="Profile"
                component={ProfileViewScreen}
                options={{
                    tabBarLabel: 'Profile',
                    tabBarIcon: ({ color }) => <Text style={{ color, fontSize: 20 }}>👤</Text>,
                }}
            />
        </Tab.Navigator>
    );
}
